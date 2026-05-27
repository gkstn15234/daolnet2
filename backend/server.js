const express = require('express');
const path = require('path');
const crypto = require('crypto');
const cookieParser = require('cookie-parser');
const rateLimit = require('express-rate-limit');
const XLSX = require('xlsx');
const bcrypt = require('bcryptjs');

const db = require('./db');
const { QUESTIONS, GRADES } = require('./questions');
const { scoreAnswers } = require('./scoring');

const PORT = process.env.PORT || 3000;
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || 'juan2026!';
const SESSION_SECRET = process.env.SESSION_SECRET || crypto.randomBytes(32).toString('hex');
const PUBLIC_DIR = path.join(__dirname, '..', 'public');


const app = express();
app.set('trust proxy', 1);
app.use(express.json({ limit: '200kb' }));
app.use(cookieParser(SESSION_SECRET));

// ─── 공개 라우트 ────────────────────────────────────────────

app.get('/api/questions', (_req, res) => {
  res.json({ questions: QUESTIONS, grades: GRADES });
});

const submitLimiter = rateLimit({ windowMs: 60_000, max: 20 });
app.post('/api/submit', submitLimiter, (req, res) => {
  try {
    const { answers, consult } = req.body || {};
    if (!answers || typeof answers !== 'object') {
      return res.status(400).json({ error: 'INVALID_INPUT' });
    }
    const result = scoreAnswers(answers);

    const sel = result.selected;
    const utm = (req.body && req.body.channel) || req.query.utm_source || '';

    const me = getCurrentUser(req);
    const stmt = db.prepare(`
      INSERT INTO leads (
        score, grade, grade_label,
        debt_range, secured_debt, creditor_count,
        income_range, income_type, dependents,
        assets, delinquency, legal_action,
        past_filing, credit_status, desired_process,
        channel, consult_requested, consult_name, consult_phone, consult_note,
        raw_answers, user_agent, ip, user_id
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    const info = stmt.run(
      result.normalized,
      result.grade,
      result.gradeLabel,
      sel.q1_unsecured_debt?.text || '',
      sel.q2_secured_debt?.text || '',
      sel.q3_creditor_count?.text || '',
      sel.q4_monthly_income?.text || '',
      sel.q5_income_type?.text || '',
      sel.q6_dependents?.text || '',
      sel.q7_assets?.text || '',
      sel.q8_delinquency?.text || '',
      sel.q9_legal_action?.text || '',
      sel.q10_past_filing?.text || '',
      sel.q11_credit_status?.text || '',
      sel.q12_channel?.text || '',
      String(utm).slice(0, 60),
      consult?.requested ? 1 : 0,
      (consult?.name || '').slice(0, 40),
      (consult?.phone || '').slice(0, 20),
      (consult?.note || '').slice(0, 500),
      JSON.stringify(answers),
      (req.get('user-agent') || '').slice(0, 200),
      (req.ip || '').slice(0, 45),
      me ? me.id : null
    );

    res.json({
      leadId: info.lastInsertRowid,
      score: result.normalized,
      grade: result.grade,
      gradeLabel: result.gradeLabel,
      message: result.message,
      disqualifyReasons: result.disqualifyReasons,
      breakdown: result.breakdown,
    });
  } catch (err) {
    if (err.message === 'MISSING_ANSWER') {
      return res.status(400).json({ error: 'MISSING_ANSWER', questionId: err.questionId });
    }
    console.error(err);
    res.status(500).json({ error: 'SERVER_ERROR' });
  }
});

// ─── 회원 인증 ───────────────────────────────────────────────

function signUser(userId) {
  const payload = `${userId}.${Date.now()}`;
  const sig = crypto.createHmac('sha256', SESSION_SECRET + 'user').update(payload).digest('hex');
  return `${payload}.${sig}`;
}
function verifyUser(token) {
  if (!token) return null;
  const [userId, ts, sig] = token.split('.');
  if (!userId || !ts || !sig) return null;
  const expect = crypto.createHmac('sha256', SESSION_SECRET + 'user').update(`${userId}.${ts}`).digest('hex');
  if (expect !== sig) return null;
  // 30일 유효
  if (Date.now() - Number(ts) > 30 * 24 * 3600 * 1000) return null;
  return Number(userId);
}
function getCurrentUser(req) {
  const token = req.signedCookies?.u;
  const uid = verifyUser(token);
  if (!uid) return null;
  return db.prepare('SELECT id, email, name, phone, created_at FROM users WHERE id = ?').get(uid);
}
function requireLogin(req, res, next) {
  const user = getCurrentUser(req);
  if (!user) return res.status(401).json({ error: 'LOGIN_REQUIRED' });
  req.user = user;
  next();
}

const authLimiter = rateLimit({ windowMs: 15 * 60_000, max: 30 });

app.post('/api/auth/register', authLimiter, (req, res) => {
  try {
    const { name, phone } = req.body || {};
    if (!name || !phone) return res.status(400).json({ error: 'MISSING_FIELDS' });

    const cleanName = String(name).trim().slice(0, 40);
    const cleanPhone = String(phone).replace(/\D/g, '').slice(0, 20);
    if (cleanName.length < 1) return res.status(400).json({ error: 'MISSING_FIELDS' });
    if (cleanPhone.length < 9) return res.status(400).json({ error: 'INVALID_PHONE' });

    let user = db.prepare('SELECT id, name FROM users WHERE phone = ?').get(cleanPhone);
    if (user) {
      if (user.name !== cleanName) {
        db.prepare('UPDATE users SET name = ? WHERE id = ?').run(cleanName, user.id);
      }
    } else {
      const info = db.prepare(
        'INSERT INTO users (name, phone) VALUES (?, ?)'
      ).run(cleanName, cleanPhone);
      user = { id: info.lastInsertRowid, name: cleanName };
    }

    res.cookie('u', signUser(user.id), { httpOnly: true, sameSite: 'lax', signed: true, maxAge: 30 * 24 * 3600 * 1000 });
    res.json({ ok: true, user: { id: user.id, name: cleanName, phone: cleanPhone } });
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: 'SERVER_ERROR' });
  }
});

app.post('/api/auth/login', authLimiter, async (req, res) => {
  try {
    const { email, password } = req.body || {};
    if (!email || !password) return res.status(400).json({ error: 'MISSING_FIELDS' });
    const user = db.prepare('SELECT * FROM users WHERE email = ?').get(email.toLowerCase());
    if (!user) return res.status(401).json({ error: 'INVALID_CREDENTIALS' });
    const ok = await bcrypt.compare(password, user.password_hash);
    if (!ok) return res.status(401).json({ error: 'INVALID_CREDENTIALS' });
    res.cookie('u', signUser(user.id), { httpOnly: true, sameSite: 'lax', signed: true, maxAge: 30 * 24 * 3600 * 1000 });
    res.json({ ok: true, user: { id: user.id, email: user.email, name: user.name } });
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: 'SERVER_ERROR' });
  }
});

app.post('/api/auth/logout', (_req, res) => {
  res.clearCookie('u');
  res.json({ ok: true });
});

app.get('/api/auth/me', (req, res) => {
  const user = getCurrentUser(req);
  res.json({ user });
});


app.get('/api/my/leads', requireLogin, (req, res) => {
  const rows = db.prepare(
    'SELECT id, created_at, score, grade, grade_label, debt_range, income_range, consult_requested, source FROM leads WHERE user_id = ? ORDER BY id DESC'
  ).all(req.user.id);
  res.json({ leads: rows });
});

// ─── 랜딩페이지 상담 신청 (진단 없이 바로 접수) ────────────
const consultLimiter = rateLimit({ windowMs: 60_000, max: 10 });
app.post('/api/consult', consultLimiter, (req, res) => {
  try {
    const { name, phone, debtRange, region, preferredTime, note, channel } = req.body || {};
    if (!name || !phone) return res.status(400).json({ error: 'MISSING_FIELDS' });
    const me = getCurrentUser(req);
    const stmt = db.prepare(`
      INSERT INTO leads (
        score, grade, grade_label,
        debt_range, channel, consult_requested,
        consult_name, consult_phone, consult_note,
        region, preferred_time, source,
        user_agent, ip, user_id
      ) VALUES (0, '-', '상담 신청', ?, ?, 1, ?, ?, ?, ?, ?, 'landing', ?, ?, ?)
    `);
    const info = stmt.run(
      (debtRange || '').slice(0, 60),
      (channel || '').slice(0, 60),
      String(name).slice(0, 40),
      String(phone).slice(0, 20),
      (note || '').slice(0, 500),
      (region || '').slice(0, 60),
      (preferredTime || '').slice(0, 40),
      (req.get('user-agent') || '').slice(0, 200),
      (req.ip || '').slice(0, 45),
      me ? me.id : null
    );
    res.json({ ok: true, id: info.lastInsertRowid });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'SERVER_ERROR' });
  }
});

// 랜딩페이지 최근 신청 목록 (익명화) — 실시간 피드용
app.get('/api/consult/recent', (_req, res) => {
  const rows = db.prepare(`
    SELECT consult_name as name, consult_phone as phone, debt_range as debt, region, created_at
    FROM leads
    WHERE consult_requested = 1 AND source = 'landing'
    ORDER BY id DESC LIMIT 20
  `).all();
  const masked = rows.map(r => ({
    name: maskName(r.name),
    phone: maskPhone(r.phone),
    debt: r.debt || '-',
    region: maskRegion(r.region),
    at: r.created_at,
  }));
  res.json({ recent: masked });
});

function maskName(s) {
  if (!s) return '익명';
  if (s.length <= 1) return s;
  if (s.length === 2) return s[0] + '*';
  return s[0] + '*'.repeat(s.length - 2) + s[s.length - 1];
}
function maskPhone(s) {
  if (!s) return '';
  const d = s.replace(/\D/g, '');
  if (d.length < 8) return '***';
  return d.slice(0, 3) + '-****-' + d.slice(-4);
}
function maskRegion(s) {
  if (!s) return '';
  return s.split(/\s+/)[0] || s;
}

// ─── 관리자 인증 ──────────────────────────────────────────────

function sign(value) {
  return crypto.createHmac('sha256', SESSION_SECRET).update(value).digest('hex');
}
function requireAdmin(req, res, next) {
  const cookie = req.signedCookies?.admin;
  if (cookie && cookie === sign('admin')) return next();
  return res.status(401).json({ error: 'UNAUTHORIZED' });
}

const loginLimiter = rateLimit({ windowMs: 15 * 60_000, max: 10 });
app.post('/api/admin/login', loginLimiter, (req, res) => {
  const { password } = req.body || {};
  if (password !== ADMIN_PASSWORD) {
    return res.status(401).json({ error: 'INVALID_PASSWORD' });
  }
  res.cookie('admin', sign('admin'), {
    httpOnly: true,
    sameSite: 'lax',
    signed: true,
    maxAge: 8 * 60 * 60 * 1000, // 8h
  });
  res.json({ ok: true });
});
app.post('/api/admin/logout', (_req, res) => {
  res.clearCookie('admin');
  res.json({ ok: true });
});
app.get('/api/admin/me', (req, res) => {
  const cookie = req.signedCookies?.admin;
  res.json({ authenticated: cookie === sign('admin') });
});

// ─── 관리자 데이터 API ───────────────────────────────────────

app.get('/api/admin/leads', requireAdmin, (req, res) => {
  const { grade, channel, consult, q, from, to, limit = 200, offset = 0 } = req.query;
  const where = [];
  const params = [];
  if (grade)    { where.push('grade = ?');                          params.push(grade); }
  if (channel)  { where.push('channel = ?');                        params.push(channel); }
  if (consult === '1') where.push('consult_requested = 1');
  if (from)     { where.push("date(created_at) >= date(?)");         params.push(from); }
  if (to)       { where.push("date(created_at) <= date(?)");         params.push(to); }
  if (q)        { where.push("(consult_name LIKE ? OR consult_phone LIKE ?)"); params.push(`%${q}%`, `%${q}%`); }
  const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : '';

  const rows = db.prepare(
    `SELECT * FROM leads ${whereSql} ORDER BY id DESC LIMIT ? OFFSET ?`
  ).all(...params, Number(limit), Number(offset));
  const total = db.prepare(`SELECT COUNT(*) as c FROM leads ${whereSql}`).get(...params).c;

  res.json({ total, rows });
});

app.get('/api/admin/stats', requireAdmin, (req, res) => {
  const period = (req.query.period && /^\d{4}-\d{2}$/.test(req.query.period))
    ? req.query.period
    : new Date().toISOString().slice(0, 7); // 기본: 이번 달

  const today = db.prepare(
    "SELECT COUNT(*) as c FROM leads WHERE date(created_at) = date('now','localtime')"
  ).get().c;
  const total = db.prepare("SELECT COUNT(*) as c FROM leads").get().c;
  const consult = db.prepare("SELECT COUNT(*) as c FROM leads WHERE consult_requested = 1").get().c;
  const inquiryTotal = db.prepare("SELECT COUNT(*) as c FROM leads WHERE source = 'landing'").get().c;
  const inquiryNew = db.prepare("SELECT COUNT(*) as c FROM leads WHERE source = 'landing' AND (status = 'new' OR status IS NULL)").get().c;
  const diagnosisTotal = db.prepare("SELECT COUNT(*) as c FROM leads WHERE source != 'landing' OR source IS NULL").get().c;

  const byDay = db.prepare(`
    SELECT date(created_at) as d, COUNT(*) as c
    FROM leads
    WHERE date(created_at) >= date('now','localtime','-13 days')
    GROUP BY d ORDER BY d ASC
  `).all();

  const byGrade = db.prepare(
    "SELECT grade, COUNT(*) as c FROM leads GROUP BY grade ORDER BY grade"
  ).all();

  const byDebt = db.prepare(
    "SELECT debt_range as k, COUNT(*) as c FROM leads GROUP BY k ORDER BY c DESC"
  ).all();

  const byChannel = db.prepare(`
    SELECT channel as k, COUNT(*) as total,
           SUM(consult_requested) as consult
    FROM leads GROUP BY k ORDER BY total DESC
  `).all();

  // ── CPA: 지정 월의 채널별 리드수 × 광고비 ────────────────
  const channelLeadsMonth = db.prepare(`
    SELECT channel as k, COUNT(*) as c,
           SUM(consult_requested) as consult
    FROM leads
    WHERE strftime('%Y-%m', created_at) = ?
    GROUP BY k
  `).all(period);
  const spendRows = db.prepare(
    "SELECT channel, amount FROM ad_spend WHERE period = ?"
  ).all(period);
  const spendMap = Object.fromEntries(spendRows.map(r => [r.channel, r.amount]));
  const channels = Array.from(new Set([
    ...channelLeadsMonth.map(r => r.k || 'direct'),
    ...spendRows.map(r => r.channel),
    'naver', 'kakao', 'google', 'direct',
  ]));
  const cpa = channels.map(ch => {
    const row = channelLeadsMonth.find(r => (r.k || 'direct') === ch);
    const leads = row ? row.c : 0;
    const consultC = row ? (row.consult || 0) : 0;
    const spend = spendMap[ch] || 0;
    return {
      channel: ch,
      leads,
      consult: consultC,
      spend,
      cpa:  leads ? Math.round(spend / leads) : null,
      cpcl: consultC ? Math.round(spend / consultC) : null, // 상담요청 1건당 비용
    };
  });
  const cpaTotal = (() => {
    const totalSpend = spendRows.reduce((a, b) => a + (b.amount || 0), 0);
    const totalLeads = channelLeadsMonth.reduce((a, b) => a + b.c, 0);
    const totalConsult = channelLeadsMonth.reduce((a, b) => a + (b.consult || 0), 0);
    return {
      spend: totalSpend,
      leads: totalLeads,
      consult: totalConsult,
      cpa:  totalLeads ? Math.round(totalSpend / totalLeads) : null,
      cpcl: totalConsult ? Math.round(totalSpend / totalConsult) : null,
    };
  })();

  res.json({ today, total, consult, inquiryTotal, inquiryNew, diagnosisTotal, byDay, byGrade, byDebt, byChannel, cpa, cpaTotal, period });
});

// 광고비 CRUD
app.get('/api/admin/ad-spend', requireAdmin, (req, res) => {
  const period = (req.query.period && /^\d{4}-\d{2}$/.test(req.query.period))
    ? req.query.period
    : new Date().toISOString().slice(0, 7);
  const rows = db.prepare(
    "SELECT channel, amount, note, updated_at FROM ad_spend WHERE period = ? ORDER BY channel"
  ).all(period);
  res.json({ period, rows });
});

app.post('/api/admin/ad-spend', requireAdmin, (req, res) => {
  const { period, entries } = req.body || {};
  if (!/^\d{4}-\d{2}$/.test(period || '')) return res.status(400).json({ error: 'INVALID_PERIOD' });
  if (!Array.isArray(entries)) return res.status(400).json({ error: 'INVALID_ENTRIES' });
  const up = db.prepare(`
    INSERT INTO ad_spend (channel, period, amount, note, updated_at)
    VALUES (?, ?, ?, ?, datetime('now','localtime'))
    ON CONFLICT(channel, period) DO UPDATE SET
      amount = excluded.amount,
      note = excluded.note,
      updated_at = excluded.updated_at
  `);
  const tx = db.transaction(items => {
    for (const e of items) {
      if (!e.channel) continue;
      const amt = Math.max(0, parseInt(e.amount || 0, 10) || 0);
      up.run(e.channel, period, amt, (e.note || '').slice(0, 200));
    }
  });
  tx(entries);
  res.json({ ok: true });
});

app.get('/api/admin/export.xlsx', requireAdmin, (req, res) => {
  const rows = db.prepare(`SELECT * FROM leads ORDER BY id DESC`).all();

  const data = rows.map(r => ({
    '리드ID': r.id,
    '접수일시': r.created_at,
    '총점': r.score,
    '결과등급': r.grade,
    '등급설명': r.grade_label,
    '채무구간': r.debt_range,
    '담보채무': r.secured_debt,
    '채권자수': r.creditor_count,
    '소득구간': r.income_range,
    '소득형태': r.income_type,
    '부양가족': r.dependents,
    '재산유무': r.assets,
    '연체여부': r.delinquency,
    '법적절차여부': r.legal_action,
    '과거회생이력': r.past_filing,
    '신용상태': r.credit_status,
    '희망절차': r.desired_process,
    '유입경로': r.channel,
    '상담요청여부': r.consult_requested ? 'Y' : 'N',
    '상담자명': r.consult_name,
    '연락처': r.consult_phone,
    '요청사항': r.consult_note,
  }));

  const ws = XLSX.utils.json_to_sheet(data);
  ws['!cols'] = Object.keys(data[0] || {}).map(k => ({ wch: Math.max(10, k.length * 2) }));
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, '리드목록');
  const buf = XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' });

  const fname = `leads_${new Date().toISOString().slice(0, 10)}.xlsx`;
  res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
  res.setHeader('Content-Disposition', `attachment; filename="${fname}"`);
  res.send(buf);
});

app.patch('/api/admin/leads/:id', requireAdmin, (req, res) => {
  const id = Number(req.params.id);
  if (!id) return res.status(400).json({ error: 'INVALID_ID' });
  const VALID_STATUSES = ['new', 'trying', 'contacted', 'consulted', 'contracted', 'rejected'];
  const { status, admin_note } = req.body || {};
  const fields = [];
  const params = [];
  if (status !== undefined) {
    if (!VALID_STATUSES.includes(status)) return res.status(400).json({ error: 'INVALID_STATUS' });
    fields.push('status = ?'); params.push(status);
  }
  if (admin_note !== undefined) {
    fields.push('admin_note = ?'); params.push(String(admin_note).slice(0, 500));
  }
  if (!fields.length) return res.status(400).json({ error: 'NOTHING_TO_UPDATE' });
  params.push(id);
  db.prepare(`UPDATE leads SET ${fields.join(', ')} WHERE id = ?`).run(...params);
  res.json({ ok: true });
});

app.delete('/api/admin/leads/:id', requireAdmin, (req, res) => {
  db.prepare('DELETE FROM leads WHERE id = ?').run(req.params.id);
  res.json({ ok: true });
});

// 전체 리드 비우기 — 위험 작업 (관리자만, 헤더 확인 토큰 필요)
app.post('/api/admin/leads/wipe', requireAdmin, (req, res) => {
  const confirm = req.headers['x-confirm'] || (req.body && req.body.confirm);
  if (confirm !== 'WIPE_ALL_LEADS') {
    return res.status(400).json({ error: 'CONFIRM_REQUIRED' });
  }
  const before = db.prepare('SELECT COUNT(*) AS c FROM leads').get().c;
  db.prepare('DELETE FROM leads').run();
  // SQLite auto-increment 리셋
  try { db.prepare("DELETE FROM sqlite_sequence WHERE name='leads'").run(); } catch (_) {}
  res.json({ ok: true, deleted: before });
});

// ─── 진행상황 페이지 피드백 ──────────────────────────────────
const feedbackLimiter = rateLimit({ windowMs: 60_000, max: 5 });
app.post('/api/feedback', feedbackLimiter, (req, res) => {
  const { content, attachmentName } = req.body || {};
  if (!content || !String(content).trim()) return res.status(400).json({ error: 'EMPTY' });
  db.prepare(
    'INSERT INTO feedback (content, attachment_name, ip) VALUES (?, ?, ?)'
  ).run(
    String(content).slice(0, 2000),
    (attachmentName || '').slice(0, 120),
    (req.ip || '').slice(0, 45)
  );
  res.json({ ok: true });
});

app.get('/api/admin/feedback', requireAdmin, (_req, res) => {
  const rows = db.prepare('SELECT * FROM feedback ORDER BY id DESC LIMIT 200').all();
  res.json({ rows });
});

// 진행상황 수치 (실시간 노출) — 편집 편의 위해 JSON으로 노출
app.get('/api/progress', (_req, res) => {
  res.json({
    web: 55,
    app: 60,
    requestedAt: '2026-04-01',
    updatedAt: new Date().toISOString().slice(0, 10),
    phase: '개발 진행 중',
  });
});

// APK 파일은 public 밖에 둔다 (Capacitor sync 시 APK가 자기 자신을 포함하는 것 방지)
const DIST_DIR = path.join(__dirname, '..', 'dist');
const APK_FILE = path.join(DIST_DIR, 'juan-diagnosis.apk');

app.get('/api/apk-info', (_req, res) => {
  try {
    const fs = require('fs');
    const stat = fs.statSync(APK_FILE);
    res.json({
      available: true,
      size: stat.size,
      sizeMB: (stat.size / 1024 / 1024).toFixed(2),
      updatedAt: stat.mtime.toISOString().slice(0, 10),
      version: '1.0.0 (debug)',
      url: '/downloads/juan-diagnosis.apk',
    });
  } catch {
    res.json({ available: false });
  }
});

// /downloads/juan-diagnosis.apk → dist/에서 반환 (별도 라우트, public 밖)
app.get('/downloads/juan-diagnosis.apk', (_req, res) => {
  res.download(APK_FILE, 'juan-diagnosis.apk', (err) => { if (err) res.status(404).end(); });
});



// ─── 정적 파일 ────────────────────────────────────────────────

app.get('/', (_req, res) => res.redirect(301, '/lp/'));
app.use(express.static(PUBLIC_DIR, { extensions: ['html'] }));
app.get('/admin', (_req, res) => res.sendFile(path.join(PUBLIC_DIR, 'admin', 'index.html')));

app.listen(PORT, () => {
  console.log(`✓ Server running on http://localhost:${PORT}`);
  console.log(`  - 진단앱: http://localhost:${PORT}/`);
  console.log(`  - 관리자: http://localhost:${PORT}/admin (비밀번호: ${ADMIN_PASSWORD})`);
});

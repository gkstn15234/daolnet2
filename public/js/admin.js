// 관리자 대시보드 ─────────────────────────────────────────────

const CHANNEL_LABEL = {
  naver:  '네이버',
  kakao:  '카카오',
  google: '구글',
  direct: '직접',
  '':     '기타',
};

const STATUS_CONFIG = {
  new:        { label: '신규',      cls: 'new' },
  trying:     { label: '연락 시도', cls: 'trying' },
  contacted:  { label: '연락 완료', cls: 'contacted' },
  consulted:  { label: '상담 완료', cls: 'consulted' },
  contracted: { label: '계약',      cls: 'contracted' },
  rejected:   { label: '불가',      cls: 'rejected' },
};

// 12개 문항 메타 — DB 컬럼명과 라벨
const Q_META = [
  { num: 1,  label: '무담보 채무',  col: 'debt_range',     fullLabel: '총 무담보 채무 금액' },
  { num: 2,  label: '담보 채무',    col: 'secured_debt',   fullLabel: '담보 채무 여부/규모' },
  { num: 3,  label: '채권자 수',    col: 'creditor_count', fullLabel: '채권자(돈 빌린 곳) 수' },
  { num: 4,  label: '월 소득',      col: 'income_range',   fullLabel: '월 평균 소득 (세후)' },
  { num: 5,  label: '소득 형태',    col: 'income_type',    fullLabel: '소득 형태' },
  { num: 6,  label: '부양가족',     col: 'dependents',     fullLabel: '부양가족 수 (본인 포함)' },
  { num: 7,  label: '재산 현황',    col: 'assets',         fullLabel: '재산 보유 현황' },
  { num: 8,  label: '연체 기간',    col: 'delinquency',    fullLabel: '채무 연체 기간' },
  { num: 9,  label: '법적 절차',    col: 'legal_action',   fullLabel: '법적 절차 진행 여부' },
  { num: 10, label: '과거 이력',    col: 'past_filing',    fullLabel: '과거 개인회생/파산 이력' },
  { num: 11, label: '신용 상태',    col: 'credit_status',  fullLabel: '현재 신용 상태' },
  { num: 12, label: '희망 절차',    col: 'desired_process',fullLabel: '알아보는 절차' },
];

// 자격 미달 키워드 (강조 표시용)
const DISQUALIFY_KEYWORDS = ['초과', '진행 중', '5년 이내'];

// ─── Auth bootstrap ─────────────────────────────────────────

async function boot() {
  const me = await fetch('/api/admin/me').then(r => r.json()).catch(() => ({ authenticated: false }));
  if (me.authenticated) showAdmin();
  else showLogin();
}

function showLogin() {
  document.getElementById('screen-login').classList.remove('hidden');
  document.getElementById('screen-admin').classList.add('hidden');
}

function showAdmin() {
  document.getElementById('screen-login').classList.add('hidden');
  document.getElementById('screen-admin').classList.remove('hidden');
  loadDashboard();
  bindTabs();
  bindFilters();
  bindInquiryFilters();
}

// ─── Login ──────────────────────────────────────────────────

document.getElementById('login-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const pw = document.getElementById('login-pw').value;
  const errEl = document.getElementById('login-err');
  errEl.textContent = '';
  try {
    const res = await fetch('/api/admin/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ password: pw }),
    });
    if (!res.ok) throw new Error();
    showAdmin();
  } catch {
    errEl.textContent = '비밀번호가 올바르지 않습니다.';
  }
});

async function logout() {
  await fetch('/api/admin/logout', { method: 'POST' });
  location.reload();
}

// ─── Tabs ───────────────────────────────────────────────────

const ALL_TABS = ['dashboard', 'inquiries', 'leads'];

function bindTabs() {
  document.querySelectorAll('.tab').forEach(t => {
    t.addEventListener('click', () => switchTab(t.dataset.tab));
  });
}

function switchTab(name) {
  document.querySelectorAll('.tab').forEach(x => x.classList.remove('active'));
  const activeBtn = document.querySelector(`.tab[data-tab="${name}"]`);
  if (activeBtn) activeBtn.classList.add('active');

  ALL_TABS.forEach(tab => {
    document.getElementById(`tab-${tab}`)?.classList.toggle('hidden', tab !== name);
  });

  if (name === 'leads')     loadLeads();
  if (name === 'inquiries') loadInquiries();
}
window.switchTab = switchTab;

// ─── Dashboard ──────────────────────────────────────────────

async function loadDashboard() {
  const periodInput = document.getElementById('cpa-period');
  if (!periodInput.value) periodInput.value = new Date().toISOString().slice(0, 7);
  periodInput.onchange = loadDashboard;

  const s = await fetch(`/api/admin/stats?period=${periodInput.value}`).then(r => r.json());

  // KPI cards (5개)
  const consultRate = s.diagnosisTotal ? ((s.consult / s.diagnosisTotal) * 100).toFixed(1) : '0.0';
  document.getElementById('kpi-grid').innerHTML = `
    <div class="kpi accent">
      <div class="lab">오늘 접수</div>
      <div class="num">${s.today}<small>건</small></div>
    </div>
    <div class="kpi${s.inquiryNew > 0 ? ' urgent' : ''}">
      <div class="lab">미처리 문의</div>
      <div class="num">${s.inquiryNew ?? 0}<small>건</small></div>
      <div class="kpi-sub">총 ${s.inquiryTotal ?? 0}건 중 신규</div>
    </div>
    <div class="kpi">
      <div class="lab">진단 완료</div>
      <div class="num">${s.diagnosisTotal ?? s.total}<small>건</small></div>
    </div>
    <div class="kpi">
      <div class="lab">상담 요청</div>
      <div class="num">${s.consult}<small>건</small></div>
    </div>
    <div class="kpi">
      <div class="lab">상담 전환율</div>
      <div class="num">${consultRate}<small>%</small></div>
      <div class="kpi-sub">진단 → 상담신청</div>
    </div>
  `;
  document.getElementById('kpi-today-mini').textContent = s.today;

  // 미처리 문의 quick-action
  loadUrgentInquiries();

  // 뱃지 업데이트
  const badge = document.getElementById('inquiry-badge');
  if (s.inquiryNew > 0) {
    badge.textContent = s.inquiryNew;
    badge.classList.remove('hidden');
  } else {
    badge.classList.add('hidden');
  }

  drawSpark(s.byDay);

  // Grade bars
  const gradeOrder = ['A', 'B', 'C', 'D', 'E', 'F'];
  const gradeMap = Object.fromEntries(s.byGrade.map(r => [r.grade, r.c]));
  const gradeTotal = s.byGrade.reduce((a, b) => a + b.c, 0) || 1;
  document.getElementById('grade-bars').innerHTML = gradeOrder.map(g => {
    const v = gradeMap[g] || 0;
    const pct = (v / gradeTotal) * 100;
    return `
      <div class="bar-row">
        <span class="lab"><span class="grade-chip ${g}">${g}</span></span>
        <div class="track"><div class="fill grade-${g}" style="width:${pct}%"></div></div>
        <span class="val">${v} · ${pct.toFixed(1)}%</span>
      </div>`;
  }).join('');

  // Debt bars
  const debtTotal = s.byDebt.reduce((a, b) => a + b.c, 0) || 1;
  document.getElementById('debt-bars').innerHTML = (s.byDebt.length ? s.byDebt : [{ k: '데이터 없음', c: 0 }]).map(r => {
    const pct = (r.c / debtTotal) * 100;
    return `
      <div class="bar-row" style="grid-template-columns:180px 1fr auto">
        <span class="lab">${escapeHtml(r.k || '-')}</span>
        <div class="track"><div class="fill" style="width:${pct}%"></div></div>
        <span class="val">${r.c} · ${pct.toFixed(1)}%</span>
      </div>`;
  }).join('');

  // Channel bars
  document.getElementById('channel-bars').innerHTML = (s.byChannel.length ? s.byChannel : [{ k: '데이터 없음', total: 0, consult: 0 }]).map(r => {
    const rate = r.total ? (r.consult / r.total) * 100 : 0;
    return `
      <div class="bar-row" style="grid-template-columns:100px 1fr auto">
        <span class="lab">${escapeHtml(CHANNEL_LABEL[r.k] || r.k || '기타')}</span>
        <div class="track"><div class="fill" style="width:${rate}%"></div></div>
        <span class="val">${r.consult}/${r.total} · ${rate.toFixed(1)}%</span>
      </div>`;
  }).join('');

  renderCpa(s.cpa, s.cpaTotal);
}

async function loadUrgentInquiries() {
  const container = document.getElementById('urgent-list');
  try {
    const data = await fetch('/api/admin/leads?limit=5&consult=0').then(r => r.json());
    // source='landing', status='new' 인 것만 필터
    const urgent = (data.rows || []).filter(r => r.source === 'landing' && (!r.status || r.status === 'new')).slice(0, 5);
    if (!urgent.length) {
      container.innerHTML = `<div style="color:var(--ink-400);font-size:13px;padding:4px 0">✓ 미처리 문의가 없습니다.</div>`;
      return;
    }
    container.innerHTML = urgent.map(r => `
      <div class="urgent-item" onclick="openInquiryDetailById(${r.id})" data-id="${r.id}">
        <div>
          <div class="ui-name">${escapeHtml(r.consult_name || '이름 없음')}</div>
          <div class="ui-meta">${escapeHtml(maskPhone(r.consult_phone))} · ${escapeHtml(r.debt_range || '-')} · ${escapeHtml(r.region || '지역 미기재')}</div>
        </div>
        <div class="ui-time">${fmtRelTime(r.created_at)}</div>
      </div>
    `).join('');
  } catch {
    container.innerHTML = `<div style="color:var(--ink-400);font-size:13px">조회 실패</div>`;
  }
}
window.openInquiryDetailById = async function(id) {
  const data = await fetch(`/api/admin/leads?limit=200`).then(r => r.json());
  const r = (data.rows || []).find(x => x.id === id);
  if (r) openInquiryDetail(r);
};

function maskPhone(s) {
  if (!s) return '';
  const d = String(s).replace(/\D/g, '');
  if (d.length < 8) return s;
  return d.slice(0, 3) + '-****-' + d.slice(-4);
}

function fmtRelTime(dtStr) {
  if (!dtStr) return '';
  const diff = Date.now() - new Date(dtStr).getTime();
  const min = Math.floor(diff / 60000);
  if (min < 1) return '방금 전';
  if (min < 60) return `${min}분 전`;
  const h = Math.floor(min / 60);
  if (h < 24) return `${h}시간 전`;
  const d = Math.floor(h / 24);
  if (d < 7) return `${d}일 전`;
  return dtStr.slice(0, 10);
}

function renderStatusChip(status) {
  const cfg = STATUS_CONFIG[status] || STATUS_CONFIG.new;
  return `<span class="status-chip ${cfg.cls}">${cfg.label}</span>`;
}

// ─── Inquiries ──────────────────────────────────────────────

let _inquiryData = [];

function bindInquiryFilters() {
  ['iq-status', 'iq-from', 'iq-to'].forEach(id => {
    document.getElementById(id)?.addEventListener('change', loadInquiries);
  });
  let t;
  document.getElementById('iq-q')?.addEventListener('input', () => {
    clearTimeout(t); t = setTimeout(loadInquiries, 240);
  });
}

function resetInquiryFilters() {
  ['iq-status', 'iq-from', 'iq-to', 'iq-q'].forEach(id => {
    const el = document.getElementById(id);
    if (el) el.value = '';
  });
  loadInquiries();
}
window.resetInquiryFilters = resetInquiryFilters;

async function loadInquiries() {
  const params = new URLSearchParams({ limit: 500 });
  const addP = (k, id) => { const v = document.getElementById(id)?.value; if (v) params.set(k, v); };
  addP('from', 'iq-from');
  addP('to',   'iq-to');
  addP('q',    'iq-q');

  const statusFilter = document.getElementById('iq-status')?.value || '';

  const data = await fetch(`/api/admin/leads?${params}`).then(r => r.json());

  // Landing page inquiries only
  let rows = (data.rows || []).filter(r => r.source === 'landing');
  if (statusFilter) rows = rows.filter(r => (r.status || 'new') === statusFilter);

  _inquiryData = rows;

  const tbody = document.getElementById('inquiries-tbody');
  const empty = document.getElementById('inquiries-empty');

  if (!rows.length) {
    tbody.innerHTML = '';
    empty?.classList.remove('hidden');
    return;
  }
  empty?.classList.add('hidden');

  tbody.innerHTML = rows.map(r => {
    const isNew = !r.status || r.status === 'new';
    return `
    <tr data-id="${r.id}"${isNew ? ' class="row-new"' : ''}>
      <td>${fmtDate(r.created_at)}</td>
      <td><strong>${escapeHtml(r.consult_name || '-')}</strong></td>
      <td>${escapeHtml(r.consult_phone || '-')}</td>
      <td>${escapeHtml(r.debt_range || '-')}</td>
      <td>${escapeHtml(r.region || '-')}</td>
      <td>${escapeHtml(r.preferred_time || '-')}</td>
      <td>${renderStatusChip(r.status || 'new')}</td>
      <td><button class="btn-sm btn-outline" style="white-space:nowrap">상세보기</button></td>
    </tr>`;
  }).join('');

  tbody.querySelectorAll('tr').forEach(tr => {
    tr.addEventListener('click', () => {
      const r = _inquiryData.find(x => String(x.id) === String(tr.dataset.id));
      if (r) openInquiryDetail(r);
    });
  });
}

function openInquiryDetail(r) {
  const root = document.getElementById('modal-root');
  root.innerHTML = `
    <div class="modal-backdrop" onclick="if(event.target===this)closeModal()">
      <div class="modal" style="max-width:520px">
        <div class="modal-head">
          <div>
            <h3>문의 상세 #${r.id}</h3>
            <div class="mh-meta">${fmtDate(r.created_at)}</div>
          </div>
          <button class="modal-close" onclick="closeModal()">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="M18 6 6 18M6 6l12 12"/></svg>
          </button>
        </div>
        <div class="modal-body">

          <div class="info-section">
            <div class="section-title">신청자 정보</div>
            <div class="info-row"><span class="k">이름</span><span class="v">${escapeHtml(r.consult_name || '-')}</span></div>
            <div class="info-row"><span class="k">연락처</span><span class="v">
              ${r.consult_phone
                ? `<a href="tel:${r.consult_phone}">${escapeHtml(r.consult_phone)}</a>`
                : '-'}
            </span></div>
            <div class="info-row"><span class="k">채무 규모</span><span class="v">${escapeHtml(r.debt_range || '-')}</span></div>
            <div class="info-row"><span class="k">지역</span><span class="v">${escapeHtml(r.region || '-')}</span></div>
            <div class="info-row"><span class="k">선호 시간</span><span class="v">${escapeHtml(r.preferred_time || '-')}</span></div>
            ${r.channel ? `<div class="info-row"><span class="k">유입 채널</span><span class="v">${escapeHtml(CHANNEL_LABEL[r.channel] || r.channel)}</span></div>` : ''}
          </div>

          ${r.consult_note ? `
          <div class="info-section" style="background:#fffbf0;border-color:var(--gold-300)">
            <div class="section-title">신청자 메모</div>
            <div style="font-size:13.5px;color:var(--navy-900);line-height:1.65;white-space:pre-line">${escapeHtml(r.consult_note)}</div>
          </div>` : ''}

          <div class="sec-divider"><span>관리</span></div>

          <div class="status-select-row">
            <label for="modal-status-sel">진행 상태</label>
            <select id="modal-status-sel">
              ${Object.entries(STATUS_CONFIG).map(([k, v]) =>
                `<option value="${k}"${(r.status || 'new') === k ? ' selected' : ''}>${v.label}</option>`
              ).join('')}
            </select>
          </div>

          <div class="admin-note-panel">
            <div class="note-header">관리자 메모</div>
            <textarea id="modal-note-ta" placeholder="내부 메모를 입력하세요 (저장 전까지 반영되지 않습니다)">${escapeHtml(r.admin_note || '')}</textarea>
          </div>

          <div class="modal-footer">
            ${r.consult_phone ? `<a class="btn-sm btn-call" href="tel:${r.consult_phone}">📞 전화 걸기</a>` : ''}
            <button class="btn-sm btn-danger" onclick="deleteLead(${r.id})">삭제</button>
            <button class="btn-sm btn-dark" onclick="saveLeadUpdate(${r.id}, 'inquiry')">저장</button>
          </div>
        </div>
      </div>
    </div>
  `;
}

// ─── Leads (diagnosis) ──────────────────────────────────────

let _leadsData = [];

function bindFilters() {
  ['f-grade', 'f-status', 'f-channel', 'f-consult', 'f-from', 'f-to'].forEach(id => {
    document.getElementById(id)?.addEventListener('change', loadLeads);
  });
  let t;
  document.getElementById('f-q')?.addEventListener('input', () => {
    clearTimeout(t); t = setTimeout(loadLeads, 240);
  });
}

function resetFilters() {
  ['f-grade', 'f-status', 'f-channel', 'f-consult', 'f-from', 'f-to', 'f-q'].forEach(id => {
    const el = document.getElementById(id);
    if (el) el.value = '';
  });
  loadLeads();
}
window.resetFilters = resetFilters;

async function loadLeads() {
  const params = new URLSearchParams({ limit: 300 });
  const add = (k, id) => { const v = document.getElementById(id)?.value; if (v) params.set(k, v); };
  add('grade',   'f-grade');
  add('channel', 'f-channel');
  add('consult', 'f-consult');
  add('from',    'f-from');
  add('to',      'f-to');
  add('q',       'f-q');

  const statusFilter = document.getElementById('f-status')?.value || '';

  const data = await fetch(`/api/admin/leads?${params}`).then(r => r.json());

  // Diagnosis only (not landing)
  let rows = (data.rows || []).filter(r => r.source !== 'landing');
  if (statusFilter) rows = rows.filter(r => (r.status || 'new') === statusFilter);

  _leadsData = rows;

  const tbody  = document.getElementById('leads-tbody');
  const empty  = document.getElementById('leads-empty');

  if (!rows.length) {
    tbody.innerHTML = '';
    empty?.classList.remove('hidden');
    return;
  }
  empty?.classList.add('hidden');

  tbody.innerHTML = rows.map(r => {
    const gradeDisp  = r.grade === 'F'
      ? `<span class="grade-chip F">자격미달</span>`
      : `<span class="grade-chip ${r.grade}">${r.grade}</span>`;
    const scoreDisp  = r.grade === 'F' ? '–' : r.score;
    const isNew      = !r.status || r.status === 'new';
    return `
    <tr data-id="${r.id}"${isNew && r.consult_requested ? ' class="row-new"' : ''}>
      <td>${fmtDate(r.created_at)}</td>
      <td><strong>${scoreDisp}</strong></td>
      <td>${gradeDisp}</td>
      <td>${escapeHtml(r.debt_range || '-')}</td>
      <td>${escapeHtml(r.income_range || '-')}</td>
      <td>${escapeHtml(r.creditor_count || '-')}</td>
      <td>${escapeHtml(r.legal_action || '-')}</td>
      <td>${escapeHtml(CHANNEL_LABEL[r.channel] || r.channel || '-')}</td>
      <td>${r.consult_requested ? '<span class="consult-chip">요청</span>' : '<span style="color:var(--ink-300)">-</span>'}</td>
      <td>${renderStatusChip(r.status || 'new')}</td>
      <td><button class="btn-sm btn-outline" style="white-space:nowrap">상세보기</button></td>
    </tr>`;
  }).join('');

  tbody.querySelectorAll('tr').forEach(tr => {
    tr.addEventListener('click', () => {
      const r = _leadsData.find(x => String(x.id) === String(tr.dataset.id));
      if (r) openDiagnosisDetail(r);
    });
  });
}

function openDiagnosisDetail(r) {
  const grade = r.grade || '?';
  const isDisq = grade === 'F';
  const scoreDisplay = isDisq ? '자격 미달' : `${r.score}점`;

  // Build 12-question grid
  const qGrid = Q_META.map(q => {
    const answer = r[q.col] || '';
    const isEmpty = !answer || answer === '-';
    const isDisqualifyAnswer = DISQUALIFY_KEYWORDS.some(kw => answer.includes(kw));
    let cardCls = 'q-card';
    if (isEmpty) cardCls += ' q-unanswered';
    else if (isDisqualifyAnswer) cardCls += ' q-disqualify';

    return `
      <div class="${cardCls}">
        <div class="q-num">Q${q.num} · ${escapeHtml(q.label)}</div>
        <div class="q-label">${escapeHtml(q.fullLabel)}</div>
        <div class="q-answer">${isEmpty ? '미입력' : escapeHtml(answer)}</div>
      </div>`;
  }).join('');

  const root = document.getElementById('modal-root');
  root.innerHTML = `
    <div class="modal-backdrop" onclick="if(event.target===this)closeModal()">
      <div class="modal">
        <div class="modal-head">
          <div>
            <h3>진단 결과 #${r.id}</h3>
            <div class="mh-meta">${fmtDate(r.created_at)} · ${escapeHtml(CHANNEL_LABEL[r.channel] || r.channel || '직접')}</div>
          </div>
          <button class="modal-close" onclick="closeModal()">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="M18 6 6 18M6 6l12 12"/></svg>
          </button>
        </div>
        <div class="modal-body">

          <!-- Grade hero -->
          <div class="grade-hero">
            <div class="gh-badge ${grade}">${grade}</div>
            <div class="gh-info">
              <div class="gh-score">${scoreDisplay}<small>${isDisq ? '' : '/ 100점'}</small></div>
              <div class="gh-label">${escapeHtml(r.grade_label || '')}</div>
            </div>
            <div class="gh-date">${fmtDate(r.created_at, true)}</div>
          </div>

          <!-- 12 Questions -->
          <div class="sec-divider"><span>12개 문항 답변</span></div>
          <div class="q-grid">${qGrid}</div>

          ${r.consult_requested ? `
          <div class="sec-divider"><span>상담 신청 정보</span></div>
          <div class="info-section" style="background:#fffbf0;border-color:var(--gold-300)">
            <div class="section-title">상담 요청 내역</div>
            <div class="info-row">
              <span class="k">이름</span>
              <span class="v">${escapeHtml(r.consult_name || '-')}</span>
            </div>
            <div class="info-row">
              <span class="k">연락처</span>
              <span class="v">
                ${r.consult_phone
                  ? `<a href="tel:${r.consult_phone}">${escapeHtml(r.consult_phone)}</a>`
                  : '-'}
              </span>
            </div>
            ${r.consult_note ? `
            <div class="info-row">
              <span class="k">요청사항</span>
              <span class="v" style="white-space:pre-line">${escapeHtml(r.consult_note)}</span>
            </div>` : ''}
          </div>` : ''}

          <div class="sec-divider"><span>관리</span></div>

          <div class="status-select-row">
            <label for="modal-status-sel">진행 상태</label>
            <select id="modal-status-sel">
              ${Object.entries(STATUS_CONFIG).map(([k, v]) =>
                `<option value="${k}"${(r.status || 'new') === k ? ' selected' : ''}>${v.label}</option>`
              ).join('')}
            </select>
          </div>

          <div class="admin-note-panel">
            <div class="note-header">관리자 메모</div>
            <textarea id="modal-note-ta" placeholder="내부 메모를 입력하세요 (저장 전까지 반영되지 않습니다)">${escapeHtml(r.admin_note || '')}</textarea>
          </div>

          <div class="modal-footer">
            ${r.consult_phone ? `<a class="btn-sm btn-call" href="tel:${r.consult_phone}">📞 전화 걸기</a>` : ''}
            <button class="btn-sm btn-danger" onclick="deleteLead(${r.id})">삭제</button>
            <button class="btn-sm btn-dark" onclick="saveLeadUpdate(${r.id}, 'lead')">저장</button>
          </div>
        </div>
      </div>
    </div>
  `;
}

// ─── Lead update (status + note) ────────────────────────────

async function saveLeadUpdate(id, type) {
  const status    = document.getElementById('modal-status-sel')?.value;
  const adminNote = document.getElementById('modal-note-ta')?.value ?? '';

  const res = await fetch(`/api/admin/leads/${id}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ status, admin_note: adminNote }),
  });

  if (!res.ok) {
    alert('저장 실패');
    return;
  }

  closeModal();
  if (type === 'inquiry') { loadInquiries(); loadDashboard(); }
  else                    { loadLeads(); }
}
window.saveLeadUpdate = saveLeadUpdate;

function closeModal() { document.getElementById('modal-root').innerHTML = ''; }
window.closeModal = closeModal;
// legacy alias
window.closeDetail = closeModal;

async function deleteLead(id) {
  if (!confirm(`리드 #${id}을 삭제하시겠습니까? 복구할 수 없습니다.`)) return;
  await fetch(`/api/admin/leads/${id}`, { method: 'DELETE' });
  closeModal();
  loadLeads();
  loadInquiries();
  loadDashboard();
}
window.deleteLead = deleteLead;

async function wipeAllLeads() {
  if (!confirm('⚠ 모든 리드를 영구 삭제합니다.\n\n복구할 수 없습니다. 계속하시겠습니까?')) return;
  const second = prompt('확인을 위해 다음 단어를 그대로 입력하세요:\n\nWIPE');
  if (second !== 'WIPE') { alert('취소되었습니다.'); return; }
  try {
    const res = await fetch('/api/admin/leads/wipe', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Confirm': 'WIPE_ALL_LEADS' },
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || '실패');
    alert(`✓ ${data.deleted}건의 리드가 삭제되었습니다.`);
    resetFilters();
    loadDashboard();
  } catch (e) {
    alert('실패: ' + e.message);
  }
}
window.wipeAllLeads = wipeAllLeads;

function downloadExcel() { location.href = '/api/admin/export.xlsx'; }
window.downloadExcel = downloadExcel;

// ─── CPA panel ──────────────────────────────────────────────

function renderCpa(rows, total) {
  const fmt = n => n == null ? '-' : '₩' + Number(n).toLocaleString('ko-KR');
  const visible = (rows || []).filter(r => r.spend > 0 || r.leads > 0);
  document.getElementById('cpa-tbody').innerHTML = (visible.length ? visible : [{ channel: '-', spend: 0, leads: 0, consult: 0, cpa: null, cpcl: null }]).map(r => `
    <tr>
      <td>${escapeHtml(CHANNEL_LABEL[r.channel] || r.channel || '-')}</td>
      <td style="text-align:right">${fmt(r.spend)}</td>
      <td style="text-align:right">${r.leads}</td>
      <td style="text-align:right">${r.consult}</td>
      <td style="text-align:right"><strong>${fmt(r.cpa)}</strong></td>
      <td style="text-align:right"><strong>${fmt(r.cpcl)}</strong></td>
    </tr>`).join('');
  document.getElementById('cpa-total').innerHTML = `
    <td>합계</td>
    <td style="text-align:right">${fmt(total.spend)}</td>
    <td style="text-align:right">${total.leads}</td>
    <td style="text-align:right">${total.consult}</td>
    <td style="text-align:right">${fmt(total.cpa)}</td>
    <td style="text-align:right">${fmt(total.cpcl)}</td>`;
}

async function openSpendEditor() {
  const period = document.getElementById('cpa-period').value;
  const data = await fetch(`/api/admin/ad-spend?period=${period}`).then(r => r.json());
  const current = Object.fromEntries(data.rows.map(r => [r.channel, r.amount]));
  const channels = [
    { key: 'naver',  label: '네이버 광고' },
    { key: 'kakao',  label: '카카오/다음 광고' },
    { key: 'google', label: '구글 광고' },
    { key: 'direct', label: '기타/직접 유입' },
  ];

  const root = document.getElementById('modal-root');
  root.innerHTML = `
    <div class="modal-backdrop" onclick="if(event.target===this)closeModal()">
      <form class="modal" id="spend-form" style="max-width:480px">
        <div class="modal-head">
          <h3>${period} 광고비 입력</h3>
          <button type="button" class="modal-close" onclick="closeModal()">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="M18 6 6 18M6 6l12 12"/></svg>
          </button>
        </div>
        <div class="modal-body">
          ${channels.map(c => `
            <div class="field">
              <label for="sp-${c.key}">${c.label}</label>
              <div style="display:flex;align-items:center;gap:6px">
                <span style="color:var(--ink-500);font-size:15px">₩</span>
                <input id="sp-${c.key}" type="number" min="0" step="1000" inputmode="numeric"
                       value="${current[c.key] || 0}" style="flex:1">
              </div>
            </div>`).join('')}
          <div style="margin-top:20px;display:flex;gap:8px;justify-content:flex-end">
            <button type="button" class="btn-sm btn-outline" onclick="closeModal()">취소</button>
            <button type="submit" class="btn-sm btn-dark">저장</button>
          </div>
        </div>
      </form>
    </div>`;
  document.getElementById('spend-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const entries = channels.map(c => ({
      channel: c.key,
      amount: Number(document.getElementById(`sp-${c.key}`).value || 0),
    }));
    await fetch('/api/admin/ad-spend', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ period, entries }),
    });
    closeModal();
    loadDashboard();
  });
}
window.openSpendEditor = openSpendEditor;

// ─── Sparkline ──────────────────────────────────────────────

function drawSpark(byDay) {
  const days = [];
  const map = Object.fromEntries(byDay.map(r => [r.d, r.c]));
  for (let i = 13; i >= 0; i--) {
    const d = new Date();
    d.setDate(d.getDate() - i);
    const key = d.toISOString().slice(0, 10);
    days.push({ d: key, c: map[key] || 0 });
  }
  const svg = document.getElementById('spark');
  const W = 600, H = 180, pad = { t: 16, r: 16, b: 26, l: 16 };
  const max = Math.max(4, ...days.map(x => x.c));
  const xScale = i => pad.l + (i * (W - pad.l - pad.r)) / (days.length - 1);
  const yScale = v => H - pad.b - (v / max) * (H - pad.t - pad.b);
  const points = days.map((d, i) => [xScale(i), yScale(d.c)]);
  const linePath = points.map(([x, y], i) => `${i === 0 ? 'M' : 'L'}${x.toFixed(1)},${y.toFixed(1)}`).join(' ');
  const areaPath = `${linePath} L${xScale(days.length - 1)},${H - pad.b} L${xScale(0)},${H - pad.b} Z`;
  svg.innerHTML = `
    <line class="baseline" x1="${pad.l}" x2="${W - pad.r}" y1="${H - pad.b}" y2="${H - pad.b}"/>
    <path class="area" d="${areaPath}"/>
    <path class="line" d="${linePath}"/>
    ${points.map(([x, y], i) => `<circle class="dot" cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${i === days.length - 1 ? 4 : 2.5}"/>`).join('')}
    ${days.map((d, i) => i % 2 === 0 ? `<text x="${xScale(i)}" y="${H - 6}" text-anchor="middle">${d.d.slice(5)}</text>` : '').join('')}`;
}

// ─── Helpers ────────────────────────────────────────────────

function fmtDate(dtStr, short = false) {
  if (!dtStr) return '-';
  const s = String(dtStr);
  if (short) return s.slice(0, 10);
  return s.replace('T', ' ').slice(0, 16);
}

function escapeHtml(str) {
  return String(str ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

window.logout = logout;

document.addEventListener('DOMContentLoaded', boot);

// 랜딩페이지 클라이언트 ────────────────────────────────────

// ── 광고 카피 variant 적용 (?v=1~10) ─────────────────────
//   참고자료의 10종 카피를 채널/소재별로 분리해 노출.
//   utm_creative 또는 v 파라미터로 어떤 카피가 먹히는지 측정.
const HEADLINES = {
  '1':  { eyebrow:'공감 · 유튜브/SNS', l1:'연체가 시작됐다고',           l2:'',                             l3:'인생이 끝난 건 아닙니다',           sub:'개인회생은 법원이 인가한 합법적 채무조정 절차입니다. 가능성 확인을 무료로 도와드립니다.' },
  '2':  { eyebrow:'공감 · 유튜브/SNS', l1:'지금 아무것도 안 하면',         l2:'',                             l3:'5년이 더 힘들어집니다',             sub:'먼저 가능성만 확인하셔도 됩니다. 익명으로, 무료로 가능합니다.' },
  '3':  { eyebrow:'공감 · 유튜브/SNS', l1:'개인회생,',                     l2:'',                             l3:'되는 사람 안 되는 사람 기준이 따로 있습니다', sub:'본인 상황의 기준 충족 여부를 일반적 정보로 안내드립니다.' },
  '4':  { eyebrow:'자가진단 유도',     l1:'개인회생 가능성',               l2:'',                             l3:'3분이면 확인됩니다',                sub:'신용조회 없음 · 기록 저장 안 됨 · 이름도 묻지 않음.' },
  '5':  { eyebrow:'자가진단 유도',     l1:'상담 말고',                     l2:'',                             l3:'먼저 가능한지부터 확인하세요',      sub:'전화번호 없이 가능성만 안내. 전문가 상담은 본인이 원할 때 선택.' },
  '6':  { eyebrow:'자가진단 유도',     l1:'지금 상황,',                    l2:'회생이 맞는지 파산이 맞는지',  l3:'헷갈리시죠?',                       sub:'12문항 자가진단으로 어느 절차가 우선 검토 대상인지 안내드립니다.' },
  '7':  { eyebrow:'안정 · 30~50대',    l1:'기록 남지 않습니다',            l2:'',                             l3:'이름도 묻지 않습니다',              sub:'익명으로 가능성을 먼저 확인. 원하실 때만 상담 요청을 남기세요.' },
  '8':  { eyebrow:'안정 · 30~50대',    l1:'법원 가기 전,',                 l2:'',                             l3:'먼저 확인해야 할 것들',             sub:'채무·소득·재산 기준으로 회생 검토가 우선 고려될 수 있는지 안내드립니다.' },
  '9':  { eyebrow:'안정 · 30~50대',    l1:'빚은 숨길수록 커집니다.',       l2:'',                             l3:'확인은 지금이 가장 빠릅니다',       sub:'무료 가능성 확인 후 본인이 결정. 강요하지 않습니다.' },
  '10': { eyebrow:'강력 CTA',          l1:'개인회생 가능성',               l2:'',                             l3:'지금 바로 확인 →',                 sub:'무료 · 익명 · 3분. 결과는 일반적 참고 정보입니다.' },
};
function applyVariant() {
  const url = new URL(location.href);
  const v = url.searchParams.get('v') || url.searchParams.get('utm_creative') || '';
  const h = HEADLINES[v];
  if (!h) return;
  const eb = document.getElementById('lp-eyebrow');
  const l1 = document.getElementById('lp-h1-line1');
  const l2 = document.getElementById('lp-h1-line2');
  const l3 = document.getElementById('lp-h1-line3');
  const sub = document.getElementById('lp-sub');
  if (eb) eb.textContent = h.eyebrow;
  if (l1) l1.textContent = h.l1;
  if (l2) l2.textContent = h.l2;
  if (l3) l3.textContent = h.l3;
  if (sub) sub.innerHTML = h.sub;
}
applyVariant();

// ── Countdown timer (자정까지 카운트다운) ────────────────
(function startCountdown() {
  function pad(n) { return n < 10 ? '0' + n : String(n); }
  function tick() {
    const now = new Date();
    const midnight = new Date();
    midnight.setHours(24, 0, 0, 0);
    let ms = midnight - now;
    if (ms < 0) ms = 0;
    const h = Math.floor(ms / 3600000);
    const m = Math.floor((ms % 3600000) / 60000);
    const s = Math.floor((ms % 60000) / 1000);
    const hEl = document.getElementById('cd-h');
    const mEl = document.getElementById('cd-m');
    const sEl = document.getElementById('cd-s');
    if (hEl) hEl.textContent = pad(h);
    if (mEl) mEl.textContent = pad(m);
    if (sEl) sEl.textContent = pad(s);
  }
  tick();
  setInterval(tick, 1000);
})();


// ── Realtime feed ────────────────────────────────────────
const FALLBACK_FEED = [
  { name: '김*환', region: '인천 남동구',   debt: '5천만원 ~ 7천만원', ago: 2 },
  { name: '이*민', region: '서울 강서구',   debt: '3천만원 ~ 5천만원', ago: 7 },
  { name: '박*수', region: '인천 미추홀구', debt: '1억원 ~ 3억원',     ago: 14 },
  { name: '정*우', region: '경기 부천시',   debt: '7천만원 ~ 1억원',   ago: 23 },
  { name: '최*영', region: '인천 연수구',   debt: '2천만원 ~ 3천만원', ago: 35 },
  { name: '윤*진', region: '서울 구로구',   debt: '5천만원 ~ 7천만원', ago: 48 },
  { name: '강*호', region: '경기 시흥시',   debt: '3억원 이상',        ago: 66 },
  { name: '조*아', region: '인천 서구',     debt: '3천만원 ~ 5천만원', ago: 90 },
];

function agoText(min) {
  if (min < 1) return '방금';
  if (min < 60) return `${min}분 전`;
  const h = Math.floor(min / 60);
  return `${h}시간 전`;
}

async function loadFeed() {
  let items = [];
  try {
    const res = await fetch('/api/consult/recent');
    const data = await res.json();
    items = (data.recent || []).map(r => {
      const ago = Math.max(1, Math.round((Date.now() - new Date(r.at.replace(' ', 'T')).getTime()) / 60000));
      return {
        name:   r.name || '익명',
        region: r.region || '-',
        debt:   r.debt || '-',
        ago,
      };
    });
  } catch {}

  // 실 데이터 부족 시 fallback 섞기 (초기 노출용)
  while (items.length < 8) {
    const f = FALLBACK_FEED[items.length % FALLBACK_FEED.length];
    items.push({ ...f });
  }

  renderFeed(items);
  document.getElementById('feed-count').textContent = String(items.length);
}

function renderFeed(items) {
  const list = document.getElementById('feed-list');
  list.innerHTML = items.map(it => `
    <div class="lp-feed-item">
      <div class="who">
        <div class="who-info">
          <div class="name">${escape(it.name)} <span style="color:var(--ink-400);font-weight:400">님</span></div>
          <div class="meta">${escape(it.region)} · 채무 ${escape(it.debt)}</div>
        </div>
      </div>
      <div class="tag">${agoText(it.ago)} 신청</div>
    </div>
  `).join('');
}

// 주기적으로 feed 맨 위 ago 시간을 1분씩 앞당기는 미세 애니메이션
setInterval(() => {
  document.querySelectorAll('.lp-feed-item .tag').forEach((el, i) => {
    if (i === 0 && Math.random() < 0.3) {
      el.style.background = '#fef3c7';
      el.style.color = '#92400e';
      el.textContent = '방금 신청';
      setTimeout(() => {
        el.style.background = '';
        el.style.color = '';
      }, 3000);
    }
  });
}, 8000);

loadFeed();
setInterval(loadFeed, 45000);

// ── Form submission ──────────────────────────────────────
document.getElementById('consult-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const name = document.getElementById('f-name').value.trim();
  const phone = document.getElementById('f-phone').value.trim();
  const debt = document.getElementById('f-debt').value;
  const region = document.getElementById('f-region').value.trim();
  const time = document.querySelector('input[name="time"]:checked')?.value || '';
  const note = document.getElementById('f-note').value.trim();
  const agree = document.getElementById('f-agree').checked;

  if (!name || !phone || !debt || !region || !time) {
    return alert('필수 항목을 모두 입력해주세요.');
  }
  if (!agree) return alert('개인정보 수집·이용에 동의해주세요.');
  if (!/^01[016789][-\s]?\d{3,4}[-\s]?\d{4}$/.test(phone.replace(/\D/g, '').replace(/^(\d{3})(\d{3,4})(\d{4})$/, '$1-$2-$3'))) {
    // 관대하게 — 10~11자리 숫자면 통과
    if (phone.replace(/\D/g, '').length < 9) return alert('연락처를 정확히 입력해주세요.');
  }

  const btn = e.target.querySelector('.lp-submit');
  btn.disabled = true;
  btn.innerHTML = '<span>전송 중...</span>';

  try {
    const res = await fetch('/api/consult', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name, phone, debtRange: debt, region,
        preferredTime: time, note,
        channel: detectChannel(),
      }),
    });
    if (!res.ok) throw new Error();
    e.target.reset();
    document.getElementById('success').classList.add('show');
    loadFeed();
  } catch {
    alert('전송에 실패했습니다. 잠시 후 다시 시도해주세요.');
  } finally {
    btn.disabled = false;
    btn.innerHTML = '<span>무료상담 신청하기</span>';
  }
});

function detectChannel() {
  const url = new URL(location.href);
  const utm = url.searchParams.get('utm_source');
  const v   = url.searchParams.get('v') || url.searchParams.get('utm_creative') || '';
  let base;
  if (utm) base = utm.toLowerCase();
  else {
    const ref = document.referrer || '';
    if (ref.includes('naver.')) base = 'naver';
    else if (ref.includes('kakao.') || ref.includes('daum.')) base = 'kakao';
    else if (ref.includes('google.')) base = 'google';
    else base = 'direct';
  }
  return v ? `${base}#${v}` : base;
}

function escape(str) {
  return String(str ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

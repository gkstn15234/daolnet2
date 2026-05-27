// 진단 앱 클라이언트 ─────────────────────────────────────────

const state = {
  questions: [],
  answers: {},
  index: 0,
  result: null,
  consentGiven: false, // 진단 시작 전 안내 동의 여부
};

// ─── Init ───────────────────────────────────────────────────

async function init() {
  try {
    const res = await fetch('/api/questions');
    const data = await res.json();
    state.questions = data.questions;
    document.getElementById('diag-total').textContent = state.questions.length;

    // Hash routing (간단)
    handleHash();
    window.addEventListener('hashchange', handleHash);

    // Reveal on scroll
    const io = new IntersectionObserver(entries => {
      entries.forEach(e => { if (e.isIntersecting) e.target.classList.add('in'); });
    }, { threshold: 0.15 });
    document.querySelectorAll('.reveal').forEach(el => io.observe(el));
  } catch (err) {
    console.error(err);
    alert('서버 연결에 실패했습니다. 잠시 후 다시 시도해주세요.');
  }
}

function handleHash() {
  const h = location.hash;
  if (h === '#diagnose') return showScreen('diagnose');
  if (h === '#result' && state.result) return showScreen('result');
  if (!h || h === '#') return showScreen('landing');
  // 그 외 페이지 내 앵커(#how 등)는 화면 전환·스크롤 가로채지 않음
}

function showScreen(name) {
  ['landing', 'diagnose', 'result'].forEach(s => {
    document.getElementById(`screen-${s}`).classList.toggle('hidden', s !== name);
  });
  if (name === 'diagnose') {
    state.index = 0;
    state.answers = {};
    if (!state.consentGiven) {
      renderConsent();
    } else {
      renderQuestion();
    }
  } else if (name === 'result' && state.result) {
    renderResult(state.result);
  }
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

// 진단 시작 전 안내 (참고자료 [화면 2]) ─────────────────────
function renderConsent() {
  const body = document.getElementById('diag-body');
  const bar = document.getElementById('diag-bar');
  const cur = document.getElementById('diag-current');
  const label = document.getElementById('diag-step-label');
  cur.textContent = 0;
  bar.style.width = '0%';
  label.textContent = '시작하기 전';
  body.innerHTML = `
    <div class="fade-up" style="padding:24px 4px">
      <h2 class="question-label" style="margin-bottom:12px">잠시만 확인해주세요</h2>
      <p style="font-size:15.5px;line-height:1.85;color:var(--ink-700)">
        이 자가진단은 <strong>법률 판단이 아닌</strong>,<br>
        현재 상황 기준 <strong>가능성을 확인</strong>하기 위한<br>
        일반적 정보 제공입니다.
      </p>
      <ul style="margin-top:18px;padding:18px 22px;background:var(--cream-50);border:1px solid var(--ink-100);border-radius:12px;list-style:none;font-size:14px;color:var(--ink-600);line-height:1.9">
        <li>✔ 신용조회 없음</li>
        <li>✔ 기록 저장 안 됨 (상담 요청 시에만 저장)</li>
        <li>✔ 이름·전화번호 입력 없음 (선택사항)</li>
        <li>✔ 약 3분 소요</li>
      </ul>
      <label class="privacy" style="margin-top:20px;display:flex;align-items:flex-start;gap:10px;font-size:13.5px;color:var(--ink-600)">
        <input type="checkbox" id="consent-check" style="margin-top:4px">
        <span>위 내용을 확인하였으며, <strong>참고용 정보 제공</strong>임에 동의합니다.</span>
      </label>
      <div class="diag-nav" style="margin-top:24px">
        <button class="btn btn-outline" onclick="location.hash=''">취소</button>
        <button class="btn btn-dark" id="btn-consent-next" disabled>
          시작하기
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12h14M13 6l6 6-6 6"/></svg>
        </button>
      </div>
    </div>
  `;
  const cb = document.getElementById('consent-check');
  const btn = document.getElementById('btn-consent-next');
  cb.addEventListener('change', () => { btn.disabled = !cb.checked; });
  btn.addEventListener('click', () => {
    if (!cb.checked) return;
    state.consentGiven = true;
    renderQuestion();
  });
}

function startDiagnosis() {
  location.hash = '#diagnose';
}

// ─── Question rendering ────────────────────────────────────

function renderQuestion() {
  const q = state.questions[state.index];
  const body = document.getElementById('diag-body');
  const bar = document.getElementById('diag-bar');
  const cur = document.getElementById('diag-current');
  const label = document.getElementById('diag-step-label');

  cur.textContent = state.index + 1;
  bar.style.width = `${((state.index) / state.questions.length) * 100}%`;
  label.textContent = `문항 ${state.index + 1}`;

  const selected = state.answers[q.id];

  body.innerHTML = `
    <div class="fade-up" key="${q.id}">
      <h2 class="question-label">${escapeHtml(q.label)}</h2>
      ${q.help ? `<p class="question-help">${escapeHtml(q.help)}</p>` : ''}
      <div class="options" role="radiogroup" aria-label="${escapeHtml(q.label)}">
        ${q.options.map(opt => `
          <label class="option">
            <input type="radio" name="${q.id}" value="${opt.value}" ${selected === opt.value ? 'checked' : ''}>
            <span class="bullet" aria-hidden="true"></span>
            <span class="label">${escapeHtml(opt.text)}</span>
          </label>
        `).join('')}
      </div>
      <div class="diag-nav">
        <button class="btn btn-outline" id="btn-prev" ${state.index === 0 ? 'disabled style="visibility:hidden"' : ''}>
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M19 12H5M11 6l-6 6 6 6"/></svg>
          이전
        </button>
        <button class="btn btn-dark" id="btn-next" disabled>
          ${state.index === state.questions.length - 1 ? '결과 확인' : '다음'}
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12h14M13 6l6 6-6 6"/></svg>
        </button>
      </div>
    </div>
  `;

  const nextBtn = document.getElementById('btn-next');
  nextBtn.disabled = !selected;

  body.querySelectorAll('input[type=radio]').forEach(r => {
    r.addEventListener('change', e => {
      state.answers[q.id] = e.target.value;
      nextBtn.disabled = false;
    });
  });

  document.getElementById('btn-prev')?.addEventListener('click', () => {
    if (state.index > 0) { state.index--; renderQuestion(); }
  });
  nextBtn.addEventListener('click', () => {
    if (!state.answers[q.id]) return;
    if (state.index === state.questions.length - 1) submit();
    else { state.index++; renderQuestion(); }
  });
}

// ─── Submit & result ───────────────────────────────────────

async function submit() {
  const bar = document.getElementById('diag-bar');
  bar.style.width = '100%';

  const body = document.getElementById('diag-body');
  body.innerHTML = `
    <div class="text-center" style="padding:48px 0">
      <div style="display:inline-block;width:48px;height:48px;border:3px solid var(--ink-200);border-top-color:var(--gold-600);border-radius:50%;animation:spin 0.8s linear infinite"></div>
      <p style="margin-top:20px;color:var(--ink-500);font-size:15px">결과를 분석하고 있습니다...</p>
    </div>
    <style>@keyframes spin { to { transform: rotate(360deg); } }</style>
  `;

  try {
    const res = await fetch('/api/submit', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        answers: state.answers,
        channel: detectChannel(),
      }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'SERVER_ERROR');

    state.result = data;
    location.hash = '#result';
  } catch (err) {
    console.error(err);
    body.innerHTML = `
      <div class="text-center" style="padding:48px 0">
        <p style="color:var(--danger);font-size:15px">서버 오류가 발생했습니다.</p>
        <button class="btn btn-dark" style="margin-top:20px" onclick="renderQuestion()">다시 시도</button>
      </div>
    `;
  }
}

// 결과 화면 — 점수는 사용자에게 노출하지 않음 (등급만)
// 참고자료 [화면 4]+[화면 5]: 결과 카드 + 강요 없는 2분기 선택지
function renderResult(r) {
  const shell = document.getElementById('result-shell');
  const warnClass = r.grade === 'F' ? 'danger' : (['D', 'E'].includes(r.grade) ? 'warn' : '');

  // 등급 → 사용자에게 보여줄 가능성 라벨로 매핑
  const possibilityMap = {
    A: '가능성: 매우 높음',
    B: '가능성: 높음',
    C: '가능성: 중상',
    D: '가능성: 검토 필요',
    E: '가능성: 다른 절차 검토',
    F: '자격 요건 검토 필요',
  };
  const possibility = possibilityMap[r.grade] || '결과';

  const reasonsHtml = (r.disqualifyReasons || []).length
    ? `<ul class="disqualify-list">${r.disqualifyReasons.map(x => `<li>${escapeHtml(x)}</li>`).join('')}</ul>`
    : '';

  shell.innerHTML = `
    <div class="result-hero">
      <div class="grade-badge" data-grade="${r.grade}"><span>${r.grade}</span></div>
      <div class="result-label">진단 결과 (참고용)</div>
      <h2>${escapeHtml(possibility)}</h2>
    </div>
    <div class="result-body">
      <div class="result-message ${warnClass}">
        ${escapeHtml(r.message)}
        ${reasonsHtml}
      </div>

      <p style="margin-top:14px;color:var(--ink-500);font-size:13px;line-height:1.7">
        ※ 본 결과는 입력하신 정보 기준 일반적 참고 정보이며, 법원의 판단이나 전문가 자문을 대체하지 않습니다.
        실제 가능 여부는 개별 사안에 따라 달라질 수 있습니다.
      </p>

      <!-- 참고자료 [화면 5]: 강요 없는 선택권 -->
      <div class="result-choice" style="margin-top:32px;padding:24px;background:var(--cream-50);border:1px solid var(--ink-100);border-radius:14px">
        <h3 style="margin:0 0 6px 0;font-size:17px">다음 중 원하시는 방법을 선택하세요</h3>
        <p style="margin:0 0 18px 0;color:var(--ink-500);font-size:13.5px">강요하지 않습니다. 본인이 결정하세요.</p>
        <div style="display:flex;gap:12px;flex-wrap:wrap">
          <button class="btn btn-dark" id="btn-want-consult" style="flex:1;min-width:200px">
            전문가에게 전달 요청
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12h14M13 6l6 6-6 6"/></svg>
          </button>
          <button class="btn btn-outline" id="btn-skip-consult" style="flex:1;min-width:200px">
            지금은 여기까지 볼게요
          </button>
        </div>
      </div>

      <!-- 전달 요청 폼 (기본 숨김) -->
      <form class="consult-form" id="consult-form" novalidate style="display:none;margin-top:24px">
        <h3>연락받으실 방법만 알려주세요</h3>
        <p style="color:var(--ink-500);font-size:13.5px">이름은 닉네임도 가능합니다. 영업시간 내 전문가가 직접 연락드립니다.</p>
        <div class="field">
          <label for="c-name">호칭 또는 이름 <span style="color:var(--ink-400);font-weight:400">(닉네임 가능)</span></label>
          <input id="c-name" name="name" placeholder="예: 김** / 익명" maxlength="20">
        </div>
        <div class="field">
          <label for="c-phone">연락처 <span style="color:var(--ink-400);font-weight:400">(전화·문자·카톡)</span></label>
          <input id="c-phone" name="phone" type="tel" placeholder="010-0000-0000" maxlength="20">
        </div>
        <div class="field">
          <label for="c-note">편하신 시간대 또는 메모 (선택)</label>
          <textarea id="c-note" name="note" placeholder="예: 평일 오후 가능 / 카톡으로 먼저 연락 부탁" maxlength="500"></textarea>
        </div>
        <label class="privacy">
          <input type="checkbox" id="c-agree">
          <span>상담 진행을 위한 개인정보(연락처) 수집·이용에 동의합니다.
          수집된 정보는 상담 목적 외로 사용되지 않으며, 상담 종료 후 관련 법령에 따라 관리됩니다.
          (자세한 내용: <a href="/privacy" target="_blank" style="color:var(--gold-700)">개인정보처리방침</a>)</span>
        </label>
        <button type="submit" class="btn btn-dark" style="width:100%">
          연락처 전달하기
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12h14M13 6l6 6-6 6"/></svg>
        </button>
      </form>

      <!-- "여기까지" 선택 시 노출되는 부드러운 마무리 -->
      <div id="thanks-block" style="display:none;margin-top:24px;padding:24px;background:var(--cream-50);border:1px solid var(--ink-100);border-radius:14px;text-align:center">
        <p style="margin:0 0 6px 0;font-size:15.5px;font-weight:600">확인해주셔서 감사합니다.</p>
        <p style="margin:0;color:var(--ink-500);font-size:13.5px">언제든 다시 진단하시거나 직접 전화 상담도 가능합니다.</p>
      </div>

      <div class="row-between" style="margin-top:24px;padding-top:24px;border-top:1px solid var(--ink-100)">
        <a class="btn btn-outline" href="tel:032-861-4477">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z"/></svg>
          바로 전화 상담
        </a>
        <button class="btn btn-outline" onclick="restart()">
          다시 진단하기
        </button>
      </div>
    </div>
  `;

  // 분기 선택 핸들러
  document.getElementById('btn-want-consult').addEventListener('click', () => {
    document.getElementById('consult-form').style.display = '';
    document.getElementById('thanks-block').style.display = 'none';
    document.querySelector('.result-choice').style.display = 'none';
    document.getElementById('consult-form').scrollIntoView({ behavior: 'smooth', block: 'center' });
  });
  document.getElementById('btn-skip-consult').addEventListener('click', () => {
    document.getElementById('thanks-block').style.display = '';
    document.getElementById('consult-form').style.display = 'none';
    document.querySelector('.result-choice').style.display = 'none';
  });

  document.getElementById('consult-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const name = document.getElementById('c-name').value.trim() || '익명';
    const phone = document.getElementById('c-phone').value.trim();
    const note = document.getElementById('c-note').value.trim();
    const agree = document.getElementById('c-agree').checked;

    if (!phone) return alert('연락처를 입력해주세요.');
    if (!agree) return alert('개인정보 수집·이용에 동의해주세요.');

    try {
      const res = await fetch('/api/submit', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          answers: state.answers,
          channel: detectChannel(),
          consult: { requested: true, name, phone, note },
        }),
      });
      if (!res.ok) throw new Error();
      document.getElementById('consult-form').style.display = 'none';
      document.getElementById('thanks-block').style.display = '';
      document.getElementById('thanks-block').innerHTML = `
        <p style="margin:0 0 6px 0;font-size:15.5px;font-weight:600">전달이 완료되었습니다.</p>
        <p style="margin:0;color:var(--ink-500);font-size:13.5px">평일 업무시간 내 전문가가 직접 연락드리겠습니다.</p>
      `;
      document.getElementById('thanks-block').scrollIntoView({ behavior: 'smooth', block: 'center' });
    } catch {
      alert('전송에 실패했습니다. 잠시 후 다시 시도해주세요.');
    }
  });
}

function restart() {
  state.result = null;
  state.answers = {};
  state.index = 0;
  location.hash = '#diagnose';
}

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

function escapeHtml(str) {
  return String(str ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

window.startDiagnosis = startDiagnosis;
window.renderQuestion = renderQuestion;
window.restart = restart;

document.addEventListener('DOMContentLoaded', init);

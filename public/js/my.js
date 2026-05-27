(async function () {
  const meRes = await fetch('/api/auth/me').then(r => r.json());
  if (!meRes.user) { location.href = '/login?next=/my/'; return; }
  const u = meRes.user;

  document.getElementById('my-avatar').textContent = u.name[0];
  document.getElementById('my-name').textContent = u.name + '님';
  document.getElementById('my-email').textContent = u.email + (u.phone ? ' · ' + u.phone : '');

  // 진단 이력
  const leads = (await fetch('/api/my/leads').then(r => r.json())).leads;
  document.getElementById('my-leads').innerHTML = leads.length ? leads.map(l => `
    <div class="my-item">
      <div>
        <div class="k">${l.created_at}</div>
        <div class="v" style="margin-top:4px">
          ${l.source === 'landing'
            ? '<span class="grade-chip lp" style="margin-right:8px">상담신청</span>'
            : `<span class="grade-chip ${l.grade}" style="margin-right:8px">${l.grade}</span> ${l.score}점`}
          · 채무 ${l.debt_range || '-'}
        </div>
      </div>
      <span style="font-size:12px;color:${l.consult_requested ? 'var(--gold-700)' : 'var(--ink-400)'}">
        ${l.consult_requested ? '상담 요청됨' : '진단만'}
      </span>
    </div>
  `).join('') : '<div class="my-empty">아직 진단 이력이 없습니다. <a href="/" style="color:var(--gold-700)">첫 진단 시작하기</a></div>';

  function escape(s) { return String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }
})();

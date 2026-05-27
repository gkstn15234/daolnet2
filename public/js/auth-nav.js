// 공통 네비게이션 + 로그인 상태 주입
// 각 페이지가 <div id="auth-slot"></div> 를 포함하면 자동 렌더링

(function () {
  async function init() {
    const slot = document.getElementById('auth-slot');
    if (!slot) return;
    try {
      const res = await fetch('/api/auth/me');
      const data = await res.json();
      slot.innerHTML = data.user ? loggedIn(data.user) : loggedOut();
    } catch {
      slot.innerHTML = loggedOut();
    }
  }
  function loggedIn(u) {
    return `
      <div class="auth-menu">
        <a href="/my/" class="auth-link">
          <span class="auth-avatar">${escape(u.name[0])}</span>
          <span class="auth-name">${escape(u.name)}님</span>
        </a>
        <button class="auth-logout" onclick="authLogout()">로그아웃</button>
      </div>
    `;
  }
  function loggedOut() {
    return `
      <div class="auth-menu">
        <a href="/login" class="auth-link auth-login">로그인</a>
        <a href="/login?mode=register" class="auth-link auth-register">회원가입</a>
      </div>
    `;
  }
  window.authLogout = async function () {
    await fetch('/api/auth/logout', { method: 'POST' });
    location.reload();
  };
  function escape(s) { return String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }
  document.addEventListener('DOMContentLoaded', init);
})();

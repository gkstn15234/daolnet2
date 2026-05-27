// Capacitor 네이티브 셸 — 앱 모드 감지 → 상단 컴팩트 nav + 햄버거 시트 + 하단 탭바
// 웹 브라우저에서는 no-op. 모든 페이지에 일관 적용.
(function () {
  if (typeof window === 'undefined') return;
  const cap = window.Capacitor;

  // ── preview 모드: ?preview=app 이면 Capacitor 없이도 앱 셸 강제 ──
  // sessionStorage에 저장해서 페이지 전환 후에도 유지
  try {
    const qs = new URLSearchParams(location.search);
    const pv = qs.get('preview');
    if (pv === 'app') sessionStorage.setItem('_preview', 'app');
    else if (pv === 'web') sessionStorage.removeItem('_preview');
  } catch (_) {}
  const previewApp = (() => { try { return sessionStorage.getItem('_preview') === 'app'; } catch (_) { return false; } })();

  const isApp = (cap && typeof cap.isNativePlatform === 'function' && cap.isNativePlatform()) || previewApp;

  // ── ① StatusBar 톤 매칭 ─────────────────────────────
  if (isApp) {
    const body = document.body;
    const themeMeta = document.querySelector('meta[name="theme-color"]');
    const themeColor = themeMeta ? (themeMeta.getAttribute('content') || '').toLowerCase() : '';
    const explicitDark = body.classList.contains('lp-body') || body.classList.contains('app-dark');
    const darkByTheme = /^#0[0-3]/.test(themeColor) || /^#1[0-9a-f]/.test(themeColor);
    const dark = explicitDark || darkByTheme;
    const navy = '#0f1a2e';
    const cream = '#faf8f4';

    // 네이티브 플러그인 호출은 실제 Capacitor 환경에서만
    if (cap && cap.Plugins) {
      const StatusBar = cap.Plugins.StatusBar;
      if (StatusBar) {
        try { StatusBar.setOverlaysWebView({ overlay: false }); } catch (_) {}
        try { StatusBar.setBackgroundColor({ color: dark ? navy : cream }); } catch (_) {}
        try { StatusBar.setStyle({ style: dark ? 'LIGHT' : 'DARK' }); } catch (_) {}
      }
      const App = cap.Plugins.App;
      if (App && App.addListener) {
        App.addListener('backButton', function (ev) {
          const sheet = document.querySelector('.app-sheet.open');
          if (sheet) { sheet.classList.remove('open'); return; }
          if (ev && ev.canGoBack) window.history.back();
          else if (App.exitApp) App.exitApp();
        });

        // Deep link 처리: juanlaw://pay/success?orderId=... → 시스템 브라우저 닫고 결과 페이지 이동
        App.addListener('appUrlOpen', function (data) {
          if (!data || !data.url) return;
          try {
            const u = new URL(data.url);
            if (u.protocol === 'juanlaw:') {
              // 시스템 브라우저(Chrome Custom Tab) 닫기
              if (cap.Plugins.Browser && cap.Plugins.Browser.close) {
                cap.Plugins.Browser.close().catch(() => {});
              }
              // 앱 내부 페이지로 이동 (마이페이지에서 결제 내역 확인 가능)
              const isSuccess = u.host === 'pay' && u.pathname.indexOf('/success') === 0;
              window.location.href = isSuccess ? '/my/' : '/pay';
            }
          } catch (e) { console.warn('appUrlOpen parse fail', e); }
        });
      }
    }

    body.classList.add('app-mode');
    if (previewApp) body.classList.add('preview-mode');
  }

  // ── ② 컴팩트 nav + 햄버거 + 시트 + 탭바 DOM 주입 ─────
  function injectShell() {
    if (!document.body) return;
    if (document.querySelector('.app-tabbar')) return; // 중복 방지

    const path = location.pathname;
    const onLP    = path.startsWith('/lp');
    const onMy    = path.startsWith('/my');
    const onLogin = path.startsWith('/login');
    const onTerms = path.startsWith('/terms') || path.startsWith('/privacy');

    // ── 햄버거 버튼: 기존 nav 또는 lp-topbar 안에 삽입 ──
    const navEl = document.querySelector('.nav .nav-inner') ||
                  document.querySelector('.lp-topbar-inner') ||
                  document.querySelector('.my-nav-inner') ||
                  document.querySelector('.install-nav-inner');
    if (navEl && !navEl.querySelector('.app-burger')) {
      const burger = document.createElement('button');
      burger.className = 'app-burger';
      burger.setAttribute('aria-label', '메뉴 열기');
      burger.innerHTML = '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><line x1="3" y1="6" x2="21" y2="6"/><line x1="3" y1="12" x2="21" y2="12"/><line x1="3" y1="18" x2="21" y2="18"/></svg>';
      burger.addEventListener('click', () => sheet.classList.add('open'));
      navEl.appendChild(burger);
    }

    // ── 시트(전체 메뉴) ──
    const sheet = document.createElement('aside');
    sheet.className = 'app-sheet';
    sheet.innerHTML = `
      <div class="app-sheet-backdrop"></div>
      <div class="app-sheet-panel" role="dialog" aria-label="메뉴">
        <header class="app-sheet-head">
          <div class="brand" style="font-family:var(--font-serif);font-weight:700;color:var(--navy-900)">
            <span class="brand-mark">主</span>
            <span style="font-size:15px;margin-left:10px">회생파산지원보호센터</span>
          </div>
          <button class="app-sheet-close" aria-label="닫기">
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="M18 6 6 18M6 6l12 12"/></svg>
          </button>
        </header>
        <div class="app-sheet-auth" id="app-sheet-auth"><!-- JS auth --></div>
        <nav class="app-sheet-nav">
          <a href="/lp/" data-close>
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m3 9 9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/></svg>
            <span>홈</span>
          </a>
          <a href="/index.html" data-close>
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 11h6"/><path d="M9 15h6"/><path d="M17 3H7a2 2 0 0 0-2 2v14l4-2 4 2 4-2 4 2V5a2 2 0 0 0-2-2z"/></svg>
            <span>자가진단</span>
          </a>
          <a href="/lp/#lp-form" data-close>
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></svg>
            <span>상담신청</span>
          </a>
          <a href="tel:032-861-4477" data-close>
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z"/></svg>
            <span>전화 상담 · 032-861-4477</span>
          </a>
          <div class="app-sheet-divider"></div>
          <a href="/terms" data-close>
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/></svg>
            <span>이용약관</span>
          </a>
          <a href="/privacy" data-close>
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 2 3 7v6c0 5 9 9 9 9s9-4 9-9V7l-9-5z"/></svg>
            <span>개인정보처리방침</span>
          </a>
        </nav>
        <footer class="app-sheet-foot">
          <div><strong>회생파산지원보호센터</strong> · 대표 황찬욱</div>
          <div>인천 미추홀구 소성로 197</div>
          <div>사업자 131-94-01035</div>
        </footer>
      </div>
    `;
    document.body.appendChild(sheet);

    // 시트 닫기 핸들러
    sheet.querySelector('.app-sheet-backdrop').addEventListener('click', () => sheet.classList.remove('open'));
    sheet.querySelector('.app-sheet-close').addEventListener('click', () => sheet.classList.remove('open'));
    sheet.querySelectorAll('[data-close]').forEach(a => {
      a.addEventListener('click', () => sheet.classList.remove('open'));
    });

    // ── 하단 탭바 ──
    const tabbar = document.createElement('nav');
    tabbar.className = 'app-tabbar';
    tabbar.setAttribute('aria-label', '하단 메뉴');
    tabbar.innerHTML = `
      <a href="/index.html" class="app-tab ${path === '/' || path === '/index.html' ? 'active' : ''}" data-tab="home">
        <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m3 9 9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/></svg>
        <span>진단</span>
      </a>
      <a href="/lp/#lp-form" class="app-tab ${onLP ? 'active' : ''}" data-tab="consult">
        <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></svg>
        <span>상담</span>
      </a>
      <a href="tel:032-861-4477" class="app-tab app-tab-call" data-tab="call">
        <span class="app-tab-call-bg">
          <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z"/></svg>
        </span>
        <span>전화</span>
      </a>
    `;
    document.body.appendChild(tabbar);

    // 시트 안 auth 정보 채우기
    fetch('/api/auth/me').then(r => r.json()).then(d => {
      const wrap = sheet.querySelector('#app-sheet-auth');
      if (!wrap) return;
      if (d.user) {
        wrap.innerHTML = `
          <div class="app-sheet-user">
            <div class="app-sheet-avatar">${escapeHtml(d.user.name[0] || 'U')}</div>
            <div>
              <div class="app-sheet-username">${escapeHtml(d.user.name || '')} 님</div>
              <div class="app-sheet-email">${escapeHtml(d.user.email || '')}</div>
            </div>
            <button class="app-sheet-logout" id="app-logout">로그아웃</button>
          </div>
        `;
        wrap.querySelector('#app-logout').addEventListener('click', async () => {
          await fetch('/api/auth/logout', { method: 'POST' });
          sheet.classList.remove('open');
          location.reload();
        });
      } else {
        wrap.innerHTML = `
          <div class="app-sheet-user">
            <a href="/login" class="app-sheet-cta-outline" data-close>로그인</a>
            <a href="/login?mode=register" class="app-sheet-cta" data-close>회원가입</a>
          </div>
        `;
        wrap.querySelectorAll('[data-close]').forEach(a => a.addEventListener('click', () => sheet.classList.remove('open')));
      }
    }).catch(() => {});
  }

  function escapeHtml(s) {
    return String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', injectShell);
  } else {
    injectShell();
  }
})();

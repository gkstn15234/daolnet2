(async function () {
  // 로그인 필수
  const me = (await fetch('/api/auth/me').then(r => r.json())).user;
  if (!me) { location.href = '/login?next=/pay'; return; }

  const { products, clientKey } = await fetch('/api/products').then(r => r.json());
  const tossPayments = TossPayments(clientKey);

  let selected = null;

  const listEl = document.getElementById('product-list');
  const btn = document.getElementById('pay-btn');

  // 약관 동의 체크박스
  const agreeAll = document.getElementById('agree-all');
  const agreeItems = document.querySelectorAll('.agree-item');
  function updateBtnState() {
    const allAgreed = Array.from(agreeItems).every(i => i.checked);
    btn.disabled = !(selected && allAgreed);
    if (!allAgreed && selected) btn.textContent = '필수 약관에 동의해주세요';
    else if (selected) btn.textContent = `₩${selected.amount.toLocaleString('ko-KR')} 결제하기`;
  }
  agreeAll?.addEventListener('change', () => {
    agreeItems.forEach(i => i.checked = agreeAll.checked);
    updateBtnState();
  });
  agreeItems.forEach(i => i.addEventListener('change', () => {
    if (agreeAll) agreeAll.checked = Array.from(agreeItems).every(x => x.checked);
    updateBtnState();
  }));

  listEl.innerHTML = products.map(p => `
    <div class="product-card" data-id="${p.id}">
      <div>
        <h4>${escape(p.name)}</h4>
        <p class="desc">${escape(p.description)}</p>
      </div>
      <div class="price">₩${p.amount.toLocaleString('ko-KR')}<small>원</small></div>
    </div>
  `).join('');

  listEl.querySelectorAll('.product-card').forEach(card => {
    card.addEventListener('click', () => {
      listEl.querySelectorAll('.product-card').forEach(c => c.classList.remove('selected'));
      card.classList.add('selected');
      selected = products.find(p => p.id === card.dataset.id);
      updateBtnState();
    });
  });

  btn.addEventListener('click', async () => {
    if (!selected) return;
    btn.disabled = true;
    btn.textContent = '결제 준비 중...';
    try {
      // 서버에 주문 생성
      const order = await fetch('/api/orders', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ productId: selected.id }),
      }).then(r => r.json());

      if (!order.orderId) throw new Error('주문 생성 실패');

      // 앱 모드: 시스템 브라우저(Chrome Custom Tabs)로 결제 진행
      const cap = window.Capacitor;
      const isApp = cap && typeof cap.isNativePlatform === 'function' && cap.isNativePlatform();
      if (isApp && cap.Plugins && cap.Plugins.Browser) {
        const launchUrl = `${location.origin}/pay/launch.html?` + new URLSearchParams({
          orderId: order.orderId,
          amount: String(order.amount),
          orderName: order.orderName,
          customerName: order.customerName || '',
          customerEmail: order.customerEmail || '',
          clientKey,
        }).toString();
        await cap.Plugins.Browser.open({ url: launchUrl, presentationStyle: 'popover' });
        btn.disabled = false;
        btn.textContent = `₩${selected.amount.toLocaleString('ko-KR')} 결제하기`;
        return;
      }

      // 웹 모드: 기존 Toss SDK 리다이렉트
      await tossPayments.requestPayment('카드', {
        amount: order.amount,
        orderId: order.orderId,
        orderName: order.orderName,
        customerName: order.customerName,
        customerEmail: order.customerEmail,
        successUrl: `${location.origin}/pay/success`,
        failUrl: `${location.origin}/pay/fail`,
      });
    } catch (err) {
      console.error(err);
      alert('결제 준비 중 오류가 발생했습니다. 다시 시도해주세요.');
      btn.disabled = false;
      btn.textContent = `₩${selected.amount.toLocaleString('ko-KR')} 결제하기`;
    }
  });

  function escape(s) { return String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }
})();

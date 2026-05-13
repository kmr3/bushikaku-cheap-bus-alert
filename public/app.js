const state = {
  config: null,
  subscription: null
};

const elements = {
  statusText: document.querySelector('#statusText'),
  subscriptionText: document.querySelector('#subscriptionText'),
  lastRunText: document.querySelector('#lastRunText'),
  countText: document.querySelector('#countText'),
  deals: document.querySelector('#deals'),
  events: document.querySelector('#events'),
  enableButton: document.querySelector('#enableButton'),
  refreshButton: document.querySelector('#refreshButton'),
  testButton: document.querySelector('#testButton')
};

function formatYen(value) {
  return `${Number(value).toLocaleString('ja-JP')}円`;
}

function getDeparture(route) {
  return String(route).split('→')[0]?.trim() ?? '';
}

function matchesDeparture(deal, departureFilter) {
  if (!departureFilter) return true;
  return getDeparture(deal.route).includes(departureFilter);
}

function formatDate(value) {
  if (!value) return '-';
  return new Intl.DateTimeFormat('ja-JP', {
    month: 'numeric',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit'
  }).format(new Date(value));
}

function escapeHtml(value) {
  return String(value)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#039;');
}

function urlBase64ToUint8Array(base64String) {
  const padding = '='.repeat((4 - base64String.length % 4) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const rawData = window.atob(base64);
  return Uint8Array.from([...rawData].map((char) => char.charCodeAt(0)));
}

async function fetchJson(url, options) {
  const response = await fetch(url, options);
  if (!response.ok) {
    const body = await response.json().catch(() => ({}));
    throw new Error(body.error || `通信に失敗しました: ${response.status}`);
  }
  return response.json();
}

async function loadConfig() {
  state.config = await fetchJson('/api/config');
}

async function updateSubscriptionStatus() {
  if (!('serviceWorker' in navigator) || !('PushManager' in window)) {
    elements.subscriptionText.textContent = '非対応';
    elements.enableButton.disabled = true;
    return;
  }

  const registration = await navigator.serviceWorker.register('/sw.js');
  state.subscription = await registration.pushManager.getSubscription();
  elements.subscriptionText.textContent = state.subscription ? '有効' : '未登録';
  elements.enableButton.textContent = state.subscription ? '通知を解除' : '通知を有効化';
}

async function toggleSubscription() {
  const registration = await navigator.serviceWorker.ready;

  if (state.subscription) {
    const endpoint = state.subscription.endpoint;
    await state.subscription.unsubscribe();
    await fetchJson('/api/subscriptions', {
      method: 'DELETE',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ endpoint })
    });
    state.subscription = null;
  } else {
    const permission = await Notification.requestPermission();
    if (permission !== 'granted') return;

    state.subscription = await registration.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: urlBase64ToUint8Array(state.config.publicKey)
    });

    await fetchJson('/api/subscriptions', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(state.subscription)
    });
  }

  await updateSubscriptionStatus();
  await loadStatus();
}

function renderDeals(deals, settings) {
  const thresholdYen = settings.thresholdYen;
  const departureFilter = settings.departureFilter || '';
  const eligible = deals.filter((deal) => deal.priceYen <= thresholdYen && matchesDeparture(deal, departureFilter));
  elements.countText.textContent = `${eligible.length}件`;

  if (eligible.length === 0) {
    const prefix = departureFilter ? `${escapeHtml(departureFilter)}発で` : '';
    elements.deals.innerHTML = `<p class="empty">今のところ${prefix}${formatYen(thresholdYen)}以下の候補はありません。</p>`;
    return;
  }

  elements.deals.innerHTML = eligible.slice(0, 60).map((deal) => `
    <a class="deal" href="${escapeHtml(deal.url)}" target="_blank" rel="noreferrer">
      <span class="route">${escapeHtml(deal.route)}</span>
      <span class="price">${formatYen(deal.priceYen)}</span>
      <span class="meta">${escapeHtml(deal.month)} / ${escapeHtml(deal.source)}</span>
    </a>
  `).join('');
}

function renderEvents(events) {
  if (!events.length) {
    elements.events.innerHTML = '<p class="empty">まだ確認ログはありません。</p>';
    return;
  }

  elements.events.innerHTML = events.map((event) => {
    const hasError = Boolean(event.error);
    const main = hasError
      ? event.error
      : `${event.eligibleDeals}件候補 / 新着${event.newDeals}件${event.seeded ? ' / 初回記録' : ''}`;
    return `
      <div class="event ${hasError ? 'error' : ''}">
        <span>${escapeHtml(main)}</span>
        <span>${formatDate(event.checkedAt)}</span>
      </div>
    `;
  }).join('');
}

async function loadStatus() {
  const status = await fetchJson('/api/status');
  const running = status.monitor.running ? '確認中' : '待機中';
  elements.statusText.textContent = `${running} / ${status.settings.intervalMinutes}分間隔`;
  elements.lastRunText.textContent = formatDate(status.lastRun?.finishedAt || status.lastRun?.checkedAt);
  renderDeals(status.latestDeals || [], status.settings);
  renderEvents(status.events || []);
}

async function runManualCheck(forceNotifyExisting = false) {
  elements.statusText.textContent = '確認中';
  await fetchJson('/api/check', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ forceNotifyExisting })
  });
  await loadStatus();
}

elements.enableButton.addEventListener('click', () => {
  toggleSubscription().catch((error) => alert(error.message));
});

elements.refreshButton.addEventListener('click', () => {
  runManualCheck(false).catch((error) => alert(error.message));
});

elements.testButton.addEventListener('click', () => {
  runManualCheck(true).catch((error) => alert(error.message));
});

await loadConfig();
await updateSubscriptionStatus();
await loadStatus();
setInterval(loadStatus, 30000);

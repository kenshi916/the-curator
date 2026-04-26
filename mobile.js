// ═══════════════════════════════════════════════════════════
//  influx — mobile helper
//  Include <script src="mobile.js"></script> on every page.
//
//  Responsibilities:
//   • Register the service worker
//   • Show "Add to Home Screen" banner (Android + iOS paths)
//   • Expose window.haptic() for tap feedback
//   • Ask for push notification permission after first meaningful action
//   • Fix iOS 100vh bounce
// ═══════════════════════════════════════════════════════════

(function () {
  'use strict';

  // ── Register service worker ──
  if ('serviceWorker' in navigator) {
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('/sw.js').catch(() => {});
    });
  }

  // ── Haptics (Android vibrate API; silent no-op on iOS but safe) ──
  window.haptic = function (kind) {
    if (!navigator.vibrate) return;
    try {
      if (kind === 'success') navigator.vibrate([40, 30, 40]);
      else if (kind === 'error') navigator.vibrate([80, 40, 80, 40, 80]);
      else if (kind === 'long') navigator.vibrate(40);
      else navigator.vibrate(12);
    } catch {}
  };

  // ── Global tap haptic on buttons + chips (very subtle) ──
  document.addEventListener('click', (e) => {
    const t = e.target.closest('button, .chip, [role="button"]');
    if (!t) return;
    // Only for buttons that opt in via data-haptic, or common primary patterns
    if (t.matches('[data-haptic], [type="submit"], .btn-primary, .rail-btn')) {
      window.haptic();
    }
  }, { passive: true });

  // ── PWA install prompt (Android / Chrome) ──
  let deferredPrompt = null;
  const dismissedKey = 'curator_a2hs_dismissed_at';
  const recentlyDismissed = () => {
    const t = parseInt(localStorage.getItem(dismissedKey) || '0');
    return Date.now() - t < 7 * 24 * 3600 * 1000; // 7 days
  };
  const isStandalone = () =>
    window.matchMedia('(display-mode: standalone)').matches ||
    window.navigator.standalone === true;

  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    deferredPrompt = e;
    if (isStandalone() || recentlyDismissed()) return;
    // Delay so it doesn't interrupt the first render
    setTimeout(showA2HSBanner, 2500);
  });

  // iOS fallback (no beforeinstallprompt event on Safari)
  const isIOS = /iPhone|iPad|iPod/i.test(navigator.userAgent);
  if (isIOS && !isStandalone() && !recentlyDismissed()) {
    setTimeout(showA2HSBanner, 3000);
  }

  function showA2HSBanner() {
    if (document.getElementById('a2hsBanner')) return;
    const css = `
      #a2hsBanner { position:fixed; left:12px; right:12px; bottom:88px; z-index:9999;
        background:rgba(20,20,24,0.92); backdrop-filter:blur(24px) saturate(180%);
        border:1px solid rgba(255,255,255,0.08); border-radius:16px; padding:12px 14px;
        display:flex; align-items:center; gap:12px;
        box-shadow:0 16px 48px rgba(0,0,0,0.4);
        animation:a2hsIn 0.4s cubic-bezier(0.22,1,0.36,1); font-family:'Inter',sans-serif;
      }
      @keyframes a2hsIn { from { opacity:0; transform:translateY(24px); } to { opacity:1; transform:translateY(0); } }
      #a2hsBanner .a2hs-icon { width:40px; height:40px; border-radius:10px; flex-shrink:0;
        background:linear-gradient(135deg,#ff5733,#ff3322); display:flex; align-items:center; justify-content:center; }
      #a2hsBanner .a2hs-icon img { width:26px; height:26px; }
      #a2hsBanner .a2hs-txt { flex:1; min-width:0; }
      #a2hsBanner .a2hs-title { font-size:12px; font-weight:800; color:white; line-height:1.2; }
      #a2hsBanner .a2hs-sub { font-size:10px; color:rgba(255,255,255,0.55); margin-top:2px; line-height:1.3; }
      #a2hsBanner .a2hs-btn { border:none; cursor:pointer; padding:8px 14px; border-radius:999px;
        font-size:10px; font-weight:800; text-transform:uppercase; letter-spacing:0.06em;
        background:white; color:#000; flex-shrink:0; }
      #a2hsBanner .a2hs-close { background:transparent; border:none; cursor:pointer;
        width:24px; height:24px; display:flex; align-items:center; justify-content:center;
        color:rgba(255,255,255,0.4); flex-shrink:0; }
    `;
    const style = document.createElement('style'); style.textContent = css;
    document.head.appendChild(style);

    const banner = document.createElement('div');
    banner.id = 'a2hsBanner';
    banner.innerHTML = `
      <div class="a2hs-icon">
        <img src="/icon-192.png" alt="" onerror="this.style.display='none';this.parentElement.innerHTML='<span style=\\'font-size:22px;color:white;\\'>📲</span>';"/>
      </div>
      <div class="a2hs-txt">
        <div class="a2hs-title">Install influx</div>
        <div class="a2hs-sub">${isIOS ? 'Tap Share → Add to Home Screen' : 'Get the full app experience'}</div>
      </div>
      ${isIOS ? '' : '<button class="a2hs-btn" id="a2hsInstall">Install</button>'}
      <button class="a2hs-close" id="a2hsClose" aria-label="Dismiss">
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round"><path d="M18 6L6 18M6 6l12 12"/></svg>
      </button>
    `;
    document.body.appendChild(banner);

    document.getElementById('a2hsClose').addEventListener('click', () => {
      localStorage.setItem(dismissedKey, String(Date.now()));
      banner.remove();
    });
    const installBtn = document.getElementById('a2hsInstall');
    if (installBtn) installBtn.addEventListener('click', async () => {
      if (!deferredPrompt) { banner.remove(); return; }
      deferredPrompt.prompt();
      const choice = await deferredPrompt.userChoice;
      localStorage.setItem(dismissedKey, String(Date.now()));
      deferredPrompt = null;
      banner.remove();
    });
  }

  // ── Push notification permission (ask only after user engagement) ──
  window.requestPushPermission = async function () {
    if (!('Notification' in window) || !('serviceWorker' in navigator)) return null;
    if (Notification.permission === 'granted') return 'granted';
    if (Notification.permission === 'denied') return 'denied';
    try {
      const result = await Notification.requestPermission();
      if (result === 'granted') {
        // Future: subscribe with pushManager.subscribe() + VAPID keys
        console.log('Push permission granted');
      }
      return result;
    } catch { return null; }
  };

  // ── Fix iOS bounce / pull-to-refresh on non-scrollable body ──
  try {
    document.documentElement.style.overscrollBehaviorY = 'contain';
    document.body.style.overscrollBehaviorY = 'contain';
  } catch {}

  // ── Safe-area inset CSS variables for older browsers ──
  try {
    const testEl = document.createElement('div');
    testEl.style.paddingBottom = 'env(safe-area-inset-bottom)';
    document.body.appendChild(testEl);
    const hasSafeArea = getComputedStyle(testEl).paddingBottom !== '0px';
    testEl.remove();
    if (!hasSafeArea) {
      document.documentElement.style.setProperty('--sai-top', '0px');
      document.documentElement.style.setProperty('--sai-bottom', '0px');
    }
  } catch {}
})();

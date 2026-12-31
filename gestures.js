// Gesture Android: tasto/gesto indietro, scorrimento tra le schede, vibrazione leggera
(() => {
  const $ = id => document.getElementById(id);
  const open = el => el && !el.classList.contains('hidden') && el.getClientRects().length > 0;
  const TABS = ['tabPlay', 'tabAlbum', 'tabAch', 'tabSettings'];
  const EXTRA = { albumScreen: 1, achScreen: 2, settingsScreen: 3 };
  const tabIndex = () => { for (const id in EXTRA) if (open($(id))) return EXTRA[id]; return 0; };
  const inGame = () => open($('wheelScreen')) || open($('cardScreen'));
  const go = i => { $(TABS[i]).click(); window.scrollTo(0, 0); navigator.vibrate?.(8); };

  let toastEl, toastTimer;
  function hint(msg) {
    if (!toastEl) {
      toastEl = document.createElement('div');
      toastEl.setAttribute('role', 'status');
      toastEl.style.cssText = 'position:fixed;left:50%;transform:translateX(-50%);bottom:calc(92px + env(safe-area-inset-bottom,0px));z-index:9999;padding:12px 18px;border-radius:24px;background:#000d;color:#fff;font-size:14px;white-space:nowrap;pointer-events:none';
      document.body.appendChild(toastEl);
    }
    toastEl.textContent = msg; toastEl.hidden = false;
    clearTimeout(toastTimer); toastTimer = setTimeout(() => toastEl.hidden = true, 2200);
  }

  // Indietro: una voce di cronologia "cuscinetto", creata dopo un tocco
  let armed = false, exitAsked = 0;
  const arm = () => { if (!armed) { history.pushState({ sophia: 1 }, ''); armed = true; } };
  document.addEventListener('click', arm, true);

  window.addEventListener('popstate', () => {
    armed = false;
    const layer = [...document.querySelectorAll('.tabellone-fs, [id$="Overlay"], [id$="Modal"], [role="dialog"]')].find(open);
    if (layer) {
      const close = layer.querySelector('[id*="lose"], [class*="close"], [id*="ancel"], [aria-label*="Chiudi"]');
      if (close) close.click(); else hint('Completa la scelta per continuare');
      return arm();
    }
    if (tabIndex() > 0 || open($('endScreen'))) { go(0); return arm(); }
    if (inGame()) {
      if (Date.now() - exitAsked < 2200) { go(0); exitAsked = 0; }
      else { exitAsked = Date.now(); hint('Ancora indietro per lasciare la partita (salvata)'); }
      return arm();
    }
    hint('Ancora indietro per uscire');
  });

  // Scorrimento orizzontale tra le schede (mai durante la partita)
  let start = null;
  const blocked = el => {
    if (el.closest('input, textarea, select, canvas, .tp-board, .tabbar')) return true;
    for (; el && el !== document.body; el = el.parentElement)
      if (el.scrollWidth > el.clientWidth + 4 && /auto|scroll/.test(getComputedStyle(el).overflowX)) return true;
    return false;
  };
  document.addEventListener('touchstart', e => {
    const t = e.touches[0];
    // i bordi restano al gesto di sistema di Android
    start = e.touches.length === 1 && t.clientX > 30 && t.clientX < innerWidth - 30 && !inGame() && !blocked(e.target)
      ? { x: t.clientX, y: t.clientY, at: Date.now() } : null;
  }, { passive: true });
  document.addEventListener('touchend', e => {
    if (!start) return;
    const t = e.changedTouches[0], dx = t.clientX - start.x, dy = t.clientY - start.y;
    const quick = Date.now() - start.at < 600;
    start = null;
    if (!quick || Math.abs(dx) < 70 || Math.abs(dx) < Math.abs(dy) * 1.8 || open($('endScreen'))) return;
    const next = tabIndex() + (dx < 0 ? 1 : -1);
    if (TABS[next]) { arm(); go(next); }
  }, { passive: true });

  const css = document.createElement('style');
  css.textContent = 'html,body{overscroll-behavior-y:contain}button{-webkit-tap-highlight-color:transparent;touch-action:manipulation}.tabbar button{min-height:48px}button:active{transform:scale(.97)}';
  document.head.appendChild(css);
})();

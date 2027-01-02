/* Sophia: se l'app non è installata, lo propone da sola.
   Il riquadro compare a ogni apertura; l'installazione vera parte solo da un tocco (regola dei browser). */
(function () {
  let prompt = null, card = null;
  const ua = navigator.userAgent;
  const ios = /iPhone|iPad|iPod/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const phone = ios || /Android/i.test(ua);
  // l'app installata si apre a tutto schermo (manifest) o in finestra propria
  const installed = () => navigator.standalone === true || document.referrer.startsWith('android-app://') ||
    ['standalone', 'fullscreen', 'minimal-ui'].some((m) => matchMedia(`(display-mode: ${m})`).matches);
  const store = (s, k, v) => { try { return v === undefined ? s.getItem(k) : s.setItem(k, v); } catch (_) { return null; } };
  const dismissed = () => store(sessionStorage, 'sophia_install_no') === '1';
  const buttons = () => document.querySelectorAll('#installBtn, #installBtnTop');
  const syncButtons = () => buttons().forEach((b) => b.classList.toggle('hidden', installed() || !(prompt || phone)));

  const hidden = (id) => { const el = document.getElementById(id); return !el || el.classList.contains('hidden') || !el.offsetParent && getComputedStyle(el).display === 'none'; };
  // non si copre una partita, il tutorial, l'avvio o la stanza online
  const busy = () => !!document.getElementById('boot') || window.SophiaGame?.state().inMatch ||
    window.SophiaGame?.mirror.on() || !hidden('onboarding') || !!document.querySelector('.ol-box')?.offsetParent;

  const howTo = () => ios
    ? 'Apri il menu Condividi del browser e scegli "Aggiungi alla schermata Home".'
    : 'Apri il menu del browser (i tre puntini) e scegli "Installa app" o "Aggiungi a schermata Home".';

  function close() { card?.remove(); card = null; }

  async function install() {
    if (!prompt) { show(true); return; }
    const event = prompt;
    prompt = null;
    close();
    event.prompt();
    const choice = await event.userChoice;
    if (choice.outcome !== 'accepted') store(sessionStorage, 'sophia_install_no', '1');
    syncButtons();
  }

  function show(steps) {
    close();
    card = document.createElement('div');
    card.className = 'install-card';
    card.setAttribute('role', 'dialog');
    card.setAttribute('aria-label', 'Installa Sophia');
    card.innerHTML = `<img src="icon-192.png" alt="" width="52" height="52">
      <div><b>Installa Sophia</b><p></p></div>
      <div class="install-actions"><button type="button" data-no></button><button type="button" data-yes>Installa</button></div>`;
    card.querySelector('p').textContent = steps ? howTo() : 'A tutto schermo, con la sua icona, e funziona anche senza rete.';
    card.querySelector('[data-no]').textContent = steps ? 'Ho capito' : 'Non ora';
    if (steps) card.querySelector('[data-yes]').remove();
    card.addEventListener('click', (e) => {
      if (e.target.closest('[data-yes]')) install();
      else if (e.target.closest('[data-no]')) { store(sessionStorage, 'sophia_install_no', '1'); close(); }
    });
    document.body.append(card);
  }

  // dopo qualche secondo: Chrome manda l'evento poco dopo il caricamento; iPhone non lo manda mai
  function propose() {
    if (installed() || dismissed()) return;
    const timer = setInterval(() => {
      if (installed() || dismissed()) { clearInterval(timer); return; }
      if (busy()) return;
      // sul computer senza supporto non c'è nulla da proporre
      if (!prompt && !phone) return;
      // Android: senza evento di Chrome l'app può essere già installata
      if (!prompt && !ios && store(localStorage, 'sophia_installed') === '1') return;
      clearInterval(timer);
      show(!prompt);
    }, 2500);
  }

  addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    prompt = e;
    store(localStorage, 'sophia_installed', '0'); // se arriva, non è (più) installata
    syncButtons();
    if (card) show(false);
  });
  addEventListener('appinstalled', () => {
    prompt = null;
    store(localStorage, 'sophia_installed', '1');
    close();
    syncButtons();
  });
  // se nel frattempo parte una partita (o si entra in una stanza) il riquadro si toglie
  document.addEventListener('click', (e) => { if (card && !card.contains(e.target) && e.target.closest('#launchGameBtn, #quickStartBtn, [data-ol]')) close(); }, true);
  addEventListener('DOMContentLoaded', () => {
    buttons().forEach((b) => b.addEventListener('click', install));
    syncButtons();
    propose();
  });
})();

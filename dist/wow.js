/* Effetti scenici: spicchio, vittoria, combo, ultimi secondi */
window.Wow = (() => {
  const calm = matchMedia('(prefers-reduced-motion: reduce)');
  let layer = null, closer = null, urgent = false;

  function close() {
    clearTimeout(closer);
    layer?.remove();
    layer = null;
  }
  function open(cls, html, ms) {
    close();
    layer = document.createElement('div');
    layer.className = 'wow-layer ' + cls;
    layer.setAttribute('role', 'status');
    layer.innerHTML = html;
    layer.addEventListener('click', close);
    document.body.appendChild(layer);
    closer = setTimeout(close, ms);
    return layer;
  }
  const safe = s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);

  function slice(i) {
    const p = a => [100 + 92 * Math.cos(a), 100 + 92 * Math.sin(a)].map(n => n.toFixed(2)).join(',');
    const a0 = (i * 60 - 90) * Math.PI / 180, a1 = a0 + Math.PI / 3;
    return `M100,100 L${p(a0)} A92,92 0 0,1 ${p(a1)} Z`;
  }

  /* la ruota si compone e il nuovo spicchio si incastra */
  function wedge(cats, earned, key, player) {
    const paths = cats.map((c, i) => {
      const mid = (i * 60 - 60) * Math.PI / 180;
      const cls = c.key === key ? 'new' : earned.has(c.key) ? 'own' : 'missing';
      return `<path class="${cls}" d="${slice(i)}" fill="${c.color}" style="--dx:${(Math.cos(mid) * 150).toFixed(0)}px;--dy:${(Math.sin(mid) * 150).toFixed(0)}px"/>`;
    }).join('');
    const color = cats.find(c => c.key === key)?.color || '#e8b450';
    open('wow-wedge', `
      <div class="wow-box" style="--c:${color}">
        <div class="wow-wheel"><i class="ring"></i><svg viewBox="0 0 200 200">${paths}</svg></div>
        <p class="wow-kicker">${player === 'Tu' ? 'Hai conquistato' : safe(player) + ' conquista'}</p>
        <p class="wow-title">${safe(key)}</p>
        <p class="wow-small">Spicchi ${earned.size} di ${cats.length}</p>
      </div>`, 2400);
  }

  function victory(name, color) {
    open('wow-victory', `
      <div class="wow-rays"></div>
      <div class="wow-box" style="--c:${color}">
        <div class="wow-cup"><img class="laurel" src="img/laurel.svg" alt=""><img class="cup" src="img/trophy.svg" alt="Coppa"></div>
        <p class="wow-title">${name === 'Tu' ? 'Hai vinto' : safe(name)}</p>
        <p class="wow-kicker">${name === 'Tu' ? 'La partita è tua' : 'vince la partita'}</p>
        <p class="wow-small">Tocca per continuare</p>
      </div>`, 6000);
  }

  function combo(n) {
    if (calm.matches) return;
    const el = document.createElement('div');
    el.className = 'wow-combo';
    el.innerHTML = Array.from({ length: 9 }, (_, i) =>
      `<img src="img/fire.svg" alt="" style="left:${i * 12}%;animation-delay:${(i % 3) * .09}s;width:${n >= 5 ? 76 : 54}px">`).join('') +
      `<b>Serie di ${Number(n)}</b>`;
    document.body.appendChild(el);
    setTimeout(() => el.remove(), 1600);
  }

  /* punti che volano dalla risposta verso l'alto */
  function points(from, pts) {
    if (!from) return;
    const r = from.getBoundingClientRect();
    const el = document.createElement('div');
    el.className = 'wow-points';
    el.textContent = '+' + pts;
    el.style.left = r.left + r.width / 2 + 'px';
    el.style.top = r.top + 'px';
    document.body.appendChild(el);
    setTimeout(() => el.remove(), 1000);
  }

  function urgency(left) {
    const on = left != null && left > 0 && left <= 5;
    if (on === urgent) return;
    urgent = on;
    document.body.classList.toggle('wow-urgent', on);
  }

  return { wedge, victory, combo, points, urgency, close, get calm() { return calm.matches; } };
})();

/* Sophia specchio: l'host fotografa le schermate di gioco, l'ospite le ridisegna
   con lo stesso tabellone 3D, le stesse carte, pedine, tema ed effetti. */
(() => {
  const $ = (id) => document.getElementById(id);
  const shown = (el) => !!el && !el.classList.contains('hidden');
  const text = (id) => $(id)?.textContent || '';
  const SCREENS = ['wheel', 'card', 'end'];
  const OVERLAYS = ['betOverlay', 'finaleOverlay', 'hqOverlay'];

  /* ---------- HTML che arriva dall'altro telefono: passa solo ciò che serve a disegnare ---------- */
  const TAGS = new Set('div span b i strong em small br p h2 h3 h4 button img ul li svg g path circle rect'.split(' '));
  const ATTR = /^(class|style|type|disabled|role|alt|width|height|viewbox|fill|stroke|stroke-width|d|cx|cy|r|x|y|data-[\w-]+|aria-[\w-]+)$/i;
  const IDS = new Set(['betConfirmBtn', 'betSkipBtn', 'betOffBtn', 'betList']);
  function clean(html) {
    const doc = new DOMParser().parseFromString(String(html || ''), 'text/html');
    doc.body.querySelectorAll('*').forEach((el) => {
      if (!TAGS.has(el.localName)) return el.remove();
      [...el.attributes].forEach(({ name, value }) => {
        const ok = name === 'src' ? /^img\/[\w./-]+$/.test(value)
          : name === 'id' ? IDS.has(value)
          : name === 'style' ? !/url\s*\(|\\/i.test(value)
          : ATTR.test(name);
        if (!ok) el.removeAttribute(name);
      });
    });
    return doc.body.innerHTML;
  }

  /* ---------- host ---------- */
  const sent = new Set();
  // le foto viaggiano a parte, una volta sola: la vista resta piccola
  const photoKey = (data) => { let h = 0; for (let i = 0; i < data.length; i++) h = (h * 31 + data.charCodeAt(i)) | 0; return data.length + ':' + h; };

  function snapshot(sendAsset) {
    const game = window.SophiaGame;
    if (!game) return null;
    const s = game.state(), m = game.model();
    const screen = shown($('endScreen')) ? 'end' : !s.inMatch ? 'lobby' : shown($('cardScreen')) ? 'card' : shown($('wheelScreen')) ? 'wheel' : null;
    const v = { inMatch: s.inMatch, turn: s.turn, screen: screen || 'lobby' };
    if (v.screen === 'lobby') return v;
    m.players.forEach((p) => {
      if (!p.photo) return;
      const key = photoKey(p.photo);
      if (!sent.has(key) && p.photo.length < 36000 && sendAsset({ assets: { [key]: p.photo } })) sent.add(key);
      p.photo = key;
    });
    v.model = m;
    v.gfx = [...document.body.classList].filter((c) => c === 'light' || c.startsWith('theme-'));
    if (v.screen === 'end') { v.end = { title: text('endTitle'), sub: text('endSub') }; return v; }
    v.panels = OVERLAYS.map($).filter(shown).map((el) => ({ id: el.id, cls: el.className, html: el.innerHTML }));
    if (v.screen === 'wheel') {
      const total = $('diceTotal'), move = $('boardMoveMsg');
      v.board = {
        canRoll: !$('rollDiceBtn').disabled, total: total.hidden ? '' : total.textContent,
        move: move.hidden ? '' : move.innerHTML, wheel: $('wheelSvg').style.transform,
      };
    } else {
      const inner = document.querySelector('.tc-inner-back');
      const look = (id) => ({ t: text(id), bg: $(id).style.background, color: $(id).style.color, off: $(id).style.display === 'none' });
      v.card = {
        question: text('tcQuestion'),
        cat: $('tcCat').textContent,
        ids: Object.fromEntries(['tcCat', 'tcRarity', 'tcDiff', 'tcCode', 'tcQuestion', 'tcPlayer', 'feedbackBar', 'tcExplain',
          'tcBackCat', 'tcBackResult', 'tcBackAnswer', 'tcBackExplain', 'tcBackExplainLabel', 'tcBackPlayer'].map((id) => [id, look(id)])),
        explain: shown($('tcExplain')), flipped: $('tradingCard').classList.contains('is-flipped'), wrongBack: inner.classList.contains('is-wrong-back'),
        next: shown($('nextTurnBtn')),
        options: [...document.querySelectorAll('#tcOptions .tc-opt')].map((b) => ({ key: b.dataset.key, text: b.lastElementChild?.textContent || '', cls: b.className, off: b.disabled })),
        powers: ['pwr5050', 'pwrTime', 'pwrSkip'].map((id) => ({ id, off: $(id).disabled })),
      };
    }
    return v;
  }

  /* ---------- ospite ---------- */
  const assets = {};
  let prev = null, send = null, seat = -1, last = null, themeKeep = null;

  function theme(list) {
    const mine = () => [...document.body.classList].filter((c) => c === 'light' || c.startsWith('theme-'));
    if (!themeKeep) themeKeep = mine();
    if (mine().sort().join() === [...list].sort().join()) return;
    document.body.classList.remove(...mine());
    document.body.classList.add(...list.filter((c) => c === 'light' || /^theme-[\w-]+$/.test(c)));
  }

  function panels(list) {
    OVERLAYS.forEach((id) => {
      const p = list.find((x) => x.id === id);
      let el = $(id);
      if (!p) { if (el && el.dataset.mirror) el.remove(); else el?.classList.add('hidden'); return; }
      if (!el) { el = document.createElement('div'); el.id = id; el.dataset.mirror = '1'; document.body.append(el); }
      el.className = p.cls;
      const html = clean(p.html);
      if (el.dataset.html !== html) { el.dataset.html = html; el.innerHTML = html; }
    });
  }

  function card(v, isNew) {
    const c = v.card, game = window.SophiaGame.mirror;
    if (isNew) { game.card(c.cat); game.read(c.question); }
    for (const [id, x] of Object.entries(c.ids)) {
      const el = $(id);
      if (!el) continue;
      if (el.textContent !== x.t) el.textContent = x.t;
      el.style.background = x.bg; el.style.color = x.color; el.style.display = x.off ? 'none' : '';
    }
    $('tcExplain').classList.toggle('hidden', !c.explain);
    const box = $('tcOptions'), key = c.question + c.options.map((o) => o.text).join('|');
    if (box.dataset.mirror !== key || box.children.length !== c.options.length) {
      box.dataset.mirror = key;
      box.replaceChildren(...c.options.map((o) => {
        const b = document.createElement('button'), k = document.createElement('span'), t = document.createElement('span');
        k.className = 'tc-key'; k.textContent = o.key; t.textContent = o.text;
        b.dataset.key = o.key; b.append(k, t);
        return b;
      }));
    }
    c.options.forEach((o, i) => { const b = box.children[i]; b.className = o.cls; b.disabled = o.off; });
    const el = $('tradingCard');
    if (el.classList.contains('is-flipped') !== c.flipped) {
      el.classList.remove('float-3d', 'reveal-3d');
      el.classList.toggle('is-flipped', c.flipped);
      el.classList.toggle('tap-to-continue', c.flipped);
      if (c.flipped) game.flip();
    }
    document.querySelector('.tc-inner-back').classList.toggle('is-wrong-back', c.wrongBack);
    $('nextTurnBtn').classList.toggle('hidden', !c.next);
    const mine = seat === v.turn;
    c.powers.forEach((p) => { $(p.id).disabled = p.off || !mine; });
    const [left, total] = v.model.time;
    $('timerFill').style.transform = `scaleX(${total ? Math.min(1, left / total) : 0})`;
    window.Wow?.urgency(c.flipped || c.next ? null : left);
  }

  function board(v) {
    const b = v.board, mine = seat === v.turn;
    const total = $('diceTotal'), move = $('boardMoveMsg');
    total.hidden = !b.total; total.textContent = b.total;
    move.hidden = !b.move; move.innerHTML = clean(b.move);
    $('rollDiceBtn').disabled = !(mine && b.canRoll);
    $('spinBtn').disabled = !mine;
    $('wheelSvg').style.transform = b.wheel;
    $('diceTapArea').classList.toggle('is-disabled', !(mine && b.canRoll));
    $('boardHint').textContent = !mine ? `Tocca a ${v.model.players[v.turn]?.name || ''}` : b.canRoll ? 'Tocca i dadi sul tabellone' : 'Attendi…';
  }

  function apply(view, who) {
    const game = window.SophiaGame?.mirror;
    if (!game) return;
    send = who.send; seat = who.seat; last = view;
    const m = { ...view.model, players: view.model.players.map((p) => ({ ...p, photo: assets[p.photo] || null })) };
    const was = prev?.model;
    // un evento è nuovo solo rispetto alla vista precedente: chi entra non rivede il passato
    const fresh = (k) => was && m.live[k] && m.live[k].n !== was.live[k]?.n ? m.live[k] : null;
    theme(view.gfx || []);
    game.apply(m);
    if (view.screen === 'end') {
      panels([]);
      if (prev?.screen !== 'end') game.end(m.end, view.end.title, view.end.sub);
    } else {
      game.screen(view.screen);
      game.redraw();
      if (view.screen === 'wheel' && m.mode === 'board' && (!prev || prev.screen === 'end')) game.intro();
      if (view.screen === 'card') card(view, prev?.screen !== 'card' || prev.card?.question !== view.card.question);
      else board(view);
      panels(view.panels);
      if (was && view.screen === 'wheel' && m.players.some((p, i) => was.players[i] && p.boardPos !== was.players[i].boardPos)) game.step();
    }
    if (seat >= 0 && m.players[seat]) document.querySelectorAll('.turn-banner span').forEach((el) => { if (seat === view.turn) el.textContent = 'Tocca a te'; });
    const roll = fresh('roll'), fx = fresh('fx'), toast = fresh('toast'), say = fresh('say'), orbit = fresh('orbit');
    if (roll) game.roll(roll.v1, roll.v2);
    if (fx) game.fx(fx);
    if (toast) game.toast(toast.text);
    if (say) game.say(say.text);
    if (orbit) game.orbit(orbit.i);
    prev = view;
  }

  function stop() {
    if (!window.SophiaGame?.mirror.on()) return;
    panels([]);
    window.Wow?.urgency(null);
    $('tcOptions').replaceChildren();
    if (themeKeep) theme(themeKeep);
    themeKeep = null; prev = last = null; seat = -1;
    window.SophiaGame.mirror.stop();
  }

  // i tocchi dell'ospite sulle schermate di gioco diventano mosse per l'host
  function intent(t) {
    const hit = (sel) => t.closest(sel);
    let el;
    if ((el = hit('.tc-opt'))) return { kind: 'answer', i: [...el.parentElement.children].indexOf(el) };
    if ((el = hit('#pwr5050, #pwrTime, #pwrSkip'))) return { kind: 'power', id: el.id };
    if (hit('#nextTurnBtn') || (hit('#tradingCard.is-flipped, #feedbackBar') && last?.card && (last.card.flipped || last.card.next))) return { kind: 'continue' };
    if ((el = hit('.pick-btn'))) return { kind: 'pick', cat: el.dataset.cat };
    if ((el = hit('.bet-btn'))) return Number(el.dataset.idx) === seat ? { kind: 'bet', choice: el.dataset.choice } : null;
    if (hit('#betConfirmBtn')) return { kind: 'betGo' };
    if ((el = hit('#finaleOverlay button, #hqOverlay button'))) {
      return { kind: 'panel', i: [...el.closest('#finaleOverlay, #hqOverlay').querySelectorAll('button')].indexOf(el) };
    }
    if (hit('#diceTapArea')) return { kind: 'roll' };
    if (hit('#spinBtn')) return { kind: 'spin' };
    return null;
  }

  addEventListener('click', (e) => {
    if (!window.SophiaGame?.mirror.on()) return;
    const t = e.target;
    if (t.closest('.ol, .vc, .ol-chat, .ol-chip, .bars-btn')) return;
    if (t.closest('#quitBtn')) { e.stopPropagation(); document.querySelector('.vc-room, .ol-chip')?.click(); return; }
    if (!t.closest('#wheelScreen, #cardScreen, #endScreen, #betOverlay, #finaleOverlay, #hqOverlay')) return;
    e.stopPropagation(); e.preventDefault();
    const a = intent(t);
    if (a) send?.(a);
  }, true);

  window.SophiaMirror = {
    snapshot, apply, stop,
    keep: (list) => Object.assign(assets, list),
    resend: () => sent.clear(),
    act: (a) => send?.(a),
  };
})();

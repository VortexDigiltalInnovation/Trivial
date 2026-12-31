/* Sophia online: stanze con codice, ognuno dal proprio telefono.
   L'host gioca la partita normale; questo file ne manda la vista agli ospiti
   e trasforma le loro mosse in tocchi sugli stessi pulsanti dell'host. */
(() => {
  const SERVER = window.SOPHIA_ONLINE_URL || 'wss://sophia-online.vortexdigitalinnovation.workers.dev';
  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const load = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch (_) { return d; } };
  const save = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (_) {} };
  const randomFrom = (abc, n) => [...crypto.getRandomValues(new Uint8Array(n))].map((b) => abc[b % abc.length]).join('');
  const pid = load('sophia_online_pid') || randomFrom('abcdefghijklmnopqrstuvwxyz0123456789', 32);
  save('sophia_online_pid', pid);

  let ws = null, role = null, code = '', name = load('sophia_online_name', ''), retry = null, ping = null, loop = null;
  let roster = [], hostOnline = false, connected = false, view = null, lastSent = '';
  let seats = []; // indice giocatore -> pid (l'host è il posto 0, senza pid)
  let lobbyOpen = false, wake = null;
  let hostInfo = null; // null = server vecchio: niente voce né personaggi
  let voice = null, wasMine = false;
  const COLORS = ['#06b6d4', '#ec4899', '#f59e0b', '#10b981', '#8b5cf6', '#f97316', '#ef4444', '#a16207'];
  const COLOR_NAMES = ['azzurro', 'rosa', 'giallo', 'verde', 'viola', 'arancione', 'rosso', 'marrone'];
  const TOKENS = ['Cilindro', 'Auto', 'Nave', 'Cane', 'Ditale', 'Razzo', 'Mago', 'Esploratrice', 'Robot', 'Volpe', 'Cavaliere'];
  let photos = {}; // numero di posto -> foto
  const isPhoto = (s) => typeof s === 'string' && /^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(s);
  const thumbOf = (l) => { try { return window.Board3D?.thumb(l.k, COLORS[l.c]) || ''; } catch (_) { return ''; } };
  // la foto se c'è, altrimenti la pedina 3D
  const picture = (p) => (p && (isPhoto(photos[p.id]) ? photos[p.id] : p.look && thumbOf(p.look))) || '';

  const root = document.createElement('div');
  root.id = 'online';
  root.className = 'ol hidden';
  const chip = document.createElement('button');
  chip.type = 'button';
  chip.className = 'ol-chip hidden';
  chip.addEventListener('click', () => { lobbyOpen = true; render(); });

  /* ---------- connessione ---------- */
  function connect() {
    clearTimeout(retry);
    const url = `${SERVER}/ws?room=${code}&role=${role}&pid=${pid}&name=${encodeURIComponent(name)}`;
    const sock = new WebSocket(url);
    ws = sock;
    sock.onopen = () => {
      if (sock !== ws) return;
      connected = true; lastSent = '';
      voice?.announce();
      send({ t: 'photo', data: load('sophia_online_photo', '') });
      clearInterval(ping);
      ping = setInterval(() => { if (sock.readyState === 1) sock.send('ping'); }, 25000);
      render();
    };
    sock.onmessage = (e) => {
      if (sock !== ws || e.data === 'pong') return;
      let m;
      try { m = JSON.parse(e.data); } catch (_) { return; }
      if (m.t === 'error') { const msg = m.error; leave(false); lobbyOpen = true; render(msg); return; }
      if (m.t === 'roster') { roster = m.players; hostOnline = m.hostOnline; hostInfo = m.host || null; lastSent = ''; voice?.sync(everyone()); render(); }
      if (m.t === 'photos') { photos = m.photos || {}; voice?.paint(); render(); }
      if (m.t === 'ice') voice?.setServers(m.iceServers);
      if (m.t === 'rtc') voice?.signal(m.from, m.data);
      if (m.t === 'view' && role === 'guest') { view = m.view; render(); }
      if (m.t === 'act' && role === 'host') act(m.pid, m.act || {});
    };
    sock.onclose = (e) => {
      if (sock !== ws) return;
      connected = false;
      if (e.code === 4001) { leave(false); return; }
      if (role) { render(); retry = setTimeout(connect, 1500); }
    };
  }
  const send = (m) => { if (ws && ws.readyState === 1) ws.send(JSON.stringify(m)); };

  async function keepAwake() {
    try { wake = await navigator.wakeLock?.request('screen'); } catch (_) {}
  }
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState !== 'visible' || !role) return;
    keepAwake();
    if (!ws || ws.readyState > 1) connect();
  });

  // tutti i presenti, host compreso, con il proprio segnato
  function everyone() {
    if (!hostInfo) return [];
    return [{ ...hostInfo, me: role === 'host' }, ...roster.map((r) => ({ ...r, me: role === 'guest' && r.me }))];
  }

  function start(newRole, newCode) {
    role = newRole; code = newCode; view = null; roster = []; lobbyOpen = true; hostInfo = null; photos = {};
    voice = window.SophiaVoice?.create({
      send, people: everyone, picture,
      room: () => (role === 'host' && !lobbyOpen ? code : ''),
      openRoom: () => { lobbyOpen = true; render(); },
    }) || null;
    if (role === 'host') {
      const prev = load('sophia_online_host');
      seats = prev && prev.code === code ? prev.seats || [] : [];
      save('sophia_online_host', { code, seats });
      loop = setInterval(publish, 250);
    }
    save('sophia_online_session', { role, code, at: Date.now() });
    keepAwake(); connect(); render();
  }

  function leave(closeRoom = true) {
    if (closeRoom && role === 'host') send({ t: 'close' });
    if (closeRoom && role === 'guest') send({ t: 'leave' });
    voice?.destroy(); voice = null; hostInfo = null; wasMine = false;
    if (role === 'host') window.SophiaGame?.setLooks(null);
    role = null; connected = false; view = null; roster = []; seats = []; lobbyOpen = false;
    clearTimeout(retry); clearInterval(ping); clearInterval(loop);
    ws?.close(); ws = null;
    wake?.release?.(); wake = null;
    save('sophia_online_session', null);
    document.body.classList.remove('ol-remote-turn');
    render();
  }

  /* ---------- host: vista da mandare ---------- */
  const shown = (el) => !!el && !el.classList.contains('hidden');
  const txt = (id) => $(id)?.textContent.trim() || '';

  function snapshot() {
    const s = window.SophiaGame?.state();
    if (!s) return null;
    const v = { inMatch: s.inMatch, turn: s.turn, players: s.players, ring: s.ring, screen: 'lobby' };
    if (shown($('endScreen'))) {
      v.screen = 'end';
      v.title = txt('endTitle');
      return v;
    }
    if (!s.inMatch) return v;
    v.seats = seats.map((p) => roster.find((r) => r.pid === p)?.id || 0);
    const finale = $('finaleOverlay'), hq = $('hqOverlay'), bet = $('betOverlay');
    const panel = finale || hq || (shown(bet) ? bet : null);
    if (shown($('cardScreen'))) {
      v.screen = 'card';
      const card = $('tradingCard');
      v.card = {
        cat: txt('tcCat'), question: txt('tcQuestion'), feedback: txt('feedbackBar').replace(/\\n/g, '\n'),
        time: Math.ceil(window.SophiaGame.timeLeft()),
        options: [...document.querySelectorAll('#tcOptions .tc-opt')].map((b) => ({
          text: b.lastElementChild?.textContent || b.textContent,
          ok: b.classList.contains('correct'), ko: b.classList.contains('wrong'),
          off: b.disabled, hidden: b.classList.contains('hidden-opt'),
        })),
        back: card.classList.contains('is-flipped') ? { answer: txt('tcBackAnswer'), explain: txt('tcBackExplain') } : null,
        powers: [['pwr5050', '50 e 50'], ['pwrTime', '10 secondi in più'], ['pwrSkip', 'Salta la carta']]
          .filter(([id]) => $(id) && !$(id).disabled).map(([id, label]) => ({ id, label })),
      };
    } else if (shown($('wheelScreen'))) {
      v.screen = 'board';
      v.canRoll = !!$('rollDiceBtn') && !$('rollDiceBtn').disabled;
      v.move = txt('boardMoveMsg');
      v.dice = $('diceTotal')?.hidden ? '' : txt('diceTotal');
    }
    if (panel) {
      const p = {
        title: panel.querySelector('h3')?.textContent || '',
        sub: panel.querySelector('.bet-sub')?.innerText || '',
      };
      if (panel.querySelector('.pick-btn')) p.picks = [...panel.querySelectorAll('.pick-btn')].map((b) => ({ cat: b.dataset.cat, color: b.style.background }));
      else if (panel.querySelector('.bet-btn')) {
        p.bets = {};
        panel.querySelectorAll('.bet-btn').forEach((b) => {
          p.bets[b.dataset.idx] = p.bets[b.dataset.idx] || '';
          if (b.classList.contains('selected')) p.bets[b.dataset.idx] = b.dataset.choice;
        });
      } else p.buttons = [...panel.querySelectorAll('button')].map((b) => b.textContent.trim());
      v.panel = p;
    }
    return v;
  }

  function publish() {
    if (role !== 'host') return;
    const v = snapshot();
    if (!v) return;
    // se tocca a un ospite collegato, l'host non può giocare al suo posto
    const remote = v.inMatch && roster.some((r) => r.online && r.pid === seats[v.turn]);
    document.body.classList.toggle('ol-remote-turn', remote);
    const json = JSON.stringify(v);
    if (json !== lastSent && connected) { lastSent = json; send({ t: 'view', view: v }); }
  }

  /* ---------- host: mosse degli ospiti ---------- */
  function act(from, a) {
    const s = window.SophiaGame?.state();
    const me = seats.indexOf(from);
    if (!s || !s.inMatch || me < 0) return;
    const bet = $('betOverlay');
    if (a.kind === 'bet') {
      if (shown(bet) && me !== s.turn) bet.querySelector(`.bet-btn[data-idx="${me}"][data-choice="${a.choice === 'wrong' ? 'wrong' : 'correct'}"]`)?.click();
    } else if (me === s.turn) {
      if (a.kind === 'roll' && !$('rollDiceBtn').disabled && shown($('wheelScreen'))) window.rollDice();
      if (a.kind === 'pick' && shown(bet)) [...bet.querySelectorAll('.pick-btn')].find((b) => b.dataset.cat === a.cat)?.click();
      if (a.kind === 'betGo' && shown(bet)) $('betConfirmBtn')?.click();
      if (a.kind === 'panel') ($('finaleOverlay') || $('hqOverlay'))?.querySelectorAll('button')[a.i | 0]?.click();
      if (shown($('cardScreen')) && a.question === txt('tcQuestion')) {
        if (a.kind === 'answer') {
          const b = document.querySelectorAll('#tcOptions .tc-opt')[a.i | 0];
          if (b && !b.disabled && !b.classList.contains('hidden-opt')) b.click();
        }
        if (a.kind === 'power' && ['pwr5050', 'pwrTime', 'pwrSkip'].includes(a.id)) $(a.id)?.click();
        if (a.kind === 'continue') $('tradingCard').click();
      }
    }
    publish();
  }

  /* L'host porta gli ospiti dentro la preparazione normale della partita */
  function prepare() {
    const guests = roster.filter((r) => r.online).slice(0, 5);
    if (!guests.length) return;
    seats = [null, ...guests.map((g) => g.pid)];
    save('sophia_online_host', { code, seats });
    lobbyOpen = false;
    if (hostInfo) {
      const toLook = (p) => p.look && { color: COLORS[p.look.c], token: p.look.k, photo: isPhoto(photos[p.id]) ? photos[p.id] : null };
      const mine = toLook(hostInfo);
      // senza una foto scelta qui, l'host tiene quella che aveva già
      if (mine && !mine.photo) delete mine.photo;
      window.SophiaGame.setLooks([mine, ...guests.map(toLook)]);
    }
    $('tabPlay').click();
    document.querySelector(`.count-btn[data-count="${seats.length}"]`).click();
    $('toStep2Btn').click();
    [name || 'Giocatore 1', ...guests.map((g) => g.name)].forEach((n, i) => { const el = $('pname_' + i); if (el) el.value = n; });
    render();
  }

  /* ---------- interfaccia ---------- */
  const button = (action, label, extra = '', cls = '') => `<button type="button" class="cta ${cls}" data-ol="${action}" ${extra}>${label}</button>`;

  const face = (p) => { const src = picture(p); return src ? `<img class="ol-face" style="--c:${COLORS[p.look?.c] || '#888'}" src="${src}" alt="">` : ''; };

  function pickerHtml() {
    const all = everyone(), me = all.find((p) => p.me);
    if (!me?.look) return '';
    const taken = (key, v) => all.some((p) => !p.me && p.look?.[key] === v);
    const item = (key, v, label, inner, cls, style = '') => `<button type="button" class="${cls} ${me.look[key] === v ? 'on' : ''}" data-ol="look" data-key="${key}" data-v="${v}" aria-label="${label}" aria-pressed="${me.look[key] === v}" ${taken(key, v) ? 'disabled' : ''} style="${style}">${inner}</button>`;
    const thumb = (i) => { const src = thumbOf({ k: i, c: me.look.c }); return (src ? `<img src="${src}" alt="">` : '') + `<small>${TOKENS[i]}</small>`; };
    const small = (action, label) => `<button type="button" class="cta" data-ol="${action}">${label}</button>`;
    const mine = isPhoto(photos[me.id]);
    return `<div class="ol-picker"><h3>Il tuo personaggio</h3>
      ${face(me).replace('ol-face', 'ol-face ol-me')}
      <div class="ol-row">${small('camera', 'Fotocamera')}${small('gallery', 'Galleria')}${mine ? small('nophoto', 'Togli foto') : ''}</div>
      <div class="ol-grid ol-tokens">${TOKENS.map((n, i) => item('k', i, 'Pedina ' + n, thumb(i), 'ol-token')).join('')}</div>
      <div class="ol-grid">${COLORS.map((c, i) => item('c', i, 'Colore ' + COLOR_NAMES[i], '', 'ol-color', 'background:' + c)).join('')}</div></div>`;
  }

  function lobbyHtml(error) {
    if (!role) {
      return `<h2>Gioca online</h2>
        <p class="ol-sub">Ognuno dal proprio telefono, fino a 6 giocatori.</p>
        ${error ? `<p class="ol-error">${esc(error)}</p>` : ''}
        <input id="olName" class="p-input" maxlength="18" placeholder="Il tuo nome" value="${esc(name)}">
        ${button('create', 'Crea una stanza', '', 'primary')}
        <p class="ol-or">oppure entra con un codice</p>
        <input id="olCode" class="p-input ol-code-in" maxlength="5" placeholder="CODICE" autocapitalize="characters" autocomplete="off" value="${esc(invite)}">
        ${button('join', 'Entra')}
        ${button('close', 'Indietro')}`;
    }
    const list = roster.map((r) => `<li>${face(r)}<b>${esc(r.name)}${r.me ? ' (tu)' : ''}</b><span>${r.online ? 'collegato' : 'assente'}</span></li>`).join('');
    const status = !connected ? '<p class="ol-error">Connessione al server in corso. Se non parte, controlla la rete.</p>' : '';
    if (role === 'host') {
      return `<h2>Stanza <b class="ol-code">${code}</b></h2>${status}
        <p class="ol-sub">Condividi il codice. Tieni questa app aperta: la partita gira sul tuo telefono.</p>
        ${button('share', 'Invia il link')}
        <ul class="ol-list">${list || '<li>Nessuno è ancora entrato</li>'}</ul>
        ${window.SophiaGame?.state().inMatch ? '' : pickerHtml()}
        ${window.SophiaGame?.state().inMatch ? '' : button('prepare', 'Prepara la partita', roster.some((r) => r.online) ? '' : 'disabled', 'primary')}
        ${button('close', 'Torna al gioco')}
        ${button('leave', 'Chiudi la stanza')}`;
    }
    return `<h2>Stanza <b class="ol-code">${code}</b></h2>${status}
      ${error ? `<p class="ol-error">${esc(error)}</p>` : ''}
      <p class="ol-sub">Sei dentro. Aspetta che chi ha creato la stanza avvii la partita.</p>
      <ul class="ol-list">${hostInfo ? `<li>${face(hostInfo)}<b>${esc(hostInfo.name)}</b><span>ospita</span></li>` : ''}${list}</ul>
      ${pickerHtml()}${button('leave', 'Esci dalla stanza')}`;
  }

  function guestHtml() {
    const v = view;
    const my = v.seats ? mySeat(v) : -1;
    const mine = my >= 0 && my === v.turn;
    const turnName = v.players[v.turn]?.name || '';
    const scores = v.players.map((p, i) => `<li class="${i === v.turn ? 'now' : ''}" style="--c:${esc(p.color)}">
      ${face(everyone().find((q) => q.id === v.seats?.[i] && (i === 0) === (q.id === 0)))}<b>${esc(p.name)}${i === my ? ' (tu)' : ''}</b><span class="ol-gems">${p.earned.map((c) => `<i style="background:${esc(c)}"></i>`).join('')}</span>
      <span>${p.score} pt</span></li>`).join('');
    let body = '';
    if (v.screen === 'end') body = `<h2>${esc(v.title)}</h2>`;
    else {
      body = `<p class="ol-turn">${mine ? 'Tocca a te' : 'Tocca a ' + esc(turnName)}</p>`;
      if (!hostOnline) body += '<p class="ol-error">Chi ospita la partita si è scollegato: aspettiamo che torni.</p>';
      if (v.screen === 'card') {
        const c = v.card;
        body += `<p class="ol-cat">${esc(c.cat)}${c.back ? '' : ` · ${c.time} s`}</p><h3>${esc(c.question)}</h3>
          <div class="ol-opts">${c.options.map((o, i) => o.hidden ? '' : button('answer', esc(o.text), `data-i="${i}" ${!mine || o.off ? 'disabled' : ''}`, o.ok ? 'ok' : o.ko ? 'ko' : '')).join('')}</div>`;
        if (c.feedback) body += `<p class="ol-feedback">${esc(c.feedback)}</p>`;
        if (c.back) body += `<p class="ol-sub">${esc(c.back.explain)}</p>${mine ? button('continue', 'Continua', '', 'primary') : ''}`;
        else if (mine) body += `<div class="ol-row">${c.powers.map((p) => button('power', p.label, `data-id="${p.id}"`)).join('')}</div>`;
      } else if (v.screen === 'board') {
        if (v.dice) body += `<p class="ol-dice">${esc(v.dice)}</p>`;
        if (v.move) body += `<p class="ol-sub">${esc(v.move)}</p>`;
        if (mine && v.canRoll && !v.panel) body += button('roll', 'Lancia i dadi', '', 'primary ol-big');
      }
      const p = v.panel;
      if (p) {
        body += `<div class="ol-panel"><h3>${esc(p.title)}</h3><p>${esc(p.sub)}</p>`;
        if (p.picks && mine) body += `<div class="ol-opts">${p.picks.map((k) => button('pick', esc(k.cat), `data-cat="${esc(k.cat)}" style="background:${esc(k.color)}"`)).join('')}</div>`;
        if (p.bets) {
          if (!mine && my in p.bets) body += `<div class="ol-row">${button('bet', 'Indovina', 'data-choice="correct"', p.bets[my] === 'correct' ? 'primary' : '')}${button('bet', 'Sbaglia', 'data-choice="wrong"', p.bets[my] === 'wrong' ? 'primary' : '')}</div>`;
          if (mine) body += `<p class="ol-sub">Scommesse fatte: ${Object.values(p.bets).filter(Boolean).length} su ${Object.keys(p.bets).length}</p>${button('betGo', 'Mostra la domanda', '', 'primary')}`;
        }
        if (p.buttons && mine) body += p.buttons.map((label, i) => button('panel', esc(label), `data-i="${i}"`)).join('');
        body += '</div>';
      }
    }
    return `<div class="ol-head"><span>Stanza ${code}</span>${button('leave', 'Esci')}</div>${body}
      ${v.screen === 'card' ? '' : ringHtml(v)}<ul class="ol-scores">${scores}</ul>`;
  }

  // il posto dell'ospite: l'host manda i numeri degli ospiti nell'ordine dei giocatori
  function mySeat(v) {
    const mine = roster.find((r) => r.me);
    return mine ? v.seats.indexOf(mine.id) : -1;
  }

  function ringHtml(v) {
    if (!v.ring?.length) return '';
    const at = (i, r) => { const a = (i / v.ring.length) * 2 * Math.PI - Math.PI / 2; return `cx="${(100 + r * Math.cos(a)).toFixed(1)}" cy="${(100 + r * Math.sin(a)).toFixed(1)}"`; };
    return `<svg class="ol-ring" viewBox="0 0 200 200" role="img" aria-label="Posizioni sul tabellone">
      ${v.ring.map((c, i) => `<circle ${at(i, 88)} r="5.6" fill="${esc(c)}"/>`).join('')}
      ${v.players.map((p, i) => `<circle ${at(p.pos, 72 - (i % 3) * 11)} r="6" fill="${esc(p.color)}" stroke="#fff" stroke-width="${i === v.turn ? 2.5 : 1}"/>`).join('')}</svg>`;
  }

  let lastHtml = '';
  function render(error) {
    const playing = role === 'guest' && view && view.screen !== 'lobby';
    const open = playing || (role === 'guest') || lobbyOpen;
    root.classList.toggle('hidden', !open);
    voice?.paint(connected && !!hostInfo);
    const mineNow = playing && view.inMatch && mySeat(view) === view.turn;
    if (mineNow && !wasMine) navigator.vibrate?.(180);
    wasMine = !!mineNow;
    chip.classList.toggle('hidden', !(role === 'host' && !open && !hostInfo)); // altrimenti sta nella barra voce
    chip.textContent = `Stanza ${code} · ${roster.filter((r) => r.online).length} ospiti`.replace('· 1 ospiti', '· 1 ospite');
    if (!open) { lastHtml = ''; return; }
    const html = playing ? guestHtml() : lobbyHtml(error);
    if (html === lastHtml) return;
    const typed = { n: $('olName')?.value, c: $('olCode')?.value };
    lastHtml = html;
    root.innerHTML = `<div class="ol-box">${html}</div>`;
    if (typed.n !== undefined && $('olName')) { $('olName').value = typed.n; $('olCode').value = typed.c; }
  }

  root.addEventListener('click', (e) => {
    const b = e.target.closest('[data-ol]');
    if (!b || b.disabled) return;
    const a = b.dataset.ol;
    if (a === 'create' || a === 'join') {
      name = $('olName').value.replace(/[<>&"'`*+]/g, '').trim().slice(0, 18);
      const c = $('olCode').value.trim().toUpperCase();
      if (!name) return render('Scrivi prima il tuo nome');
      if (a === 'join' && !/^[A-Z2-9]{5}$/.test(c)) return render('Il codice ha 5 caratteri');
      save('sophia_online_name', name);
      start(a === 'create' ? 'host' : 'guest', a === 'create' ? randomFrom('ABCDEFGHJKMNPQRSTUVWXYZ23456789', 5) : c);
    } else if (a === 'close') { lobbyOpen = false; render(); }
    else if (a === 'leave') leave();
    else if (a === 'prepare') prepare();
    else if (a === 'share') {
      const url = `${location.origin}${location.pathname}?stanza=${code}`;
      if (navigator.share) navigator.share({ title: 'Sophia Quiz', text: `Entra nella stanza ${code}`, url }).catch(() => {});
      else navigator.clipboard?.writeText(url).then(() => { b.textContent = 'Link copiato'; });
    } else if (a === 'camera') pickers.camera.click();
    else if (a === 'gallery') pickers.gallery.click();
    else if (a === 'nophoto') setPhoto('');
    else if (a === 'look') {
      send({ t: 'look', look: { [b.dataset.key]: Number(b.dataset.v) } });
    } else {
      send({ t: 'act', act: { kind: a, i: Number(b.dataset.i), id: b.dataset.id, cat: b.dataset.cat, choice: b.dataset.choice, question: view?.card?.question } });
    }
  });

  function setPhoto(data) {
    save('sophia_online_photo', data);
    send({ t: 'photo', data });
  }
  const pickers = Object.fromEntries(['camera', 'gallery'].map((kind) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = 'image/*';
    input.hidden = true;
    input.id = 'olPhoto_' + kind;
    if (kind === 'camera') input.setAttribute('capture', 'user');
    input.addEventListener('change', async () => {
      const file = input.files?.[0];
      input.value = '';
      if (!file) return;
      try { setPhoto(await window.SophiaGame.resizePhoto(file)); } catch (_) { render('Impossibile caricare la foto'); }
    });
    return [kind, input];
  }));

  const invite = (new URLSearchParams(location.search).get('stanza') || '').toUpperCase().slice(0, 5);

  function init() {
    document.body.append(root, chip, ...Object.values(pickers));
    const entry = document.createElement('button');
    entry.type = 'button';
    entry.id = 'onlineBtn';
    entry.className = 'cta ol-entry';
    entry.innerHTML = 'Gioca online<small>Ognuno dal proprio telefono</small>';
    entry.addEventListener('click', () => { lobbyOpen = true; render(); });
    $('toStep2Btn')?.after(entry);
    const prev = load('sophia_online_session');
    if (prev && Date.now() - prev.at < 6 * 3600e3 && (!invite || invite === prev.code)) start(prev.role, prev.code);
    else if (invite) { lobbyOpen = true; render(); }
  }
  if (document.readyState === 'loading') addEventListener('DOMContentLoaded', init);
  else init();
})();

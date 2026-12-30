const CATS = [
      { key: 'Geografia', short: 'GEO', color: '#1f9fd0', svg: '<svg viewBox="0 0 64 64" fill="none" stroke="#fff" stroke-width="3"><circle cx="32" cy="32" r="24"/><ellipse cx="32" cy="32" rx="11" ry="24"/><line x1="8" y1="32" x2="56" y2="32"/></svg>' },
      { key: 'Storia', short: 'STO', color: '#e8a915', svg: '<svg viewBox="0 0 64 64" fill="none" stroke="#fff" stroke-width="3"><path d="M12 52h40M16 52V28m16 24V28m16 24V28M10 28l22-16 22 16z"/></svg>' },
      { key: 'Scienza', short: 'SCI', color: '#22a86a', svg: '<svg viewBox="0 0 64 64" fill="none" stroke="#fff" stroke-width="3"><circle cx="32" cy="32" r="5" fill="#fff"/><ellipse cx="32" cy="32" rx="24" ry="9"/><ellipse cx="32" cy="32" rx="24" ry="9" transform="rotate(60 32 32)"/></svg>' },
      { key: 'Arte', short: 'ART', color: '#9447e0', svg: '<svg viewBox="0 0 64 64" fill="none" stroke="#fff" stroke-width="3"><path d="M32 10c-13 0-22 9-22 20 0 9 7 15 15 15h4c2 0 4 2 4 4 0 4 3 5 7 5 9 0 14-10 14-21C54 19 45 10 32 10z"/></svg>' },
      { key: 'Sport', short: 'SPO', color: '#ee7a1c', svg: '<svg viewBox="0 0 64 64" fill="none" stroke="#fff" stroke-width="3"><path d="M18 14h28v10c0 9-6 15-14 15s-14-6-14-15V14zM32 39v11m-10 0h20"/></svg>' },
      { key: 'Intrattenimento', short: 'INT', color: '#e83a74', svg: '<svg viewBox="0 0 64 64" fill="none" stroke="#fff" stroke-width="3"><rect x="10" y="18" width="44" height="30" rx="6"/><polygon points="28,25 42,33 28,41" fill="#fff"/></svg>' }
    ];
    const CAT_MAP = Object.fromEntries(CATS.map(c => [c.key, c]));

    // ——— Trivial Pursuit board (Bet You Know It) ———
    // Outer ring 42 caselle (classic PDF), 6 Sedi di Categoria (HQ) equidistanti, Tira Ancora
    const BOARD_SIZE = 42; // caselle sul percorso esterno
    const DICE_FACES = ['⚀','⚁','⚂','⚃','⚄','⚅'];
    let boardPositions = []; // {catKey, isHq, kind, angle, x, y}
    let rollingDice = false;
    // Bet You Know It: gettoni scommessa e stato
    let betTokens = {};   // playerIdx -> number
    let currentBets = {}; // playerIdx -> 'correct' | 'wrong' | null

    function buildBoardPositions() {
      const order = CATS.map(c => c.key);
      boardPositions = [];
      for (let i = 0; i < BOARD_SIZE; i++) {
        const catKey = order[i % order.length];
        const angle = (i / BOARD_SIZE) * Math.PI * 2 - Math.PI / 2;
        const r = 118;
        // Classic: HQ (Sede di Categoria) every 7 (42/6). Tira Ancora between them.
        let kind = 'normal';
        if (i % 7 === 0) kind = 'hq';                       // Sede → spicchio
        else if (i % 14 === 3) kind = 'rollagain'; // Tira Ancora
        else if (i % 11 === 4) kind = 'trap';
        else if (i % 13 === 6) kind = 'boost';
        else if ([8, 18, 25, 30, 39].includes(i)) kind = 'wild';   // Jolly: categoria a scelta
        else if ([5, 12, 23, 33, 40].includes(i)) kind = 'split'; // Divisa: una di due categorie
        boardPositions.push({
          idx: i, catKey, kind,
          isHq: kind === 'hq',
          angle,
          x: 160 + Math.cos(angle) * r,
          y: 160 + Math.sin(angle) * r
        });
      }
    }


    function renderBoardSvg() {
      buildBoardPositions();
      const svg = document.getElementById('tpBoardSvg');
      if (!svg) return;
      let paths = '';
      paths += `<defs>
        <radialGradient id="tpPlate" cx="40%" cy="35%" r="70%">
          <stop offset="0%" stop-color="#1e293b"/>
          <stop offset="55%" stop-color="#0f172a"/>
          <stop offset="100%" stop-color="#020617"/>
        </radialGradient>
        <radialGradient id="tpInner" cx="50%" cy="45%" r="55%">
          <stop offset="0%" stop-color="#1e293b"/>
          <stop offset="100%" stop-color="#020617"/>
        </radialGradient>
        <filter id="tpGlow" x="-20%" y="-20%" width="140%" height="140%">
          <feGaussianBlur stdDeviation="1.2" result="b"/>
          <feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge>
        </filter>
        <linearGradient id="tpRim" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="#fde68a" stop-opacity="0.55"/>
          <stop offset="100%" stop-color="#92400e" stop-opacity="0.35"/>
        </linearGradient>
      </defs>`;
      paths += `<circle cx="160" cy="160" r="152" fill="url(#tpRim)" opacity="0.9"/>`;
      paths += `<circle cx="160" cy="160" r="148" fill="url(#tpPlate)" stroke="rgba(255,255,255,0.12)" stroke-width="2"/>`;
      paths += `<circle cx="160" cy="160" r="88" fill="url(#tpInner)" stroke="rgba(255,255,255,0.06)" stroke-width="1"/>`;
      boardPositions.forEach((p, i) => {
        const cat = CAT_MAP[p.catKey] || CATS[0];
        const a0 = p.angle - (Math.PI * 2 / BOARD_SIZE) / 2;
        const a1 = p.angle + (Math.PI * 2 / BOARD_SIZE) / 2;
        const r0 = 92, r1 = 145;
        const x0 = 160 + Math.cos(a0) * r0, y0 = 160 + Math.sin(a0) * r0;
        const x1 = 160 + Math.cos(a0) * r1, y1 = 160 + Math.sin(a0) * r1;
        const x2 = 160 + Math.cos(a1) * r1, y2 = 160 + Math.sin(a1) * r1;
        const x3 = 160 + Math.cos(a1) * r0, y3 = 160 + Math.sin(a1) * r0;
        const d = `M${x0},${y0} L${x1},${y1} A${r1},${r1} 0 0 1 ${x2},${y2} L${x3},${y3} A${r0},${r0} 0 0 0 ${x0},${y0} Z`;
        const op = p.kind === 'hq' ? 0.95 : p.kind === 'rollagain' ? 0.65 : p.kind === 'trap' ? 0.55 : p.kind === 'boost' ? 0.88 : p.kind === 'wild' ? 0.7 : 0.78;
        const stroke = p.kind === 'trap' ? '#ef4444' : p.kind === 'boost' ? '#22c55e' : p.kind === 'wild' ? '#e879f9' : p.kind === 'split' ? '#ffffff' : p.kind === 'rollagain' ? '#22d3ee' : 'rgba(0,0,0,0.4)';
        paths += `<path class="tp-space ${p.isHq ? 'hq' : ''} kind-${p.kind}" data-idx="${i}" d="${d}" fill="${cat.color}" fill-opacity="${op}" stroke="${stroke}" stroke-width="${p.kind==='normal'?1.2:2}" filter="url(#tpGlow)"/>`;
        // specular edge
        const mx = 160 + Math.cos(p.angle) * ((r0 + r1) / 2);
        const my = 160 + Math.sin(p.angle) * ((r0 + r1) / 2);
        if (p.isHq) {
          paths += `<circle cx="${mx}" cy="${my}" r="7" fill="#fde68a" fill-opacity="0.9" stroke="#0f172a" stroke-width="1"/>`;
          paths += `<text x="${mx}" y="${my + 2.5}" text-anchor="middle" font-size="5" font-weight="900" fill="#0f172a">SEDE</text>`;
        } else if (p.kind === 'split' || p.kind === 'wild') {
          paths += `<text x="${mx}" y="${my + 2}" text-anchor="middle" font-size="5.5" font-weight="900" fill="#fff">${p.kind === 'split' ? '1|2' : '★'}</text>`;
        } else if (p.kind === 'rollagain') {
          paths += `<text x="${mx}" y="${my + 2}" text-anchor="middle" font-size="4.5" font-weight="800" fill="#22d3ee">↻</text>`;
        }
      });
      boardPositions.forEach(p => {
        const ix = 160 + Math.cos(p.angle) * 88;
        const iy = 160 + Math.sin(p.angle) * 88;
        const ox = 160 + Math.cos(p.angle) * 145;
        const oy = 160 + Math.sin(p.angle) * 145;
        paths += `<line x1="${ix}" y1="${iy}" x2="${ox}" y2="${oy}" stroke="rgba(0,0,0,0.18)" stroke-width="0.6"/>`;
      });
      // center ring highlight
      paths += `<circle cx="160" cy="160" r="86" fill="none" stroke="rgba(253,224,71,0.2)" stroke-width="2"/>`;
      svg.innerHTML = paths;
      window.Board3D?.build(boardPositions, CATS);

      const leg = document.getElementById('tpLegend');
      if (leg) {
        const counts = categoryCounts(activePack);
        leg.innerHTML = CATS.map(c =>
          `<div class="tp-legend-item"><span class="tp-legend-swatch" style="background:${c.color}"></span>${c.short} <small style="opacity:.75">(${counts[c.key]||0})</small></div>`
        ).join('');
      }
    }


    function boardSpaceToPercent(pos) {
      // convert svg coords to % of board container
      return { left: (pos.x / 320) * 100, top: (pos.y / 320) * 100 };
    }

    function renderBoardTokens() {
      const box = document.getElementById('tpTokens');
      if (!box || !players.length) return;
      if (!boardPositions.length) buildBoardPositions();
      window.Board3D?.update(players, currentPlayerIdx, players[currentPlayerIdx]?.earned);
      box.innerHTML = players.map((p, i) => {
        const idx = ((p.boardPos || 0) % BOARD_SIZE + BOARD_SIZE) % BOARD_SIZE;
        const pos = boardPositions[idx];
        const pct = boardSpaceToPercent(pos);
        // slight offset so tokens don't fully overlap
        const ox = (i - (players.length - 1) / 2) * 3;
        const oy = (i - (players.length - 1) / 2) * 3;
        const active = i === currentPlayerIdx ? 'active' : '';
        return `<div class="tp-token ${active}" data-pi="${i}" style="left:calc(${pct.left}% + ${ox}px);top:calc(${pct.top}% + ${oy}px);background:${p.color}"></div>`;
      }).join('');
      // hub wedges for current player
      const cp = players[currentPlayerIdx];
      const hub = document.getElementById('tpHubWedges');
      if (hub && cp) {
        hub.innerHTML = CATS.map(c => {
          const on = cp.earned.has(c.key) ? 'on' : '';
          return `<span class="${on}" style="background:${c.color};color:${c.color}"></span>`;
        }).join('');
      }
      // highlight current space
      document.querySelectorAll('.tp-space').forEach(el => {
        el.classList.toggle('hl', Number(el.dataset.idx) === ((cp && cp.boardPos) || 0) % BOARD_SIZE);
      });
    }

    function setBoardModeUI(on) {
      document.body.classList.toggle('board-mode', !!on);
      const bs = document.getElementById('boardStage');
      const ws = document.getElementById('wheelStage');
      if (bs) bs.classList.toggle('hidden', !on);
      if (ws) ws.classList.toggle('hidden', !!on);
      if (on) {
        renderBoardSvg();
        renderBoardTokens();
        const btn = document.getElementById('rollDiceBtn');
        if (btn) btn.disabled = false;
        const hint = document.getElementById('boardHint');
        if (hint) {
          const cp = players[currentPlayerIdx];
          hint.textContent = cp ? `Turno di ${cp.name} — lancia i dadi` : 'Lancia i dadi';
        }
      }
    }

    async function rollDice() {
      if (rollingDice || gameMode !== 'board') return;
      if (players[currentPlayerIdx]?.isBot) return;
      const btn = document.getElementById('rollDiceBtn');
      if (btn) btn.disabled = true;
      rollingDice = true;
      const result = await animateDiceRoll();
      window._lastDoubles = result.doubles;
      await movePlayerOnBoard(currentPlayerIdx, result.steps);
      rollingDice = false;
    }

async function botRollAndPlay() {
      if (gameMode !== 'board') return;
      const btn = document.getElementById('rollDiceBtn');
      if (btn) btn.disabled = true;
      rollingDice = true;
      if (typeof showToast === 'function') showToast('🤖 OrbitaBot lancia i dadi…');
      const result = await animateDiceRoll();
      window._lastDoubles = result.doubles;
      await movePlayerOnBoard(currentPlayerIdx, result.steps);
      rollingDice = false;
    }

    function setDiceFace(el, value) {
      if (!el) return;
      const spots = { 1: [4], 2: [0, 8], 3: [0, 4, 8], 4: [0, 2, 6, 8], 5: [0, 2, 4, 6, 8], 6: [0, 2, 3, 5, 6, 8] }[value];
      el.classList.remove('rolling');
      el.innerHTML = Array.from({ length: 9 }, (_, i) => `<i class="${spots.includes(i) ? 'pip' : ''}"></i>`).join('');
      el.setAttribute('aria-label', 'Dado: ' + value);
    }

    async function animateDiceRoll() {
      const d1 = document.getElementById('dice1');
      const d2 = document.getElementById('dice2');
      const v1 = 1 + Math.floor(Math.random() * 6);
      const v2 = 1 + Math.floor(Math.random() * 6);
      [d1, d2].forEach(d => d && d.classList.add('rolling'));
      try { ensureAudio(); } catch (_) {}
      sfxDice();
      try { navigator.vibrate?.(30); } catch (_) {}
      document.getElementById('tpBoard')?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
      await Promise.all([window.Board3D?.roll(v1, v2), new Promise(r => setTimeout(r, 720))]);
      setDiceFace(d1, v1);
      setDiceFace(d2, v2);
      sfxDiceLand(v1);
      try { navigator.vibrate?.([20, 40, 20]); } catch (_) {}
      const steps = v1 + v2; // 2-12
      const doubles = v1 === v2;
      const totalEl = document.getElementById('diceTotal');
      if (totalEl) {
        totalEl.textContent = doubles ? `${v1}+${v2}=${steps} ✨ DOPPIO!` : `${v1}+${v2}=${steps}`;
        totalEl.style.transform = 'scale(1.15)';
        setTimeout(() => { totalEl.style.transform = ''; }, 350);
      }
      if (doubles && typeof showToast === 'function') showToast('✨ Doppio! Turno extra se rispondi bene');
      await new Promise(r => setTimeout(r, 480));
      return { steps, v1, v2, doubles };
    }




    // Fermata in sede: non si passa oltre una sede di cui manca lo spicchio
    const HQ_FIRST_ASK = 10, HQ_ASK_AGAIN = 5; // giri completi
    let hqStop = false, hqRounds = 0, hqAskAt = HQ_FIRST_ASK;
    function setHqStop(state = {}) {
      hqStop = !!state.stop; hqRounds = state.rounds || 0; hqAskAt = state.askAt || HQ_FIRST_ASK;
      const li = document.querySelector('.sym-key .k-sede');
      if (li) li.textContent = hqStop ? '🟡 Disco oro: sede (se ti manca, ti fermi)' : '🟡 Disco oro: sede';
    }
    // dopo molti giri l'app propone di attivare la fermata in sede per chiudere la partita
    function maybeAskHq(then) {
      if (gameMode !== 'board' || hqStop || hqRounds < hqAskAt) return then();
      const overlay = document.createElement('div');
      overlay.className = 'bet-overlay';
      overlay.id = 'hqOverlay';
      overlay.innerHTML = `<div class="bet-panel" role="dialog" aria-modal="true">
        <h3>Acceleriamo?</h3>
        <p class="bet-sub">Siete a ${hqRounds} giri. Con la fermata in sede, chi passa su una sede di cui gli manca lo spicchio si ferma lì.</p>
        <div class="bet-actions">
          <button type="button" class="cta primary" data-hq="yes">Attiva la fermata in sede</button>
          <button type="button" class="cta" data-hq="no">Non ancora (richiedi tra ${HQ_ASK_AGAIN} giri)</button>
        </div></div>`;
      document.body.appendChild(overlay);
      const token = turnToken;
      overlay.querySelectorAll('button').forEach(b => b.addEventListener('click', () => {
        overlay.remove();
        if (token !== turnToken) return;
        setHqStop({ stop: b.dataset.hq === 'yes', rounds: hqRounds, askAt: hqRounds + HQ_ASK_AGAIN });
        saveGame(); then();
      }));
    }
    function missingHq(p, pos) {
      if (!hqStop) return false;
      const sp = boardPositions[pos];
      return !!(sp && sp.isHq && !p.earned.has(sp.catKey));
    }
    async function movePlayerOnBoard(pi, steps) {
      const p = players[pi];
      if (!p) return;
      if (!boardPositions.length) buildBoardPositions();
      const start = p.boardPos || 0;
      const token = turnToken;
      for (let s = 1; s <= steps; s++) {
        p.boardPos = (start + s) % BOARD_SIZE;
        renderBoardTokens();
        const stop = s < steps && missingHq(p, p.boardPos);
        sfxBoardStep(s, stop || s === steps);
        await new Promise(r => setTimeout(r, 260));
        if (stop) {
          if (typeof showToast === 'function') showToast('Fermata in sede: ' + boardPositions[p.boardPos].catKey);
          break;
        }
      }
      const space = boardPositions[p.boardPos];
      const cat = CAT_MAP[space.catKey];
      const msg = document.getElementById('boardMoveMsg');
      let label = `Casella <b>${space.catKey}</b>`;
      if (space.kind === 'hq') label = `🏁 <b>Sede di Categoria ${cat ? cat.short : space.catKey}</b> — spicchio se rispondi bene`;
      if (space.kind === 'rollagain') label = `🔄 <b>Tira Ancora</b> — rilancia subito senza domanda`;
      if (space.kind === 'trap') label = `⚠️ <b>Trappola</b> ${space.catKey} — errore = indietro di 2`;
      if (space.kind === 'boost') label = `🚀 <b>Boost</b> ${space.catKey} — corretto = +1 casella`;
      if (space.kind === 'wild') label = `🃏 <b>Jolly</b> — scegli tu la categoria`;
      if (space.kind === 'split') label = `🔀 <b>Casella divisa</b> — scegli tra due categorie`;
      if (p.earned && p.earned.size >= 6) label += '<br/>💎 <b>Fase Finale:</b> rispondi alla sfida finale!';
      if (msg) msg.innerHTML = label;
      if (space.isHq) sfxHqLand();
      else beep(320, 0.06, 'triangle', 0.04);
      document.querySelectorAll('.tp-space').forEach(el => {
        el.classList.toggle('hl', Number(el.dataset.idx) === p.boardPos);
      });
      await new Promise(r => setTimeout(r, 450));
      window._boardHq = !!space.isHq;
      window._boardKind = space.kind || 'normal';
      window._boardFinal = !!(p.earned && p.earned.size >= 6);

      if (token !== turnToken) return;
      // Casella "Tira Ancora": rilancia senza domanda (PDF §5)
      if (space.kind === 'rollagain') {
        if (typeof showToast === 'function') showToast('🔄 Tira Ancora! Rilancia il dado');
        const btn = document.getElementById('rollDiceBtn');
        if (btn) btn.disabled = false;
        rollingDice = false;
        if (p.isBot) {
          if (btn) btn.disabled = true;
          setTimeout(() => { if (token === turnToken) botRollAndPlay(); }, 700);
        }
        saveGame();
        return;
      }

      if (space.kind === 'wild' || space.kind === 'split') {
        let options = CATS.map(c => c.key);
        if (space.kind === 'split') {
          const others = options.filter(k => k !== space.catKey);
          options = [space.catKey, others[Math.floor(Math.random() * others.length)]];
        }
        openCategoryChoice(space.kind, options);
        return;
      }
      // Bet You Know It: apri scommesse prima della domanda
      openBettingPhase(space.catKey);
    }

    // Caselle Jolly e Divise: il giocatore sceglie la categoria
    function openCategoryChoice(kind, options) {
      const cp = players[currentPlayerIdx];
      if (cp.isBot) {
        const missing = options.filter(k => !cp.earned.has(k));
        const pool = missing.length ? missing : options;
        openBettingPhase(pool[Math.floor(Math.random() * pool.length)]);
        return;
      }
      let overlay = document.getElementById('betOverlay');
      if (!overlay) {
        overlay = document.createElement('div');
        overlay.id = 'betOverlay';
        overlay.className = 'bet-overlay';
        document.body.appendChild(overlay);
      }
      overlay.innerHTML = `
        <div class="bet-panel">
          <h3>${kind === 'wild' ? 'Jolly' : 'Casella divisa'}</h3>
          <p class="bet-sub"><b style="color:${cp.color}">${esc(cp.name)}</b>, scegli la categoria</p>
          <div class="pick-grid">${options.map(k => `<button type="button" class="pick-btn" data-cat="${esc(k)}" style="background:${(CAT_MAP[k] || CATS[0]).color}">${esc(k)}</button>`).join('')}</div>
        </div>`;
      overlay.classList.remove('hidden');
      window._pendingPick = { kind, options }; saveGame();
      overlay.querySelectorAll('.pick-btn').forEach(b => b.addEventListener('click', () => {
        overlay.classList.add('hidden');
        window._pendingPick = null;
        openBettingPhase(b.dataset.cat);
      }));
    }


    const PLAYER_COLORS = ['#06b6d4', '#ec4899', '#f59e0b', '#10b981', '#8b5cf6', '#f97316'];
    const PICK_COLORS = [...PLAYER_COLORS, '#ef4444', '#a16207'];
    const COLOR_NAMES = ['azzurro', 'rosa', 'giallo', 'verde', 'viola', 'arancione', 'rosso', 'marrone'];
    const TOKEN_NAMES = ['Cilindro', 'Auto', 'Nave', 'Cane', 'Ditale', 'Razzo'];
    // scelte di ogni posto: restano anche tornando indietro nel menu
    let looks = PLAYER_COLORS.map((color, i) => ({ color, token: i }));
    try {
      const saved = JSON.parse(localStorage.getItem('orbita_looks'));
      if (Array.isArray(saved) && saved.length === looks.length) looks = saved;
    } catch {}

    // Se colore o pedina sono già di un altro, i due se li scambiano
    function setLook(i, key, value) {
      const other = looks.findIndex((l, j) => j !== i && l[key] === value);
      if (other >= 0) looks[other][key] = looks[i][key];
      looks[i][key] = value;
      try { localStorage.setItem('orbita_looks', JSON.stringify(looks)); } catch {}
      renderLooks();
    }
    function renderLooks() {
      document.querySelectorAll('.look-box').forEach(box => {
        const i = Number(box.dataset.player), look = looks[i];
        box.innerHTML = `
          <div class="look-row">${TOKEN_NAMES.map((name, t) => {
            const img = window.Board3D?.thumb(t, look.color);
            return `<button type="button" class="look-token ${t === look.token ? 'on' : ''}" data-token="${t}" aria-label="Pedina ${name}" aria-pressed="${t === look.token}">${img ? `<img src="${img}" alt="">` : ''}<small>${name}</small></button>`;
          }).join('')}</div>
          <div class="look-row">${PICK_COLORS.map((c, n) =>
            `<button type="button" class="look-color ${c === look.color ? 'on' : ''}" data-color="${c}" style="background:${c}" aria-label="Colore ${COLOR_NAMES[n]}" aria-pressed="${c === look.color}"></button>`
          ).join('')}</div>`;
        box.querySelectorAll('.look-token').forEach(b => b.onclick = () => setLook(i, 'token', Number(b.dataset.token)));
        box.querySelectorAll('.look-color').forEach(b => b.onclick = () => setLook(i, 'color', b.dataset.color));
        box.parentElement.querySelector('.avatar-dot').style.background = look.color;
      });
    }

    const ACH_DEFS = [
      { id: 'first_card', name: 'Prima carta', desc: 'Sblocca la prima carta', ico: '🃏' },
      { id: 'streak3', name: 'In fiamme', desc: 'Streak di 3 risposte corrette', ico: '🔥' },
      { id: 'streak5', name: 'Inarrestabile', desc: 'Streak di 5', ico: '⚡' },
      { id: 'full_cat', name: 'Spicchi completi', desc: 'Prendi tutti e 6 gli spicchi in una partita', ico: '🌌' },
      { id: 'album10', name: 'Collezionista', desc: '10 carte in album', ico: '📚' },
      { id: 'album50', name: 'Archivista', desc: '50 carte in album', ico: '🏛️' },
      { id: 'album100', name: 'Vault Master', desc: '100 carte in album', ico: '👑' },
      { id: 'power_use', name: 'Tattico', desc: 'Usa un power-up', ico: '🛡️' },
      { id: 'win_game', name: 'Campione', desc: 'Vinci una partita', ico: '🏆' },
      { id: 'custom5', name: 'Autore', desc: 'Crea 5 domande custom', ico: '✍️' },
      { id: 'beat_bot', name: 'Umano 1 - Macchina 0', desc: 'Batti OrbitaBot', ico: '🧠' },
      { id: 'speed_demon', name: 'Speed Demon', desc: 'Vinci una partita a tempo', ico: '⏱️' }
    ];

    let baseQuestions = [];
    let customQuestions = JSON.parse(localStorage.getItem('orbita_custom_q') || '[]');
    let unlockedAlbum = new Set(JSON.parse(localStorage.getItem('orbita_album') || '[]'));
    let stats = JSON.parse(localStorage.getItem('orbita_stats') || '{"games":0,"correct":0,"wrong":0,"byCat":{}}');
    if (!stats.byCat) stats.byCat = {};
    let achievements = new Set(JSON.parse(localStorage.getItem('orbita_ach') || '[]'));
    let soundOn = localStorage.getItem('orbita_sound') !== 'off';

    let playerCount = 1, players = [], currentPlayerIdx = 0;
    let questionTime = 25, winGoal = 6, wheelAngle = 0, timerId = null, timeLeft = 25;
    let currentQuestion = null, answered = false;
    let lastEndSnapshot = null;
    let activePack = 'all'; // all | 80s90s | cartoni | sport
    let gameMode = 'classic'; // classic | timed | bot
    let matchSeconds = 300, matchLeft = 300, matchTimerId = null;
    let botThinking = false;
    let botDiff = 'medium'; // easy | medium | hard

    const esc = v => String(v == null ? '' : v).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    let inMatch = false, turnToken = 0;
    const progressOf = p => window._quickCat ? (p.catCorrect || 0) : p.earned.size;
    const goalUnit = () => window._quickCat ? 'corrette' : 'spicchi';
    function allQuestions() { return [...baseQuestions, ...customQuestions]; }

    function isPackMatch(q, pack) {
      if (!pack || pack === 'all') return true;
      const id = (q.id || '').toLowerCase();
      const dom = (q.domanda || '').toLowerCase();
      if (pack === '80s90s') {
        return id.includes('_80_') || id.includes('_90_') || id.includes('80_') || id.includes('90_')
          || /\b19[89]\d\b|anni\s*'?[89]0|anni\s*'?80|anni\s*'?90/.test(dom);
      }
      if (pack === 'cartoni') {
        return id.includes('cart') || id.includes('csport')
          || /cartone|cartoon|anime|pokemon|pokémon|dragon ball|naruto|simpson|ghibli|holly e benji|slam dunk|goldrake|topolino|garfield|pikachu|one piece|tartarughe ninja|bugs bunny|tom & jerry|tom e jerry/.test(dom + ' ' + id);
      }
      if (pack === 'sport') {
        if (q.categoria === 'Sport') return true;
        return id.includes('csport') || id.startsWith('spo_')
          || /calcio|tennis|basket|mondiali|olimpiadi|champions|formula 1|nuoto|pallavolo|ciclis|boxeur|holly e benji|slam dunk|haikyuu|san siro/.test(dom);
      }
      return true;
    }

    function packQuestions(pack = activePack) {
      const all = allQuestions();
      const filtered = all.filter(q => isPackMatch(q, pack));
      return filtered.length ? filtered : all;
    }

    
    
    function renderCatCountStrip() {
      const el = document.getElementById('catCountStrip');
      if (!el) return;
      const counts = categoryCounts(activePack);
      const total = Object.values(counts).reduce((a, b) => a + b, 0);
      el.innerHTML = CATS.map(c =>
        `<span class="cat-count-pill" style="border-color:${c.color}55;background:${c.color}22">
          ${c.short}<b>${counts[c.key] || 0}</b>
        </span>`
      ).join('') + `<span class="cat-count-pill">TOT <b>${total}</b></span>`;
    }
function categoryCounts(pack = activePack) {
      const counts = {};
      CATS.forEach(c => { counts[c.key] = 0; });
      packQuestions(pack).forEach(q => {
        if (counts[q.categoria] != null) counts[q.categoria]++;
        else counts[q.categoria] = 1;
      });
      return counts;
    }

function packCategories(pack = activePack) {
      const qs = packQuestions(pack);
      const keys = new Set(qs.map(q => q.categoria));
      const list = CATS.filter(c => keys.has(c.key));
      return list.length ? list : CATS;
    }

    // Cronologia permanente: resta anche tra una partita e l'altra
    const SEEN_KEY = 'orbita_seen';
    let seen = {};
    try { seen = JSON.parse(localStorage.getItem(SEEN_KEY)) || {}; } catch { seen = {}; }
    let seenSeq = Object.values(seen).reduce((m, v) => Math.max(m, v), 0);
    // La chiave è il testo, così i doppioni con id diverso contano come la stessa domanda
    const seenKey = q => String(q.gruppo || q.domanda || q.id).toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');

    // Domande segnalate come sbagliate: non escono più
    const REPORT_KEY = 'orbita_reported';
    let reported = {};
    try { reported = JSON.parse(localStorage.getItem(REPORT_KEY)) || {}; } catch { reported = {}; }
    function saveReported() { try { localStorage.setItem(REPORT_KEY, JSON.stringify(reported)); } catch {} }

    let betsOn = true;
    try { betsOn = localStorage.getItem('orbita_bets') !== 'off'; } catch {}
    let wrongLog = []; // errori della partita in corso, per il riepilogo

    function markQuestionUsed(q) {
      seen[seenKey(q)] = ++seenSeq;
      try { localStorage.setItem(SEEN_KEY, JSON.stringify(seen)); } catch {}
    }

    function pickQuestion(catKey, playerDiff, opts = {}) {
      const lockCat = opts.lockCat !== false; // board always locks
      const poolBase = packQuestions(activePack);
      const diffOk = (q) => playerDiff === 'mista' || q.difficolta === playerDiff;
      const catOk = (q) => !lockCat || !catKey || q.categoria === catKey;

      let pool = poolBase.filter(q => catOk(q) && diffOk(q));
      // Pacchetto troppo stretto: stessa categoria e livello dal mazzo completo
      if (!pool.length) pool = allQuestions().filter(q => catOk(q) && diffOk(q));
      if (!pool.length) pool = allQuestions().filter(catOk);
      if (!pool.length) pool = allQuestions();

      const ok = pool.filter(q => !reported[q.id]);
      if (ok.length) pool = ok;
      else {
        const rest = allQuestions().filter(q => !reported[q.id] && catOk(q));
        if (rest.length) pool = rest;
      }

      // Prima le domande mai uscite; finite quelle, le più vecchie
      let cand = pool.filter(q => !seen[seenKey(q)]);
      if (!cand.length) {
        const byAge = [...pool].sort((a, b) => seen[seenKey(a)] - seen[seenKey(b)]);
        cand = byAge.slice(0, Math.ceil(byAge.length / 4));
      }
      return cand[Math.floor(Math.random() * cand.length)];
    }

    function saveAlbum() { localStorage.setItem('orbita_album', JSON.stringify([...unlockedAlbum])); updateAlbumBadge(); checkAlbumAch(); }
    function saveCustom() { localStorage.setItem('orbita_custom_q', JSON.stringify(customQuestions)); }
    function saveStats() { localStorage.setItem('orbita_stats', JSON.stringify(stats)); }
    function resetStats() {
      stats = { games: 0, correct: 0, wrong: 0, byCat: {} };
      saveStats();
      updateStatsRow();
      if (typeof showToast === 'function') showToast('📊 Statistiche azzerate');
    }
    function saveAch() { localStorage.setItem('orbita_ach', JSON.stringify([...achievements])); }

    function unlockAch(id) {
      if (achievements.has(id)) return;
      achievements.add(id); saveAch();
      burst('#e8b450', 24, { y: 80 });
      sfxPower();
      const def = ACH_DEFS.find(a => a.id === id);
      if (def && typeof showToast === 'function') showToast(def.ico + ' Achievement: ' + def.name);
    }
    function checkAlbumAch() {
      if (unlockedAlbum.size >= 1) unlockAch('first_card');
      if (unlockedAlbum.size >= 10) unlockAch('album10');
      if (unlockedAlbum.size >= 50) unlockAch('album50');
      if (unlockedAlbum.size >= 100) unlockAch('album100');
    }

    function updateAlbumBadge() {
      document.getElementById('albumCountBadge').textContent = `${unlockedAlbum.size}/${allQuestions().length || 120}`;
    }
    function recordCatResult(cat, ok) {
      if (!cat) return;
      if (!stats.byCat) stats.byCat = {};
      if (!stats.byCat[cat]) stats.byCat[cat] = { ok: 0, bad: 0 };
      if (ok) stats.byCat[cat].ok++; else stats.byCat[cat].bad++;
      saveStats();
    }

    function updateStatsRow() {
      const el = document.getElementById('statsRow');
      if (!el) return;
      const total = (stats.correct || 0) + (stats.wrong || 0);
      const acc = total ? Math.round((stats.correct || 0) / total * 100) : 0;
      el.innerHTML = `
        <span class="stat-pill">Partite: ${stats.games}</span>
        <span class="stat-pill">Corrette: ${stats.correct}</span>
        <span class="stat-pill">Sbagliate: ${stats.wrong}</span>
        <span class="stat-pill">Accuratezza: ${acc}%</span>
        <span class="stat-pill">Custom: ${customQuestions.length}</span>
        <span class="stat-pill">🏆 ${achievements.size}/${ACH_DEFS.length}</span>
      `;
      const weak = document.getElementById('weakBox');
      if (weak) {
        const cats = Object.keys(stats.byCat || {});
        if (!cats.length) {
          weak.innerHTML = '<div class="weak-row" style="color:var(--muted)">Gioca qualche partita per vedere i punti deboli</div>';
        } else {
          const rows = cats.map(c => {
            const o = stats.byCat[c];
            const t = (o.ok || 0) + (o.bad || 0);
            const pct = t ? Math.round(o.ok / t * 100) : 0;
            return { c, pct, t, o };
          }).sort((a, b) => a.pct - b.pct);
          weak.innerHTML = rows.map(r => `
            <div class="weak-row">
              <span style="min-width:90px;">${esc(r.c)}</span>
              <div class="weak-bar"><span style="width:${r.pct}%"></span></div>
              <span style="min-width:52px;text-align:right;">${r.pct}%</span>
            </div>`).join('');
        }
      }
    }

    // Audio
    let audioCtx = null;
    function ensureAudio() {
      if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
      if (audioCtx.state === 'suspended') audioCtx.resume();
    }
    function beep(freq, dur, type = 'sine', vol = 0.12) {
      if (!soundOn) return;
      try {
        ensureAudio();
        const o = audioCtx.createOscillator();
        const g = audioCtx.createGain();
        o.type = type; o.frequency.value = freq;
        g.gain.setValueAtTime(vol, audioCtx.currentTime);
        g.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + dur);
        o.connect(g); g.connect(audioCtx.destination);
        o.start(); o.stop(audioCtx.currentTime + dur);
      } catch (_) {}
    }
    function sfxCorrect() {
      beep(523, 0.06); setTimeout(() => beep(659, 0.06), 60);
      setTimeout(() => beep(784, 0.08), 120); setTimeout(() => beep(1046, 0.12, 'triangle', 0.1), 180);
    }
    function sfxWrong() { beep(200, 0.12, 'sawtooth', 0.06); setTimeout(() => beep(140, 0.2, 'sawtooth', 0.07), 100); }
    function sfxSpin() {
      for (let i = 0; i < 6; i++) setTimeout(() => beep(180 + i * 50, 0.04, 'square', 0.04), i * 70);
      setTimeout(() => beep(520, 0.1, 'triangle', 0.08), 450);
    }
    /** Lancio dadi: rattling + impatto */
    function sfxDice() {
      if (!soundOn) return;
      // rattling while rolling
      for (let i = 0; i < 10; i++) {
        const f = 120 + Math.random() * 280;
        setTimeout(() => beep(f, 0.035, 'square', 0.035 + Math.random() * 0.02), i * 55);
        setTimeout(() => beep(f * 1.4, 0.02, 'triangle', 0.025), i * 55 + 20);
      }
      // soft whoosh
      setTimeout(() => beep(90, 0.12, 'sine', 0.05), 40);
    }
    function sfxDiceLand(value) {
      if (!soundOn) return;
      // solid thunk + pitched ping by face value
      beep(80, 0.08, 'sine', 0.1);
      setTimeout(() => beep(160, 0.06, 'triangle', 0.08), 40);
      setTimeout(() => beep(280 + value * 40, 0.1, 'square', 0.05), 90);
      setTimeout(() => beep(420 + value * 30, 0.12, 'triangle', 0.06), 150);
    }
    // "toc" di legno: fruscio filtrato + corpo grave
    function knock(freq, vol) {
      if (!soundOn) return;
      try {
        ensureAudio();
        const t = audioCtx.currentTime, len = Math.floor(audioCtx.sampleRate * 0.03);
        const buf = audioCtx.createBuffer(1, len, audioCtx.sampleRate), d = buf.getChannelData(0);
        for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3);
        const n = audioCtx.createBufferSource(), f = audioCtx.createBiquadFilter(), ng = audioCtx.createGain();
        n.buffer = buf; f.type = 'bandpass'; f.frequency.value = freq * 3; f.Q.value = 2;
        ng.gain.value = vol * 2;
        n.connect(f); f.connect(ng); ng.connect(audioCtx.destination); n.start(t);
        const o = audioCtx.createOscillator(), g = audioCtx.createGain();
        o.type = 'triangle';
        o.frequency.setValueAtTime(freq, t); o.frequency.exponentialRampToValueAtTime(freq * 0.6, t + 0.09);
        g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.1);
        o.connect(g); g.connect(audioCtx.destination); o.start(t); o.stop(t + 0.1);
      } catch (_) {}
    }
    // step = passo corrente: il tono sale; l'ultimo è più pieno
    function sfxBoardStep(step = 1, last = false) {
      setTimeout(() => {
        knock((last ? 240 : 300) + (last ? 0 : step * 22), last ? 0.3 : 0.18);
        if (last) haptic(25);
      }, 220);
    }
    function sfxHqLand() {
      beep(440, 0.08, 'sine', 0.07);
      setTimeout(() => beep(660, 0.1, 'triangle', 0.08), 70);
      setTimeout(() => beep(880, 0.14, 'sine', 0.06), 150);
    }
    function sfxWin() {
      [523,659,784,1046,1318].forEach((f,i) => setTimeout(() => beep(f, 0.15, 'triangle', 0.1), i * 100));
      setTimeout(() => beep(1568, 0.25, 'sine', 0.08), 550);
    }
    function sfxPower() { beep(880, 0.06); setTimeout(() => beep(1100, 0.08), 60); }
    function haptic(ms = 12) { try { navigator.vibrate && navigator.vibrate(ms); } catch (_) {} }

    // Save game
    function serializePlayers() {
      return players.map(p => ({
        name: p.name, diff: p.diff, color: p.color, token: p.token, score: p.score, streak: p.streak,
        earned: [...p.earned],
        pwr: p.pwr || { f5050: 0, time: 0, skip: 0 },
        isBot: !!p.isBot, catCorrect: p.catCorrect || 0,
        boardPos: p.boardPos || 0, finalOk: !!p.finalOk
      }));
    }
    function saveGame() {
      if (!players.length) return;
      localStorage.setItem('orbita_save', JSON.stringify({
        players: serializePlayers(), currentPlayerIdx,
        wrongLog, questionTime, winGoal, wheelAngle, playerCount,
        gameMode, matchSeconds, matchLeft, botDiff, activePack,
        quickCat: window._quickCat || null,
        hq: { stop: hqStop, rounds: hqRounds, askAt: hqAskAt },
        betTokens, pendingBet: window._pendingBet || null, pendingPick: window._pendingPick || null,
        board: { hq: !!window._boardHq, kind: window._boardKind || 'normal', final: !!window._boardFinal,
          doubles: !!window._lastDoubles, extra: !!window._extraTurn },
        turnDone: !!(currentQuestion && answered),
        pending: currentQuestion && !answered ? {
          q: currentQuestion, timeLeft,
          hidden: [...document.querySelectorAll('.tc-opt.hidden-opt')].map(b => b.dataset.answer)
        } : null
      }));
    }
    function clearSave() { localStorage.removeItem('orbita_save'); }
    function loadSave() {
      try { const r = localStorage.getItem('orbita_save'); return r ? JSON.parse(r) : null; }
      catch { return null; }
    }
    function applySave(data) {
      players = data.players.map(p => ({
        ...p, earned: new Set(p.earned || []),
        pwr: p.pwr || { f5050: 0, time: 0, skip: 0 },
        isBot: !!p.isBot,
        boardPos: p.boardPos || 0, finalOk: !!p.finalOk
      }));
      currentPlayerIdx = data.currentPlayerIdx || 0;
      wrongLog = Array.isArray(data.wrongLog) ? data.wrongLog : [];
      questionTime = data.questionTime || 25;
      winGoal = data.winGoal || 6;
      wheelAngle = data.wheelAngle || 0;
      playerCount = data.playerCount || players.length;
      gameMode = data.gameMode || 'classic';
      matchSeconds = data.matchSeconds || 300;
      matchLeft = data.matchLeft != null ? data.matchLeft : matchSeconds;
      botDiff = data.botDiff || 'medium';
      activePack = data.activePack || 'all';
      window._quickCat = data.quickCat || null;
      currentQuestion = null; answered = false;
      betTokens = data.betTokens || {};
      const bd = data.board || {};
      setHqStop(data.hq);
      window._boardHq = !!bd.hq; window._boardKind = bd.kind || 'normal'; window._boardFinal = !!bd.final;
      window._lastDoubles = !!bd.doubles; window._extraTurn = !!bd.extra;
      document.getElementById('wheelSvg').style.transform = `rotate(${wheelAngle}deg)`;
    }
    function checkResumeBanner() {
      const data = loadSave();
      const banner = document.getElementById('resumeBanner');
      if (data && data.players && data.players.length) {
        const names = data.players.map(p => p.name).join(', ');
        document.getElementById('resumeText').textContent =
          `Salvata: ${names} · ${data.players.map(p => data.quickCat ? (p.catCorrect||0) : (p.earned||[]).length).join('/')}/${data.winGoal||6}`;
        banner.classList.remove('hidden');
      } else banner.classList.add('hidden');
    }

    fetch('./quiz.json').then(r => r.json()).then(d => { baseQuestions = d; updateAlbumBadge(); checkAlbumAch(); updateMazzoMeta(); }).catch(() => {});
    /* SW: registerSW() at boot */

    // Offline indicator
    function syncOnline() {
      document.getElementById('offlinePill').classList.toggle('show', !navigator.onLine);
    }
    window.addEventListener('online', syncOnline);
    window.addEventListener('pagehide', () => { if (inMatch) saveGame(); });
    window.addEventListener('offline', syncOnline);
    syncOnline();

    // Install PWA
/* install handled by device system */

    // Particles
    const canvas = document.getElementById('fxCanvas'), ctx = canvas.getContext('2d');
    let particles = [];
    function resize() { canvas.width = window.innerWidth; canvas.height = window.innerHeight; }
    resize(); window.addEventListener('resize', resize);
    function burst(color, count = 40, opts = {}) {
      if (window.Wow?.calm) return;
      const cx = opts.x != null ? opts.x : window.innerWidth / 2;
      const cy = opts.y != null ? opts.y : window.innerHeight / 2;
      const gravity = opts.gravity != null ? opts.gravity : 0.18;
      const spread = opts.spread != null ? opts.spread : 1;
      for (let i = 0; i < count; i++) {
        const a = Math.random() * Math.PI * 2;
        const s = (2.5 + Math.random() * 10) * spread;
        const kind = Math.random();
        particles.push({
          x: cx + (Math.random() - 0.5) * 20,
          y: cy + (Math.random() - 0.5) * 20,
          vx: Math.cos(a) * s, vy: Math.sin(a) * s - 3,
          life: 1, maxLife: 1,
          color: color,
          size: 2.5 + Math.random() * 7,
          star: kind > 0.55,
          spark: kind > 0.85,
          confetti: kind > 0.75 && kind <= 0.85,
          rot: Math.random() * Math.PI * 2,
          vr: (Math.random() - 0.5) * 0.3,
          gravity,
          glow: kind > 0.6
        });
      }
    }
    function confettiRain(duration = 80) {
      if (window.Wow?.calm) return;
      const colors = ['#e8b450', '#f8f1de', ...CATS.map(c => c.color)];
      for (let i = 0; i < duration; i++) {
        const x = Math.random() * window.innerWidth;
        particles.push({
          x, y: -10 - Math.random() * 40,
          vx: (Math.random() - 0.5) * 3, vy: 2 + Math.random() * 5,
          life: 1.2, maxLife: 1.2,
          color: colors[Math.floor(Math.random() * colors.length)],
          size: 4 + Math.random() * 6,
          star: false, spark: false, confetti: true,
          rot: Math.random() * Math.PI, vr: (Math.random() - 0.5) * 0.25,
          gravity: 0.08, glow: false
        });
      }
    }
    function cannons() {
      if (window.Wow?.calm) return;
      for (const [x, dir] of [[0, 1], [window.innerWidth, -1]]) {
        for (let i = 0; i < 70; i++) {
          particles.push({ x, y: window.innerHeight * .9, vx: dir * (2 + Math.random() * 9), vy: -(8 + Math.random() * 14),
            life: 1.8, maxLife: 1.8, color: CATS[i % CATS.length].color, size: 5 + Math.random() * 7,
            confetti: true, rot: Math.random() * 6, vr: (Math.random() - .5) * .4, gravity: .32 });
        }
      }
    }
    function celebrateWin(winner) {
      window.Wow?.victory(winner.name, winner.color);
      cannons(); setTimeout(cannons, 700); fireworks(3); sfxWin();
    }
    function fireworks(times = 3) {
      const colors = ['#fde047', '#ec4899', '#06b6d4', '#a855f7', '#22c55e'];
      for (let t = 0; t < times; t++) {
        setTimeout(() => {
          const x = window.innerWidth * (0.2 + Math.random() * 0.6);
          const y = window.innerHeight * (0.15 + Math.random() * 0.35);
          burst(colors[t % colors.length], 55, { x, y, gravity: 0.12, spread: 1.1 });
          flashScreen('gold');
        }, t * 280);
      }
    }
    function flashScreen(type = 'ok') {
      const el = document.getElementById('screenFlash');
      if (!el) return;
      el.className = 'screen-flash on ' + type;
      requestAnimationFrame(() => {
        setTimeout(() => { el.className = 'screen-flash'; }, 120);
      });
    }
    function shakeScreen() {
      document.body.classList.remove('shake');
      void document.body.offsetWidth;
      document.body.classList.add('shake');
      setTimeout(() => document.body.classList.remove('shake'), 450);
    }
    function wowText(msg, color = '#fde047') {
      const el = document.createElement('div');
      el.className = 'wow-float';
      el.style.left = '50%';
      el.style.top = '42%';
      el.style.color = color;
      el.textContent = msg;
      document.body.appendChild(el);
      setTimeout(() => el.remove(), 1200);
    }
    (function loop() {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      particles = particles.filter(p => p.life > 0.02);
      for (const p of particles) {
        p.x += p.vx; p.y += p.vy; p.vy += p.gravity || 0.2;
        p.life -= 0.016; p.rot = (p.rot || 0) + (p.vr || 0);
        const alpha = Math.max(0, p.life / (p.maxLife || 1));
        ctx.globalAlpha = alpha;
        if (p.glow) {
          ctx.shadowBlur = 12; ctx.shadowColor = p.color;
        } else { ctx.shadowBlur = 0; }
        ctx.fillStyle = p.color;
        if (p.confetti) {
          ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.rot);
          ctx.fillRect(-p.size * 0.6, -p.size * 0.25, p.size * 1.2, p.size * 0.5);
          ctx.restore();
        } else if (p.star) {
          ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.rot + p.life * 3);
          ctx.beginPath();
          for (let i = 0; i < 5; i++) {
            const ang = (i * 4 * Math.PI) / 5 - Math.PI / 2;
            const r = i % 2 === 0 ? p.size : p.size * 0.4;
            ctx.lineTo(Math.cos(ang) * r, Math.sin(ang) * r);
          }
          ctx.closePath(); ctx.fill(); ctx.restore();
        } else if (p.spark) {
          ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.rot);
          ctx.fillRect(-p.size * 0.15, -p.size, p.size * 0.3, p.size * 2);
          ctx.restore();
        } else {
          ctx.beginPath(); ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2); ctx.fill();
        }
      }
      ctx.shadowBlur = 0; ctx.globalAlpha = 1;
      requestAnimationFrame(loop);
    })();

    // Theme & Sound
    if (localStorage.getItem('orbita_theme') === 'light') document.body.classList.add('light');
    document.getElementById('themeToggle').addEventListener('click', () => {
      document.body.classList.toggle('light');
      localStorage.setItem('orbita_theme', document.body.classList.contains('light') ? 'light' : 'dark');
    });
    function syncSoundBtn() {
      const b = document.getElementById('soundToggle');
      b.textContent = soundOn ? '🔊' : '🔇';
      b.classList.toggle('muted-on', !soundOn);
    }
    syncSoundBtn();
    document.getElementById('soundToggle').addEventListener('click', () => {
      soundOn = !soundOn;
      localStorage.setItem('orbita_sound', soundOn ? 'on' : 'off');
      syncSoundBtn();
      if (soundOn) { ensureAudio(); beep(660, 0.07); }
    });

    // 3D tilt + glare
    const tc = document.getElementById('tradingCard');
    let tiltRaf = null, tiltTarget = { x: 0, y: 0 }, tiltCurrent = { x: 0, y: 0 };
    function applyTiltFrame() {
      tiltRaf = null;
      tiltCurrent.x += (tiltTarget.x - tiltCurrent.x) * 0.18;
      tiltCurrent.y += (tiltTarget.y - tiltCurrent.y) * 0.18;
      const rx = tiltCurrent.y * -16;
      const ry = tiltCurrent.x * 20;
      tc.style.transform = `rotateX(${rx}deg) rotateY(${ry}deg) translateZ(8px)`;
      tc.style.setProperty('--glare-x', ((tiltCurrent.x + 0.5) * 100) + '%');
      tc.style.setProperty('--glare-y', ((tiltCurrent.y + 0.5) * 100) + '%');
      if (Math.abs(tiltTarget.x - tiltCurrent.x) > 0.002 || Math.abs(tiltTarget.y - tiltCurrent.y) > 0.002) {
        tiltRaf = requestAnimationFrame(applyTiltFrame);
      }
    }
    function onTilt(clientX, clientY) {
      if (!tc) return;
      const r = tc.getBoundingClientRect();
      tiltTarget.x = Math.max(-0.5, Math.min(0.5, (clientX - r.left) / r.width - 0.5));
      tiltTarget.y = Math.max(-0.5, Math.min(0.5, (clientY - r.top) / r.height - 0.5));
      tc.classList.add('is-tilting');
      if (!tiltRaf) tiltRaf = requestAnimationFrame(applyTiltFrame);
    }
    function resetTilt() {
      tiltTarget = { x: 0, y: 0 };
      tc.classList.remove('is-tilting');
      if (!tiltRaf) tiltRaf = requestAnimationFrame(applyTiltFrame);
      // settle to rest pose
      setTimeout(() => {
        if (Math.abs(tiltCurrent.x) < 0.02 && Math.abs(tiltCurrent.y) < 0.02) {
          tc.style.transform = 'rotateX(2deg) rotateY(0deg)';
        }
      }, 400);
    }
    if (tc) {
      tc.addEventListener('mousemove', e => onTilt(e.clientX, e.clientY));
      tc.addEventListener('mouseleave', resetTilt);
      tc.addEventListener('touchmove', e => {
        if (e.touches[0]) onTilt(e.touches[0].clientX, e.touches[0].clientY);
      }, { passive: true });
      tc.addEventListener('touchend', resetTilt);
    }

    const screens = {
      step1: document.getElementById('step1Screen'), step2: document.getElementById('step2Screen'),
      step3: document.getElementById('step3Screen'), wheel: document.getElementById('wheelScreen'),
      card: document.getElementById('cardScreen'), album: document.getElementById('albumScreen'),
      ach: document.getElementById('achScreen'),
      editor: document.getElementById('editorScreen'), end: document.getElementById('endScreen')
    };
    function leaveMatch() {
      inMatch = false; turnToken++; botThinking = false; rollingDice = false;
      window._pendingBet = null; window._pendingPick = null; window._extraTurn = false; window._lastDoubles = false;
      document.getElementById('betOverlay')?.classList.add('hidden');
      currentQuestion = null;
      stopTimer(); stopMatchTimer();
    }
    function show(name) {
      if (name === 'end') renderRecap();
      if (name === 'editor') renderReported();
      if (inMatch && rollingDice && !['wheel', 'card', 'end'].includes(name)) return;
      if (inMatch && !['wheel', 'card', 'end'].includes(name)) { saveGame(); leaveMatch(); }
      stopTimer();
      Object.values(screens).forEach(s => {
        s.classList.remove('stage-out');
        s.classList.add('hidden');
      });
      const next = screens[name];
      next.classList.remove('hidden');
      // re-trigger enter animation
      next.style.animation = 'none';
      void next.offsetWidth;
      next.style.animation = '';
      document.querySelectorAll('.hud-actions .icon-btn').forEach(b => {
        if (!['soundToggle','themeToggle'].includes(b.id)) b.classList.remove('active-tab');
      });
      if (name === 'album') { document.getElementById('tabAlbum').classList.add('active-tab'); renderAlbum(); }
      else if (name === 'ach') { document.getElementById('tabAch').classList.add('active-tab'); renderAch(); }
      else if (name === 'editor') { document.getElementById('tabEditor').classList.add('active-tab'); renderCustomList(); updateStatsRow(); }
      else document.getElementById('tabPlay').classList.add('active-tab');
      if (name === 'step1') checkResumeBanner();
    }

    document.getElementById('tabPlay').addEventListener('click', () => show('step1'));
    document.getElementById('tabAlbum').addEventListener('click', () => show('album'));
    document.getElementById('tabAch').addEventListener('click', () => show('ach'));
    document.getElementById('tabEditor').addEventListener('click', () => show('editor'));

    document.getElementById('resumeBtn').addEventListener('click', () => {
      const data = loadSave(); if (!data) return;
      leaveMatch(); applySave(data); inMatch = true;
      setSoloClass(); renderPlayersStrip(); updateComboUI(); show('wheel');
      setBoardModeUI(gameMode === 'board');
      startMatchTimer(true);
      if (data.pending) openTradingCard(null, data.pending);
      else if (data.turnDone) advanceTurn();
      else if (data.pendingPick) openCategoryChoice(data.pendingPick.kind, data.pendingPick.options);
      else if (data.pendingBet) openBettingPhase(data.pendingBet);
      else botMaybeSpin();
    });
    document.getElementById('discardSaveBtn').addEventListener('click', () => { clearSave(); checkResumeBanner(); });

    // Wizard
    document.querySelectorAll('.count-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        document.querySelectorAll('.count-btn').forEach(b => b.classList.remove('active'));
        btn.classList.add('active'); playerCount = parseInt(btn.dataset.count, 10);
      });
    });
    function nextMember(p) {
      if (p?.members) setMember(p, ++p.turn);
    }
    function setMember(p, turn) {
      const m = p.members[turn % p.members.length];
      p.name = `${p.team} · ${m.replace(/[*+]/g, '')}`;
      p.diff = m.includes('*') ? 'bambini' : m.includes('+') ? 'ragazzi' : p.teamDiff;
    }
    function buildPlayersForm() {
      const form = document.getElementById('playersForm'); form.innerHTML = '';
      if (gameMode === 'bot') playerCount = Math.min(playerCount, 5);
      for (let i = 0; i < playerCount; i++) {
        const row = document.createElement('div'); row.className = 'player-row';
        row.innerHTML = `<div class="avatar-dot" style="background:${looks[i].color}">G${i+1}</div>
          <input class="p-input" id="pname_${i}" value="Giocatore ${i+1}" maxlength="18" />
          <select class="field-select" id="pdiff_${i}" style="width:auto;">
            <option value="bambini">Bambino</option>
            <option value="ragazzi">Ragazzi 12-17</option>
            <option value="adulti" selected>Adulti</option>
            <option value="esperto">Esperto</option>
            <option value="mista">Misto</option>
          </select>
          <input class="p-input p-team" id="pteam_${i}" placeholder="Squadra: Anna, Luca* (* bambino, + ragazzo)" aria-label="Componenti della squadra ${i+1}" maxlength="60" />
          <div class="look-box" data-player="${i}"></div>`;
        form.appendChild(row);
      }
    }
    document.getElementById('toStep2Btn').addEventListener('click', () => { buildPlayersForm(); renderLooks(); show('step2'); });
    document.getElementById('backToStep1').addEventListener('click', () => show('step1'));
    document.getElementById('toStep3Btn').addEventListener('click', () => show('step3'));
    document.getElementById('backToStep2').addEventListener('click', () => show('step2'));

    document.querySelectorAll('#timerGrid .rule-btn').forEach(b => b.addEventListener('click', () => {
      document.querySelectorAll('#timerGrid .rule-btn').forEach(x => x.classList.remove('active'));
      b.classList.add('active'); questionTime = parseInt(b.dataset.timer, 10);
    }));
    document.querySelectorAll('#goalGrid .rule-btn').forEach(b => b.addEventListener('click', () => {
      document.querySelectorAll('#goalGrid .rule-btn').forEach(x => x.classList.remove('active'));
      b.classList.add('active'); winGoal = parseInt(b.dataset.goal, 10);
    }));

    
    // —— Themes ——
    function applyTheme(name) {
      document.body.classList.remove('theme-aurora', 'theme-sunset', 'theme-neon', 'light');
      const pref = name || 'default';
      localStorage.setItem('orbita_gfx_theme', pref);
      let effective = pref;
      if (pref === 'system') {
        const dark = window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches;
        effective = dark ? 'default' : 'light-system';
      }
      if (effective === 'light-system') {
        document.body.classList.add('light');
      } else if (effective !== 'default') {
        document.body.classList.add('theme-' + effective);
      }
      // keep light/dark toggle storage in sync when not system
      if (pref !== 'system') {
        localStorage.setItem('orbita_theme', document.body.classList.contains('light') ? 'light' : 'dark');
      }
      document.querySelectorAll('#themeGrid .theme-btn').forEach(b => {
        b.classList.toggle('active', b.dataset.theme === pref);
      });
    }
    (function initTheme() {
      const t = localStorage.getItem('orbita_gfx_theme') || 'default';
      applyTheme(t);
      if (window.matchMedia) {
        window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => {
          if (localStorage.getItem('orbita_gfx_theme') === 'system') applyTheme('system');
        });
      }
    })();
    document.querySelectorAll('#themeGrid .theme-btn').forEach(btn => {
      btn.addEventListener('click', () => applyTheme(btn.dataset.theme));
    });

    // —— Mode selection ——
    document.querySelectorAll('#modeGrid .mode-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        document.querySelectorAll('#modeGrid .mode-btn').forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        gameMode = btn.dataset.mode;
        document.getElementById('matchTimeGrid').classList.toggle('hidden', gameMode !== 'timed');
        const bdg = document.getElementById('botDiffGrid');
        if (bdg) bdg.classList.toggle('hidden', gameMode !== 'bot');
        // board can combine with bot if player sets bot later - board is board
        if (gameMode === 'board' && typeof showToast === 'function') {
          showToast('🎲 Bet You Know It: 42 caselle, Sedi, Tira Ancora, scommesse, 6 spicchi + finale');
        }
      });
    });
    document.querySelectorAll('#packGrid .pack-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        document.querySelectorAll('#packGrid .pack-btn').forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        activePack = btn.dataset.pack || 'all';
        renderCatCountStrip();
        const n = packQuestions(activePack).length;
        if (typeof showToast === 'function') showToast('Mazzo: ' + (btn.textContent.trim().split('\n')[0] || activePack) + ' · ' + n + ' domande');
      });
    });
    document.querySelectorAll('#botDiffGrid .diff-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        document.querySelectorAll('#botDiffGrid .diff-btn').forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        botDiff = btn.dataset.botdiff;
      });
    });

    function showToast(msg, ms = 2400) {
      const t = document.getElementById('toast');
      if (!t) return;
      t.textContent = msg;
      t.classList.add('show');
      clearTimeout(showToast._id);
      showToast._id = setTimeout(() => t.classList.remove('show'), ms);
    }

    function setSoloClass() {
      document.body.classList.toggle('solo-game', players.length <= 1);
    }

    document.querySelectorAll('#matchTimeGrid .rule-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        document.querySelectorAll('#matchTimeGrid .rule-btn').forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        matchSeconds = parseInt(btn.dataset.match, 10);
      });
    });

    function formatMatchTime(sec) {
      const m = Math.floor(Math.max(0, sec) / 60);
      const s = Math.floor(Math.max(0, sec) % 60);
      return m + ':' + String(s).padStart(2, '0');
    }
    function updateMatchTimerUI() {
      ['wheelMatchTimer', 'cardMatchTimer'].forEach(id => {
        const el = document.getElementById(id);
        if (!el) return;
        if (gameMode !== 'timed') { el.classList.remove('show', 'warn'); return; }
        el.classList.add('show');
        el.classList.toggle('warn', matchLeft <= 30);
        const span = el.querySelector('.mt-val');
        if (span) span.textContent = formatMatchTime(matchLeft);
      });
    }
    function stopMatchTimer() {
      if (matchTimerId) { clearInterval(matchTimerId); matchTimerId = null; }
    }
    function startMatchTimer(resume = false) {
      stopMatchTimer();
      if (gameMode !== 'timed') { updateMatchTimerUI(); return; }
      if (!resume) matchLeft = matchSeconds;
      updateMatchTimerUI();
      matchTimerId = setInterval(() => {
        matchLeft -= 1;
        updateMatchTimerUI();
        if (matchLeft <= 0) {
          stopMatchTimer();
          endTimedMatch();
        }
      }, 1000);
    }
    function endTimedMatch() {
      stopTimer();
      answered = true;
      // highest nuclei then score wins
      const ranked = [...players].sort((a, b) => b.earned.size - a.earned.size || b.score - a.score);
      const winner = ranked[0];
      if (!winner) { show('step1'); return; }
      celebrateWin(winner);
      inMatch = false; turnToken++; botThinking = false;
      stats.games++; saveStats(); if (!winner.isBot) unlockAch('win_game');
        if (gameMode === 'bot' && winner && !winner.isBot) unlockAch('beat_bot');
        if (gameMode === 'timed' && !winner.isBot) unlockAch('speed_demon');
        clearSave();
      if (typeof pushHistory === 'function') {
        pushHistory({ ts: Date.now(), winner: winner.name, color: winner.color, players: players.length, goal: winGoal, score: winner.score });
      }
      window._quickCat = null;
      lastEndSnapshot = {
        winner: winner.name, color: winner.color, goal: winGoal,
        board: ranked.map(p => ({ name: p.name, color: p.color, nuclei: p.earned.size, score: p.score }))
      };
      document.getElementById('endTitle').textContent = winner.name === 'Tu' ? 'Hai vinto!' : `${winner.name} vince!`;
      document.getElementById('endSub').textContent = `Tempo scaduto · ${winner.earned.size} spicchi · ${winner.score} pt`;
      show('end');
      if (typeof renderPodium === 'function') renderPodium();
      endSortMode = 'nuclei';
      const sortBtn = document.getElementById('endTbSort');
      if (sortBtn) sortBtn.textContent = 'Ordina: Nuclei';
      if (typeof renderEndTabellone === 'function') renderEndTabellone();
    }

    // —— Bot IA ——
    function isBot(p) { return p && p.isBot; }
    function currentIsBot() { return players[currentPlayerIdx] && players[currentPlayerIdx].isBot; }

    function botPickAnswer(q) {
      const base = { easy: 0.58, medium: 0.78, hard: 0.92 }[botDiff] || 0.78;
      const hardQ = q.difficolta === 'adulti' || q.difficolta === 'esperto';
      const skill = hardQ ? base * 0.9 : Math.min(0.97, base + 0.08);
      if (Math.random() < skill) return q.risposta_corretta;
      const wrongs = q.opzioni.filter(o => o !== q.risposta_corretta);
      return wrongs[Math.floor(Math.random() * wrongs.length)] || q.risposta_corretta;
    }

    function botUse(id) { const b = document.getElementById(id); b.disabled = false; b.click(); }

    function botPlayCard(q) {
      if (botThinking || answered) return;
      botThinking = true;
      const token = turnToken;
      const scene = document.querySelector('.tc-scene');
      if (scene) scene.classList.add('bot-turn');
      document.querySelectorAll('.tc-opt').forEach(b => b.disabled = true);
      const thinkMs = (botDiff === 'hard' ? 600 : botDiff === 'easy' ? 1400 : 900) + Math.random() * 1200;
      const fb = document.getElementById('feedbackBar');
      fb.style.color = 'var(--muted)';
      fb.textContent = '🤖 OrbitaBot sta pensando...';
      fb.classList.add('bot-thinking-pulse');
      setTimeout(() => {
        if (token !== turnToken) return;
        botThinking = false;
        fb.classList.remove('bot-thinking-pulse');
        if (answered || !currentQuestion) return;
        document.querySelectorAll('.tc-opt:not(.hidden-opt)').forEach(b => b.disabled = false);
        // maybe use power-up
        const bot = players[currentPlayerIdx];
        if (bot && bot.pwr) {
          if (bot.pwr.f5050 > 0 && Math.random() < 0.35) {
            if (typeof showToast === 'function') showToast('🤖 OrbitaBot usa 50/50');
            botUse('pwr5050');
          } else if (bot.pwr.time > 0 && timeLeft < 8 && Math.random() < 0.4) {
            if (typeof showToast === 'function') showToast('🤖 OrbitaBot usa +10s');
            botUse('pwrTime');
          }
        }
        setTimeout(() => {
          if (token !== turnToken || answered || !currentQuestion) return;
          const choice = botPickAnswer(q);
          if (typeof showToast === 'function') showToast('🤖 OrbitaBot risponde…');
          const btn = [...document.querySelectorAll('.tc-opt')].find(b => b.dataset.answer === choice && !b.classList.contains('hidden-opt'));
          if (btn) btn.click();
          else {
            const any = document.querySelector('.tc-opt:not(.hidden-opt)');
            if (any) any.click();
          }
        }, 400);
      }, thinkMs);
    }

    function botMaybeSpin() {
      if (!currentIsBot()) return;
      if (document.getElementById('wheelScreen').classList.contains('hidden')) return;
      if (gameMode === 'board') {
        setTimeout(() => {
          if (currentIsBot() && gameMode === 'board' && !document.getElementById('wheelScreen').classList.contains('hidden')) {
            botRollAndPlay();
          }
        }, 700);
        return;
      }
      setTimeout(() => {
        if (currentIsBot() && !document.getElementById('wheelScreen').classList.contains('hidden')) {
          const sb = document.getElementById('spinBtn');
          if (sb && !sb.disabled) sb.click();
        }
      }, 700 + Math.random() * 600);
    }

    function botMaybeNext() {
      if (!currentIsBot()) return;
      const token = turnToken;
      setTimeout(() => {
        const n = document.getElementById('nextTurnBtn');
        if (token === turnToken && n && !n.classList.contains('hidden')) n.click();
      }, (currentQuestion?.spiegazione ? 4000 : 900) + Math.random() * 500);
    }


    document.getElementById('launchGameBtn').addEventListener('click', () => {
      setHqStop();
      players = [];
      for (let i = 0; i < playerCount; i++) {
        players.push({
          name: (document.getElementById(`pname_${i}`).value || `Giocatore ${i+1}`).trim(),
          diff: document.getElementById(`pdiff_${i}`).value,
          color: looks[i].color, token: looks[i].token, score: 0, streak: 0, earned: new Set(),
          pwr: { f5050: 0, time: 0, skip: 0 }, isBot: false, boardPos: 0
        });
        // squadra: un solo segnalino, i componenti rispondono a turno
        const members = document.getElementById(`pteam_${i}`).value.split(',').map(x => x.trim()).filter(Boolean);
        if (members.length > 1) { const p = players[i]; Object.assign(p, { team: p.name, teamDiff: p.diff, members, turn: 0 }); setMember(p, 0); }
        else if (members[0]?.includes('*')) players[i].diff = 'bambini';
        else if (members[0]?.includes('+')) players[i].diff = 'ragazzi';
      }
      if (gameMode === 'bot') {
        players.push({
          name: 'OrbitaBot', diff: 'mista', color: '#94a3b8',
          token: [0, 1, 2, 3, 4, 5].find(t => !players.some(p => p.token === t)) ?? 0,
          score: 0, streak: 0, earned: new Set(),
          pwr: { f5050: 1, time: 1, skip: 0 }, isBot: true, boardPos: 0
        });
      }
      currentPlayerIdx = 0;
      window._quickCat = null;
      betTokens = {}; currentBets = {}; wrongLog = [];
      players.forEach((_, i) => { betTokens[i] = 0; });
      leaveMatch(); inMatch = true;
      if (gameMode === 'board') winGoal = 6;
      clearSave(); renderPlayersStrip(); updateComboUI(); show('wheel');
      setBoardModeUI(gameMode === 'board');
      saveGame();
      startMatchTimer();
      if (gameMode === 'board') {
        renderBoardTokens();
        const btn = document.getElementById('rollDiceBtn');
        if (btn) btn.disabled = !!players[0]?.isBot;
        if (players[0]?.isBot) setTimeout(() => botRollAndPlay(), 600);
      } else {
        botMaybeSpin();
      }
    });


    let endSortMode = 'nuclei'; // nuclei | score

    function renderTabellone(containerId, opts = {}) {
      const el = document.getElementById(containerId);
      if (!el || !players.length) return;
      const interactive = opts.interactive !== false;
      const showBars = opts.bars !== false;
      const animate = opts.animate !== false;

      const ranked = [...players]
        .map((p, idx) => ({ p, idx, nuclei: p.earned.size, score: p.score }))
        .sort((a, b) => {
          if (opts.sort === 'score') return b.score - a.score || b.nuclei - a.nuclei;
          return b.nuclei - a.nuclei || b.score - a.score;
        });

      const maxNuclei = Math.max(winGoal, 1);
      const maxScore = Math.max(...ranked.map(r => r.score), 1);

      el.innerHTML = '';
      ranked.forEach((r, rank) => {
        const p = r.p;
        const row = document.createElement('div');
        const rankClass = rank === 0 ? 'rank-1' : rank === 1 ? 'rank-2' : rank === 2 ? 'rank-3' : '';
        const isActive = r.idx === currentPlayerIdx;
        row.className = `tb-row ${rankClass}${isActive ? ' active-player' : ''}`;
        if (animate) row.style.animationDelay = `${rank * 0.07}s`;

        const medals = ['🥇', '🥈', '🥉'];
        const rankLabel = rank < 3 ? medals[rank] : String(rank + 1);

        const orbs = CATS.map(c => {
          const on = p.earned.has(c.key);
          return `<span class="tb-orb ${on ? 'on' : ''}" style="${on ? `background:${c.color};color:${c.color}` : ''}" title="${c.key}"></span>`;
        }).join('');

        const barPct = opts.sort === 'score'
          ? Math.round((p.score / maxScore) * 100)
          : Math.round((progressOf(p) / maxNuclei) * 100);

        row.innerHTML = `
          <div class="tb-rank">${rankLabel}</div>
          <div class="tb-info">
            <div class="tb-name" style="color:${p.color}">${esc(p.name)}${isActive ? ' · in gioco' : ''}</div>
            <div class="tb-meta">
              <span>${progressOf(p)}/${winGoal} ${goalUnit()}</span>
              <span class="tb-orbs">${orbs}</span>
              ${p.streak >= 2 ? `<span style="color:var(--gold)">🔥x${p.streak}</span>` : ''}
            </div>
            ${showBars ? `<div class="tb-bar-track"><div class="tb-bar-fill" data-pct="${barPct}"></div></div>` : ''}
            <div class="tb-detail">
              <strong>Punteggio:</strong> ${p.score} pt ·
              <strong>Streak:</strong> ${p.streak} ·
              <strong>Diff:</strong> ${p.diff}
              <br/>Power-up: 50/50×${p.pwr?.f5050||0} · +10s×${p.pwr?.time||0} · Skip×${p.pwr?.skip||0}
            </div>
          </div>
          <div class="tb-score">${p.score}<small>punti</small></div>
        `;

        if (interactive) {
          row.addEventListener('click', () => {
            row.classList.toggle('expanded');
            // collapse others
            el.querySelectorAll('.tb-row').forEach(o => { if (o !== row) o.classList.remove('expanded'); });
          });
        }

        el.appendChild(row);

        // animate bar after paint
        if (showBars) {
          requestAnimationFrame(() => {
            requestAnimationFrame(() => {
              const fill = row.querySelector('.tb-bar-fill');
              if (fill) fill.style.width = fill.dataset.pct + '%';
            });
          });
        }
      });
    }

    function renderRaceTrack(trackId) {
      const track = document.getElementById(trackId);
      if (!track || !players.length) return;
      const ranked = [...players].sort((a, b) => b.earned.size - a.earned.size || b.score - a.score);
      track.innerHTML = '';
      ranked.forEach(p => {
        const pip = document.createElement('div');
        pip.className = 'race-pip';
        pip.title = p.name;
        const fill = document.createElement('div');
        fill.className = 'race-pip-fill';
        fill.style.background = p.color;
        pip.appendChild(fill);
        track.appendChild(pip);
        requestAnimationFrame(() => {
          fill.style.width = Math.min(100, (progressOf(p) / Math.max(winGoal, 1)) * 100) + '%';
        });
      });
    }

    function renderLiveTabellone() {
      renderTabellone('liveTabelloneBody', { sort: 'nuclei', animate: true });
      renderRaceTrack('liveRaceTrack');
      if (document.getElementById('cardTabelloneBody')) {
        renderTabellone('cardTabelloneBody', { sort: 'nuclei', animate: false, bars: false, interactive: false });
      }
      if (!document.getElementById('tabelloneFs').classList.contains('hidden')) {
        renderTabellone('fsTabelloneBody', { sort: 'nuclei', animate: true });
        renderRaceTrack('fsRaceTrack');
      }
    }

    function renderEndTabellone() {
      renderTabellone('endTabelloneBody', { sort: endSortMode, animate: true, interactive: true });
    }

    function renderPodium() {
      const wrap = document.getElementById('podiumWrap');
      if (!wrap || !players.length) return;
      const ranked = [...players]
        .map(p => ({ p, nuclei: p.earned.size, score: p.score }))
        .sort((a, b) => b.nuclei - a.nuclei || b.score - a.score)
        .slice(0, 3);

      // ensure 3 slots visual (fill empty if <3 players)
      while (ranked.length < Math.min(3, players.length)) {
        ranked.push(null);
      }

      wrap.innerHTML = '';
      // order for display: 2nd, 1st, 3rd in DOM but CSS orders them
      const displayOrder = [];
      if (ranked[1]) displayOrder.push({ rank: 2, data: ranked[1] });
      if (ranked[0]) displayOrder.push({ rank: 1, data: ranked[0] });
      if (ranked[2]) displayOrder.push({ rank: 3, data: ranked[2] });

      // Actually build in rank order 1,2,3 and let CSS order handle podium layout
      // CSS: child1=1st (order2 center), child2=2nd (order1 left), child3=3rd (order3 right)
      const slots = [ranked[0], ranked[1], ranked[2]].filter(Boolean);
      // Rebuild as [1st, 2nd, 3rd] for CSS nth-child mapping
      const ordered = [ranked[0], ranked[1], ranked[2]];

      ordered.forEach((item, i) => {
        if (!item) return;
        const slot = document.createElement('div');
        slot.className = 'podium-slot';
        const rankNum = i + 1;
        const crown = rankNum === 1 ? '<div class="podium-crown">👑</div>' : '';
        const letter = (item.p.name || '?')[0].toUpperCase();
        slot.innerHTML = `
          ${crown}
          <div class="podium-avatar" style="background:${item.p.color}">${letter}</div>
          <div class="podium-name" style="color:${item.p.color}">${esc(item.p.name)}</div>
          <div class="podium-pts">${item.nuclei} nuclei · ${item.score} pt</div>
          <div class="podium-base">${rankNum}</div>
        `;
        wrap.appendChild(slot);
      });
    }

    function flashTabellone() {
      const t = document.getElementById('liveTabellone');
      if (t) {
        t.classList.remove('tb-confetti-flash');
        void t.offsetWidth;
        t.classList.add('tb-confetti-flash');
      }
    }


    function renderPlayersStrip() {
      const who = players[currentPlayerIdx];
      if (who) document.querySelectorAll('.turn-banner').forEach(b => {
        b.style.background = who.color;
        b.querySelector('span').textContent = who.name === 'Tu' ? 'Tocca a te' : `Tocca a ${who.name}`;
      });
      ['wheelPlayersStrip', 'cardPlayersStrip'].forEach(id => {
        const el = document.getElementById(id); if (!el) return; el.innerHTML = '';
        players.forEach((p, idx) => {
          const chip = document.createElement('div');
          chip.className = 'p-chip' + (idx === currentPlayerIdx ? ' active' : '');
          const orbs = CATS.map(c => `<span class="mini-orb ${p.earned.has(c.key)?'on':''}" style="${p.earned.has(c.key)?`background:${c.color};color:${c.color}`:''}"></span>`).join('');
          const botTag = p.isBot ? '<span class="bot-badge">BOT</span>' : '';
          chip.innerHTML = `<div class="p-chip-top"><span style="color:${p.color}">${esc(p.name)}${botTag}</span><span>${p.score} pt</span></div><div class="p-mini-orbs">${orbs}</div>`;
          el.appendChild(chip);
        });
      });
      if (players[currentPlayerIdx]) {
        const cp = players[currentPlayerIdx];
        document.getElementById('turnBanner').innerHTML =
          `Turno di <span style="color:${cp.color}">${esc(cp.name)}</span> (${progressOf(cp)}/${winGoal} ${goalUnit()})`;
      }
      if (document.getElementById('liveTabelloneBody')) renderLiveTabellone();
    }

    function updateComboUI() {
      const cp = players[currentPlayerIdx];
      if (!cp) return;
      const txt = cp.streak >= 2
        ? `<span class="streak">🔥 COMBO x${cp.streak}</span> · Power-up pronti`
        : cp.streak === 1 ? `Streak 1 — ancora una per i power-up` : `Nessuna combo`;
      const w = document.getElementById('wheelCombo');
      const c = document.getElementById('cardCombo');
      if (w) w.innerHTML = txt;
      if (c) c.innerHTML = txt;
      updatePowerButtons();
    }

    function updatePowerButtons() {
      const cp = players[currentPlayerIdx];
      if (!cp) return;
      const p = cp.pwr || { f5050: 0, time: 0, skip: 0 };
      document.getElementById('cnt5050').textContent = p.f5050;
      document.getElementById('cntTime').textContent = p.time;
      document.getElementById('cntSkip').textContent = p.skip;
      const can = !answered && !currentIsBot() && !document.getElementById('cardScreen').classList.contains('hidden');
      document.getElementById('pwr5050').disabled = !can || p.f5050 <= 0;
      document.getElementById('pwrTime').disabled = !can || p.time <= 0;
      document.getElementById('pwrSkip').disabled = !can || p.skip <= 0;
    }

    function grantPowerUp(cp) {
      // random power on streak milestones
      if (cp.streak === 2 || (cp.streak > 2 && cp.streak % 2 === 0)) {
        const keys = ['f5050', 'time', 'skip'];
        const k = keys[Math.floor(Math.random() * keys.length)];
        cp.pwr[k] = (cp.pwr[k] || 0) + 1;
      }
      if (cp.streak >= 3) unlockAch('streak3');
      if (cp.streak >= 5) unlockAch('streak5');
    }

    function shuffle(arr) {
      const c = [...arr];
      for (let i = c.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [c[i], c[j]] = [c[j], c[i]]; }
      return c;
    }
    function stopTimer() { if (timerId) { clearInterval(timerId); timerId = null; } window.Wow?.urgency(null); }

    // Wheel
    const spinBtn = document.getElementById('spinBtn');
    spinBtn.addEventListener('click', () => {
      if (!allQuestions().length) return;
      spinBtn.disabled = true; sfxSpin();
      const cp = players[currentPlayerIdx];
      let chosen;
      if (window._quickCat) {
        chosen = CATS.find(c => c.key === window._quickCat) || CATS[0];
      } else {
        const packCats = packCategories(activePack);
        const missing = packCats.filter(c => !cp.earned.has(c.key));
        const pool = (missing.length && Math.random() < 0.72) ? missing : packCats;
        chosen = pool[Math.floor(Math.random() * pool.length)];
      }
      const idx = CATS.findIndex(c => c.key === chosen.key);
      const offset = (360 - (idx * 60 + 30)) % 360;
      wheelAngle += 4 * 360 + ((offset - (wheelAngle % 360) + 360) % 360);
      document.getElementById('wheelSvg').style.transform = `rotate(${wheelAngle}deg)`;
      const token = turnToken;
      setTimeout(() => { spinBtn.disabled = false; if (token === turnToken) openTradingCard(chosen.key); }, 1650);
    });

    // ——— Bet You Know It: fase scommesse (PDF §7) ———
    function openBettingPhase(catKey) {
      currentBets = {};
      const others = players
        .map((p, i) => ({ p, i }))
        .filter(({ p, i }) => i !== currentPlayerIdx && !p.isBot);
      // Scommesse disattivate, un solo giocatore o tutti bot: si salta
      if (!betsOn || others.length === 0 || players.length < 2) {
        openTradingCard(catKey);
        return;
      }
      // Crea overlay scommesse
      let overlay = document.getElementById('betOverlay');
      if (!overlay) {
        overlay = document.createElement('div');
        overlay.id = 'betOverlay';
        overlay.className = 'bet-overlay';
        document.body.appendChild(overlay);
      }
      const cp = players[currentPlayerIdx];
      const cat = CAT_MAP[catKey] || CATS[0];
      overlay.innerHTML = `
        <div class="bet-panel">
          <h3>🎲 Bet You Know It</h3>
          <p class="bet-sub">Categoria: <b style="color:${cat.color}">${esc(catKey)}</b><br>
          Scommetti se <b style="color:${cp.color}">${esc(cp.name)}</b> risponderà correttamente</p>
          <div class="bet-list" id="betList"></div>
          <div class="bet-actions">
            <button class="cta primary" id="betConfirmBtn">Conferma scommesse &amp; Mostra domanda</button>
            <button class="cta" id="betSkipBtn">Salta scommesse</button>
            <button class="cta" id="betOffBtn">Disattiva scommesse</button>
          </div>
        </div>`;
      overlay.classList.remove('hidden');
      const list = document.getElementById('betList');
      others.forEach(({ p, i }) => {
        const row = document.createElement('div');
        row.className = 'bet-row';
        row.innerHTML = `
          <span class="bet-name" style="color:${p.color}">${esc(p.name)}</span>
          <div class="bet-btns">
            <button class="bet-btn" data-idx="${i}" data-choice="correct">✅ Indovina</button>
            <button class="bet-btn" data-idx="${i}" data-choice="wrong">❌ Sbaglia</button>
          </div>
          <span class="bet-tokens">${betTokens[i] || 0} 🎫</span>`;
        list.appendChild(row);
      });
      list.querySelectorAll('.bet-btn').forEach(btn => {
        btn.addEventListener('click', () => {
          const idx = Number(btn.dataset.idx);
          const choice = btn.dataset.choice;
          currentBets[idx] = choice;
          list.querySelectorAll(`.bet-btn[data-idx="${idx}"]`).forEach(b => b.classList.remove('selected'));
          btn.classList.add('selected');
        });
      });
      window._pendingBet = catKey; saveGame();
      const finishBet = () => {
        overlay.classList.add('hidden');
        window._pendingBet = null;
        openTradingCard(catKey);
      };
      document.getElementById('betConfirmBtn').onclick = finishBet;
      document.getElementById('betOffBtn').onclick = () => { setBets(false); currentBets = {}; finishBet(); };
      document.getElementById('betSkipBtn').onclick = () => {
        currentBets = {};
        finishBet();
      };
    }

    function resolveBets(wasCorrect) {
      const results = [];
      Object.entries(currentBets).forEach(([idxStr, choice]) => {
        const idx = Number(idxStr);
        const p = players[idx];
        if (!p) return;
        const win = (choice === 'correct' && wasCorrect) || (choice === 'wrong' && !wasCorrect);
        if (win) {
          betTokens[idx] = (betTokens[idx] || 0) + 1;
          if (betTokens[idx] >= 3) {
            betTokens[idx] -= 3;
            const k = ['f5050', 'time', 'skip'][Math.floor(Math.random() * 3)];
            p.pwr[k] = (p.pwr[k] || 0) + 1;
            results.push(`${p.name}: 3 🎫 = 1 power-up`);
          } else results.push(`${p.name} +1 🎫`);
        } else if (choice) {
          // opzionale: perde fiche, ma per semplicità solo guadagno
          results.push(`${p.name} ✗`);
        }
      });
      currentBets = {};
      if (results.length && typeof showToast === 'function') {
        showToast('Scommesse: ' + results.join(' · '));
      }
      // Aggiorna UI token se presente
      renderBetTokens();
    }

    function renderBetTokens() {
      // opzionale: mostra gettoni nel player strip
      document.querySelectorAll('[data-bet-tokens]').forEach(el => {
        const idx = Number(el.dataset.betTokens);
        el.textContent = (betTokens[idx] || 0) + ' 🎫';
      });
    }

    function openTradingCard(catKey, saved = null) {
      const cp = players[currentPlayerIdx];
      const q = saved ? saved.q : pickQuestion(catKey, gameMode === 'board' && window._boardFinal && cp.diff !== 'bambini' && cp.diff !== 'ragazzi' && cp.diff !== 'esperto' ? 'adulti' : cp.diff, { lockCat: true });
      if (!q) return;
      if (!saved) markQuestionUsed(q);
      currentQuestion = q;
      answered = false;

      const ci = CAT_MAP[q.categoria] || CATS[0];
      document.getElementById('tcCat').textContent = q.categoria;
      document.getElementById('tcCat').style.background = ci.color;
      document.getElementById('tcRarity').textContent = (q.difficolta === 'adulti' || q.difficolta === 'esperto') ? '★ ULTRA RARE' : '✦ HOLO EDITION';
      document.getElementById('tcArt').style.setProperty('--card-glow', ci.color);
      document.getElementById('tcIcon').innerHTML = ci.svg;
      document.getElementById('tcDiff').textContent = q.difficolta.toUpperCase();
      document.getElementById('tcCode').textContent = `#${q.id.toUpperCase()}`;
      document.getElementById('tcQuestion').textContent = q.domanda;
      document.getElementById('tcPlayer').textContent = `Turno: ${cp.name}`;
      document.getElementById('feedbackBar').textContent = '';
      document.getElementById('nextTurnBtn').classList.add('hidden');
      document.getElementById('tcExplain').classList.add('hidden');
      updateReportBtn();
      resetTilt();

      const opts = document.getElementById('tcOptions'); opts.innerHTML = '';
      const keys = ['A', 'B', 'C', 'D'];
      shuffle([...q.opzioni]).forEach((opt, i) => {
        const b = document.createElement('button'); b.className = 'tc-opt';
        b.dataset.answer = opt; b.dataset.key = keys[i];
        b.innerHTML = `<span class="tc-key">${keys[i]}</span><span>${esc(opt)}</span>`;
        b.addEventListener('click', () => answerCard(b, opt, q));
        opts.appendChild(b);
      });

      renderPlayersStrip(); updateComboUI(); show('card'); window.scrollTo(0, 0);
      const card3d = document.getElementById('tradingCard');
      if (card3d) {
        card3d.classList.remove('reveal-3d', 'flip-3d', 'wow-glow', 'wow-bad');
        void card3d.offsetWidth;
        card3d.classList.add('reveal-3d');
      }
      timeLeft = saved ? saved.timeLeft : questionTime;
      const fill = document.getElementById('timerFill'); fill.style.transform = `scaleX(${Math.min(1, Math.max(0, timeLeft / questionTime))})`;
      if (saved) document.querySelectorAll('.tc-opt').forEach(b => { if ((saved.hidden || []).includes(b.dataset.answer)) b.classList.add('hidden-opt'); });
      updatePowerButtons();
      timerId = setInterval(() => {
        timeLeft -= 0.1;
        window.Wow?.urgency(timeLeft);
        fill.style.transform = `scaleX(${Math.max(0, timeLeft / questionTime)})`;
        if (timeLeft <= 0) { stopTimer(); handleTimeout(q); }
      }, 100);
      saveGame();
      if (typeof currentIsBot === 'function' && currentIsBot()) botPlayCard(q);
    }

    function showExplain(q) {
      const el = document.getElementById('tcExplain');
      el.textContent = q?.spiegazione || '';
      el.classList.toggle('hidden', !q?.spiegazione);
    }
    function logWrong(q, chosen) {
      const p = players[currentPlayerIdx];
      if (!p || p.isBot) return;
      wrongLog.push({ player: p.name, domanda: q.domanda, data: chosen || 'tempo scaduto',
        giusta: q.risposta_corretta, spiegazione: q.spiegazione || '' });
    }
    function renderRecap() {
      const box = document.getElementById('recapBox');
      box.classList.toggle('hidden', !wrongLog.length);
      document.getElementById('recapTitle').textContent = `Rivedi gli errori (${wrongLog.length})`;
      document.getElementById('recapList').innerHTML = wrongLog.map(w => `
        <div class="recap-item">
          <b>${esc(w.domanda)}</b>
          <span>${esc(w.player)}: ${esc(w.data)}</span>
          <span class="recap-ok">Risposta giusta: ${esc(w.giusta)}</span>
          ${w.spiegazione ? `<small>${esc(w.spiegazione)}</small>` : ''}
        </div>`).join('');
    }
    function updateReportBtn() {
      const on = currentQuestion && reported[currentQuestion.id];
      document.getElementById('reportBtn').textContent = on ? 'Segnalata: annulla' : 'Segnala domanda';
    }
    document.getElementById('reportBtn').addEventListener('click', () => {
      const q = currentQuestion;
      if (!q) return;
      if (reported[q.id]) delete reported[q.id];
      else reported[q.id] = { domanda: q.domanda, risposta: q.risposta_corretta };
      saveReported(); updateReportBtn();
    });
    function renderReported() {
      const ids = Object.keys(reported);
      document.getElementById('reportedTitle').textContent = `Domande segnalate (${ids.length})`;
      document.getElementById('copyReportedBtn').classList.toggle('hidden', !ids.length);
      const list = document.getElementById('reportedList'); list.innerHTML = '';
      ids.forEach(id => {
        const row = document.createElement('div'); row.className = 'custom-item';
        row.innerHTML = `<span>${esc(reported[id].domanda)} <small>(${esc(reported[id].risposta)})</small></span><button class="del-btn">Ripristina</button>`;
        row.querySelector('button').onclick = () => { delete reported[id]; saveReported(); renderReported(); };
        list.appendChild(row);
      });
    }
    document.getElementById('copyReportedBtn').addEventListener('click', async (e) => {
      const text = Object.entries(reported).map(([id, r]) => `${id}: ${r.domanda} (${r.risposta})`).join('\n');
      try { await navigator.clipboard.writeText(text); e.target.textContent = 'Elenco copiato'; }
      catch { prompt('Copia l\'elenco:', text); }
    });
    function setBets(on) {
      betsOn = on;
      try { localStorage.setItem('orbita_bets', on ? 'on' : 'off'); } catch {}
      document.querySelectorAll('#betGrid .rule-btn').forEach(b => b.classList.toggle('active', (b.dataset.bets === 'on') === on));
      document.getElementById('tcBonus').classList.toggle('hidden', !on);
    }
    document.querySelectorAll('#betGrid .rule-btn').forEach(b => b.addEventListener('click', () => setBets(b.dataset.bets === 'on')));
    setBets(betsOn);

    function markCorrectOptions(q) {
      document.querySelectorAll('.tc-opt').forEach(b => {
        b.disabled = true;
        if (b.dataset.answer === q.risposta_corretta) b.classList.add('correct');
      });
    }

    function handleTimeout(q) {
      if (answered) return;
      answered = true;
      markCorrectOptions(q);
      players[currentPlayerIdx].streak = 0;
      if (gameMode === 'board') {
        const cp2 = players[currentPlayerIdx];
        const back = window._boardKind === 'trap' ? 2 : 1;
        cp2.boardPos = ((cp2.boardPos || 0) - back + BOARD_SIZE * 3) % BOARD_SIZE;
        renderBoardTokens();
        window._extraTurn = false;
      }
      stats.wrong++; if (q) recordCatResult(q.categoria, false); saveStats();
      burst('#f59e0b', 22, { spread: 0.6 });
      flashScreen('err'); shakeScreen();
      wowText('⏱ TEMPO!', '#fbbf24');
      sfxWrong(); haptic(30);
      document.getElementById('feedbackBar').style.color = 'var(--err)';
      document.getElementById('feedbackBar').textContent = `Tempo scaduto! Era: ${q.risposta_corretta}`;
      resolveBets(false);
      logWrong(q); showExplain(q);
      document.getElementById('nextTurnBtn').classList.remove('hidden');
      updateComboUI(); saveGame();
      if (typeof botMaybeNext === 'function') botMaybeNext();
    }

    function answerCard(btn, chosen, q) {
      if (answered) return;
      // prevent human answering during pure bot wait... already disabled
      answered = true;
      stopTimer();
      const scene = document.querySelector('.tc-scene');
      if (scene) scene.classList.remove('bot-turn');
      document.querySelectorAll('.tc-opt').forEach(b => b.disabled = true);
      const cardEl = document.getElementById('tradingCard');
      if (cardEl) { cardEl.classList.remove('flip-3d', 'flipping'); void cardEl.offsetWidth; cardEl.classList.add('flip-3d'); }
      const cp = players[currentPlayerIdx], fb = document.getElementById('feedbackBar');
      if (chosen === q.risposta_corretta) {
        btn.classList.add('correct'); cp.streak++;
        const pts = 10 + Math.round(Math.max(0, timeLeft)) + cp.streak * 5;
        cp.score += pts;
        cp.catCorrect = (cp.catCorrect || 0) + 1;
        let isNew = false;
        if (gameMode === 'board') {
          if (window._boardHq) {
            isNew = !cp.earned.has(q.categoria);
            cp.earned.add(q.categoria);
          }
        } else {
          isNew = !cp.earned.has(q.categoria);
          cp.earned.add(q.categoria);
        }
        if (gameMode === 'board' && window._boardHq && isNew && typeof showToast === 'function') {
          showToast('💎 Spicchio conquistato: ' + q.categoria);
        }
        // Board advanced rules
        if (gameMode === 'board') {
          if (window._boardKind === 'boost' && !missingHq(cp, ((cp.boardPos || 0) + 1) % BOARD_SIZE)) {
            cp.boardPos = ((cp.boardPos || 0) + 1) % BOARD_SIZE;
            renderBoardTokens();
            if (typeof showToast === 'function') showToast('🚀 Boost +1 casella!');
          }
          if (window._lastDoubles) {
            window._extraTurn = true;
            if (typeof showToast === 'function') showToast('✨ Risposta ok: turno extra!');
          }
          if (window._boardFinal && cp.earned.size >= 6) {
            // final challenge passed
            window._finalCleared = true; cp.finalOk = true;
            if (typeof showToast === 'function') showToast('👑 Sfida finale superata!');
          }
        }

        unlockedAlbum.add(q.id); saveAlbum();
        stats.correct++; recordCatResult(q.categoria, true); saveStats();
        grantPowerUp(cp);
        if (cp.earned.size >= 6) unlockAch('full_cat');
        const col = CAT_MAP[q.categoria]?.color || '#a855f7';
        const r = btn.getBoundingClientRect();
        if (!isNew) burst(col, 36, { x: r.left + r.width / 2, y: r.top + r.height / 2, spread: .8 });
        window.Wow?.points(btn, pts);
        if (isNew) {
          window.Wow?.wedge(CATS, cp.earned, q.categoria, cp.name);
          setTimeout(() => haptic(40), 750);
        } else if (cp.streak >= 3) window.Wow?.combo(cp.streak);
        flashScreen(isNew ? 'gold' : 'ok');
        const tc = document.getElementById('tradingCard');
        if (tc) { tc.classList.remove('wow-glow'); void tc.offsetWidth; tc.classList.add('wow-glow'); }
        sfxCorrect(); haptic(15);
        fb.style.color = 'var(--ok)';
        fb.textContent = isNew
          ? `${cp.name === 'Tu' ? 'Hai conquistato' : cp.name + ' conquista'} ${q.categoria}! (+${pts} pt)`
          : `Esatto! Carta in Album (+${pts} pt)`;
      } else {
        btn.classList.add('wrong'); cp.streak = 0;
        if (gameMode === 'board') {
          const back = window._boardKind === 'trap' ? 2 : 1;
          cp.boardPos = ((cp.boardPos || 0) - back + BOARD_SIZE * 3) % BOARD_SIZE;
          renderBoardTokens();
          if (typeof showToast === 'function') {
            showToast(window._boardKind === 'trap' ? '⚠️ Trappola: -2 caselle' : '↩️ Indietro di 1');
          }
          window._extraTurn = false;
          window._lastDoubles = false;
        }
        markCorrectOptions(q);
        stats.wrong++; recordCatResult(q.categoria, false); saveStats();
        burst('#ef4444', 28, { spread: 0.75 });
        flashScreen('err'); shakeScreen();
        wowText('✗ OPS!', '#f87171');
        const tcBad = document.getElementById('tradingCard');
        if (tcBad) { tcBad.classList.remove('wow-bad'); void tcBad.offsetWidth; tcBad.classList.add('wow-bad'); }
        sfxWrong(); haptic(40);
        fb.style.color = 'var(--err)';
        fb.textContent = `Sbagliato! Era: ${q.risposta_corretta}`;
      }
      // Bet You Know It: risolvi scommesse
      resolveBets(chosen === q.risposta_corretta);
      if (chosen !== q.risposta_corretta) logWrong(q, chosen);
      showExplain(q);
      renderPlayersStrip(); updateComboUI();
      document.getElementById('nextTurnBtn').classList.remove('hidden');
      flashTabellone();
      saveGame();
      if (typeof botMaybeNext === 'function') botMaybeNext();
    }

    // Power-ups
    document.getElementById('pwr5050').addEventListener('click', () => {
      const cp = players[currentPlayerIdx];
      if (!cp || answered || (cp.pwr.f5050 || 0) <= 0 || !currentQuestion) return;
      cp.pwr.f5050--; unlockAch('power_use'); sfxPower(); haptic(10);
      const wrong = [...document.querySelectorAll('.tc-opt')]
        .filter(b => b.dataset.answer !== currentQuestion.risposta_corretta && !b.classList.contains('hidden-opt'));
      shuffle(wrong).slice(0, 2).forEach(b => b.classList.add('hidden-opt'));
      updatePowerButtons(); saveGame();
    });
    document.getElementById('pwrTime').addEventListener('click', () => {
      const cp = players[currentPlayerIdx];
      if (!cp || answered || (cp.pwr.time || 0) <= 0) return;
      cp.pwr.time--; unlockAch('power_use'); sfxPower();
      timeLeft = Math.min(questionTime + 10, timeLeft + 10);
      document.getElementById('timerFill').style.transform = `scaleX(${Math.min(1, timeLeft / questionTime)})`;
      updatePowerButtons(); saveGame();
    });
    document.getElementById('pwrSkip').addEventListener('click', () => {
      const cp = players[currentPlayerIdx];
      if (!cp || answered || (cp.pwr.skip || 0) <= 0) return;
      cp.pwr.skip--; unlockAch('power_use'); sfxPower();
      answered = true; stopTimer();
      document.querySelectorAll('.tc-opt').forEach(b => b.disabled = true);
      document.getElementById('feedbackBar').style.color = 'var(--muted)';
      document.getElementById('feedbackBar').textContent = 'Carta saltata.';
      showExplain(currentQuestion);
      document.getElementById('nextTurnBtn').classList.remove('hidden');
      updatePowerButtons(); saveGame();
    });

    // Keyboard
    document.addEventListener('keydown', (e) => {
      if (document.getElementById('cardScreen').classList.contains('hidden')) {
        if ((e.code === 'Space' || e.code === 'Enter') && !document.getElementById('nextTurnBtn').classList.contains('hidden')) {
          // ignore outside card
        }
        return;
      }
      if (answered) {
        if (e.code === 'Space' || e.code === 'Enter') {
          e.preventDefault();
          if (currentIsBot && currentIsBot()) return; // bot handles next
          document.getElementById('nextTurnBtn').click();
        }
        return;
      }
      if (typeof currentIsBot === 'function' && currentIsBot()) return;
      if (botThinking) return;
      const map = { KeyA: 'A', KeyB: 'B', KeyC: 'C', KeyD: 'D' };
      const k = map[e.code];
      if (!k) return;
      const btn = document.querySelector(`.tc-opt[data-key="${k}"]:not(.hidden-opt)`);
      if (btn && !btn.disabled) btn.click();
    });

    document.getElementById('nextTurnBtn').addEventListener('click', advanceTurn);
    function advanceTurn() {
      const winner = players.find(p => {
        if (gameMode === 'board') return p.earned.size >= 6 && p.finalOk;
        return progressOf(p) >= winGoal;
      });

      if (winner) {
        celebrateWin(winner);
        inMatch = false; turnToken++; stopMatchTimer();
        stats.games++; saveStats(); if (!winner.isBot) unlockAch('win_game'); clearSave();
        pushHistory({
          ts: Date.now(), winner: winner.name, color: winner.color,
          players: players.length, goal: winGoal, score: winner.score
        });
        window._quickCat = null;
        lastEndSnapshot = {
          winner: winner.name, color: winner.color, goal: winGoal,
          board: [...players].sort((a,b) => b.earned.size - a.earned.size || b.score - a.score)
            .map(p => ({ name: p.name, color: p.color, nuclei: p.earned.size, score: p.score }))
        };
        document.getElementById('endTitle').textContent = winner.name === 'Tu' ? 'Hai vinto!' : `${winner.name} vince!`;
        document.getElementById('endSub').textContent = `Obiettivo ${winGoal} ${goalUnit()} raggiunto.`;
        const lb = document.getElementById('leaderboard'); if (lb) { lb.innerHTML = '';
        lastEndSnapshot.board.forEach((p, i) => {
          const r = document.createElement('div'); r.className = 'lb-row';
          r.innerHTML = `<span>#${i+1} <span style="color:${p.color}">${esc(p.name)}</span></span><span>${p.nuclei}/${winGoal} · ${p.score} pt</span>`;
          lb.appendChild(r);
        }); }
        show('end');
        renderPodium();
        endSortMode = 'nuclei';
        const sortBtn = document.getElementById('endTbSort');
        if (sortBtn) sortBtn.textContent = 'Ordina: Nuclei';
        renderEndTabellone();
      } else {
        currentQuestion = null;
        if (gameMode === 'board' && window._extraTurn) {
          window._extraTurn = false;
          window._lastDoubles = false;
          if (typeof showToast === 'function') showToast('🔁 Turno extra!');
        } else {
          nextMember(players[currentPlayerIdx]);
          currentPlayerIdx = (currentPlayerIdx + 1) % players.length;
          if (gameMode === 'board' && currentPlayerIdx === 0) hqRounds++;
          window._lastDoubles = false;
          window._extraTurn = false;
        }
        renderPlayersStrip(); updateComboUI(); show('wheel');
        setBoardModeUI(gameMode === 'board');
        saveGame();
        maybeAskHq(botMaybeSpin);
      }
    }

    // Share result PNG
    document.getElementById('shareResultBtn').addEventListener('click', () => {
      if (!lastEndSnapshot) return;
      const c = document.createElement('canvas'); c.width = 720; c.height = 900;
      const g = c.getContext('2d');
      const bg = g.createLinearGradient(0, 0, 720, 900);
      bg.addColorStop(0, '#0f172a'); bg.addColorStop(1, '#1e1b4b');
      g.fillStyle = bg; g.fillRect(0, 0, 720, 900);
      g.fillStyle = '#f8fafc'; g.font = 'bold 36px system-ui'; g.textAlign = 'center';
      g.fillText('Orbita Quiz', 360, 70);
      g.fillStyle = lastEndSnapshot.color; g.font = 'bold 42px system-ui';
      g.fillText(lastEndSnapshot.winner + ' vince!', 360, 140);
      g.fillStyle = '#94a3b8'; g.font = '20px system-ui';
      g.fillText(`Obiettivo ${lastEndSnapshot.goal} nuclei`, 360, 180);
      g.textAlign = 'left';
      lastEndSnapshot.board.forEach((p, i) => {
        const y = 260 + i * 70;
        g.fillStyle = 'rgba(255,255,255,0.06)';
        roundRect(g, 60, y - 30, 600, 56, 14); g.fill();
        g.fillStyle = p.color; g.font = 'bold 24px system-ui';
        g.fillText(`#${i+1} ${p.name}`, 80, y + 5);
        g.fillStyle = '#e2e8f0'; g.textAlign = 'right';
        g.fillText(`${p.nuclei} nuclei · ${p.score} pt`, 640, y + 5);
        g.textAlign = 'left';
      });
      g.fillStyle = '#64748b'; g.font = '16px system-ui'; g.textAlign = 'center';
      g.fillText('Vault Powered · Locale', 360, 860);
      c.toBlob(blob => {
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a'); a.href = url; a.download = 'orbita-risultato.png'; a.click();
        URL.revokeObjectURL(url);
      });
    });

    // Illustrazione della carta: soggetto scelto dall'argomento, sfondo dalla categoria
    const ART_TOPICS = [
      [/topolino|\btopo\b/, '🐭'], [/pinocchio|burattino/, '🤥'], [/mitocondri/, '🔋'], [/\bcane\b/, '🐶'], [/gatto/, '🐱'],
      [/leone|simba/, '🦁'], [/ragno|spider/, '🕷️'], [/farfalla|bruco/, '🦋'], [/\brana\b|girino/, '🐸'], [/cavallo/, '🐴'],
      [/pesce|nemo|squalo/, '🐠'], [/pipistrello|batman/, '🦇'], [/biancaneve|cenerentola|principessa|fiaba/, '👸'],
      [/pizza/, '🍕'], [/robot|goldrake/, '🤖'], [/drago/, '🐉'], [/harry potter|mago/, '🧙'], [/star wars|jedi|yoda/, '🌌'],
      [/pokémon|pikachu/, '⚡'], [/simpson/, '🍩'], [/titanic/, '🚢'], [/alien|e\.t\./, '👽'],
      [/oceano|\bmare\b|stretto/, '🌊'], [/fium|lago/, '🏞️'], [/vulcan|etna|vesuvio/, '🌋'], [/montagn|vetta|monte |catena/, '🏔️'],
      [/desert|sahara/, '🏜️'], [/isol|arcipelag/, '🏝️'], [/capital|città|capoluogo/, '🏙️'], [/piramid|egizi|farao|cleopatra/, '🐫'],
      [/cuneiforme|scrittura|geroglif|document|carta/, '📜'], [/roman|colosseo|gladiator|cesare|augusto/, '🏛️'], [/guerra|battaglia/, '⚔️'],
      [/\bre\b|regina|imperator|zar/, '👑'], [/napoleon|rivoluzion|bastiglia/, '🗼'], [/colombo|magellan|navig|vichingh/, '⛵'],
      [/luna|spazio|astronaut|gagarin/, '🚀'], [/pianet|saturno|giove|marte|solare/, '🪐'], [/sole|stella|galassia/, '🌟'],
      [/atom|chimic|element|metallo|gas/, '⚗️'], [/cellul|dna|cromosom|genetic/, '🧬'], [/cuore|sangue/, '🫀'], [/cervello/, '🧠'],
      [/dente|denti/, '🦷'], [/osso|femore|cranio/, '🦴'], [/elettric|pila|lampadin/, '💡'], [/balen|delfino/, '🐋'], [/dinosaur|mammut/, '🦕'],
      [/pinguin/, '🐧'], [/elefant/, '🐘'], [/giraffa/, '🦒'], [/\bape\b|miele/, '🐝'], [/gioconda|dipins|pittor|quadro/, '🖼️'],
      [/scolp|scultor|statua|david/, '🗿'], [/pianoforte|compos|musica|sinfonia|opera/, '🎼'], [/scrisse|scritto|romanzo|poema/, '📖'],
      [/calcio/, '⚽'], [/tennis|wimbledon/, '🎾'], [/basket|canestro/, '🏀'], [/pallavolo/, '🏐'], [/nuot/, '🏊'], [/ciclis|tour|giro/, '🚴'],
      [/formula|ferrari/, '🏎️'], [/golf/, '⛳'], [/olimpi|maratona/, '🏅'], [/film|regista|cinema|oscar/, '🎬'], [/serie/, '📺'],
      [/cartone|manga|anime|fumett/, '💥'], [/videogioc/, '🎮']
    ];
    const ART_FALLBACK = { Geografia: ['🌍', '🧭', '🗺️'], Scienza: ['🔬', '🔭', '🧪'], Storia: ['🏰', '⏳', '🛡️'],
      Arte: ['🎨', '🎭', '✒️'], Sport: ['🏆', '🥇', '🎯'], Intrattenimento: ['🍿', '🎤', '🎪'] };

    function drawCardArt(g, q, color) {
      let seed = [...q.id].reduce((n, ch) => (n * 31 + ch.charCodeAt(0)) >>> 0, 7);
      const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
      const text = (q.domanda + ' ' + q.risposta_corretta).toLowerCase();
      const alt = ART_FALLBACK[q.categoria] || ['❓'];
      const icon = (ART_TOPICS.find(t => t[0].test(text)) || [0, alt[seed % alt.length]])[1];
      g.save();
      roundRect(g, 40, 100, 520, 340, 18); g.clip();
      const bg = g.createLinearGradient(40, 100, 560, 440);
      bg.addColorStop(0, color); bg.addColorStop(1, '#090d16');
      g.fillStyle = bg; g.fillRect(40, 100, 520, 340);
      g.strokeStyle = 'rgba(255,255,255,0.16)'; g.fillStyle = 'rgba(255,255,255,0.13)'; g.lineWidth = 2;
      if (q.categoria === 'Geografia') for (let r = 40; r < 320; r += 38) { g.beginPath(); g.ellipse(300, 270, r, r * 0.55, 0, 0, 7); g.stroke(); }
      else if (q.categoria === 'Storia') for (let x = 60; x < 560; x += 72) { const h = 120 + rnd() * 140; g.fillRect(x, 440 - h, 30, h); g.fillRect(x - 8, 430 - h, 46, 10); }
      else if (q.categoria === 'Sport') for (let k = -6; k < 12; k++) { g.beginPath(); g.moveTo(k * 60, 440); g.lineTo(k * 60 + 260, 100); g.lineWidth = 14; g.stroke(); }
      else for (let k = 0; k < 46; k++) { g.beginPath(); g.arc(40 + rnd() * 520, 100 + rnd() * 340, 2 + rnd() * (q.categoria === 'Arte' ? 30 : 9), 0, 7); g.fill(); }
      const halo = g.createRadialGradient(300, 270, 20, 300, 270, 150);
      halo.addColorStop(0, 'rgba(255,255,255,0.45)'); halo.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = halo; g.fillRect(40, 100, 520, 340);
      g.fillStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.shadowColor = 'rgba(0,0,0,0.55)'; g.shadowBlur = 24; g.shadowOffsetY = 12;
      g.font = '150px system-ui'; g.fillText(icon, 300, 278);
      g.restore();
    }

    function downloadCardPng(q) {
      const ci = CAT_MAP[q.categoria] || CATS[0];
      const c = document.createElement('canvas'); c.width = 600; c.height = 840;
      const g = c.getContext('2d');
      const grd = g.createLinearGradient(0, 0, 600, 840);
      grd.addColorStop(0, '#fde047'); grd.addColorStop(0.33, '#f472b6');
      grd.addColorStop(0.66, '#38bdf8'); grd.addColorStop(1, '#a78bfa');
      g.fillStyle = grd; g.fillRect(0, 0, 600, 840);
      g.fillStyle = '#0f172a'; roundRect(g, 18, 18, 564, 804, 28); g.fill();
      g.fillStyle = ci.color; g.font = 'bold 18px system-ui'; roundRect(g, 40, 44, Math.max(180, g.measureText(q.categoria.toUpperCase()).width + 30), 36, 18); g.fill();
      g.fillStyle = '#fff'; g.font = 'bold 18px system-ui'; g.fillText(q.categoria.toUpperCase(), 55, 68);
      g.fillStyle = '#fde047'; g.font = 'bold 16px system-ui';
      g.fillText((q.difficolta === 'adulti' || q.difficolta === 'esperto') ? '★ ULTRA RARE' : '✦ HOLO EDITION', 360, 68);
      drawCardArt(g, q, ci.color);
      g.textAlign = 'left'; g.fillStyle = '#f8fafc'; g.font = 'bold 28px system-ui';
      wrapText(g, q.domanda, 50, 490, 500, 36);
      g.fillStyle = '#22c55e'; g.font = 'bold 24px system-ui';
      wrapText(g, '✓ ' + q.risposta_corretta, 50, 626, 500, 30);
      g.fillStyle = '#cbd5e1'; g.font = '19px system-ui';
      wrapText(g, q.spiegazione || '', 50, 696, 500, 26);
      g.fillStyle = '#64748b'; g.font = 'bold 14px system-ui';
      g.fillText('Orbita Quiz · #' + q.id.toUpperCase(), 50, 796);
      g.fillText(q.difficolta.toUpperCase(), 450, 796);
      c.toBlob(blob => {
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a'); a.href = url; a.download = `orbita-card-${q.id}.png`; a.click();
        URL.revokeObjectURL(url);
      });
    }
    function roundRect(g, x, y, w, h, r) {
      g.beginPath();
      g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r);
      g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r);
      g.arcTo(x, y, x + w, y, r); g.closePath();
    }
    function wrapText(g, text, x, y, maxW, lineH) {
      const words = text.split(' '); let line = '';
      for (let n = 0; n < words.length; n++) {
        const test = line + words[n] + ' ';
        if (g.measureText(test).width > maxW && n > 0) { g.fillText(line, x, y); line = words[n] + ' '; y += lineH; }
        else line = test;
      }
      g.fillText(line, x, y);
    }

    function renderAlbum() {
      const grid = document.getElementById('albumGrid'); grid.innerHTML = '';
      const filter = document.getElementById('albumFilter').value;
      const all = allQuestions();
      const filtered = filter === 'all' ? all : all.filter(q => q.categoria === filter);
      document.getElementById('albumProgress').textContent = `Sbloccate: ${unlockedAlbum.size} / ${all.length}`;
      filtered.forEach(q => {
        const isUnl = unlockedAlbum.has(q.id);
        const ci = CAT_MAP[q.categoria] || CATS[0];
        const card = document.createElement('div');
        card.className = `mini-card ${isUnl ? 'unlocked' : 'locked'}`;
        card.innerHTML = `
          <div class="mini-card-top"><span style="color:${ci.color}">${ci.short}</span><span>${isUnl ? '★' : '🔒'}</span></div>
          <div style="font-weight:800; line-height:1.25;">${isUnl ? esc(q.domanda) : 'Carta bloccata'}</div>
          <div style="font-size:0.66rem; color:var(--muted);">${esc(q.id.toUpperCase())}</div>
          ${isUnl ? '<div class="mini-card-actions"><button type="button" data-dl="1">⬇ PNG</button></div>' : ''}
        `;
        if (isUnl) card.querySelector('[data-dl]').addEventListener('click', (e) => { e.stopPropagation(); downloadCardPng(q); });
        grid.appendChild(card);
      });
    }
    document.getElementById('albumFilter').addEventListener('change', renderAlbum);

    function renderAch() {
      const grid = document.getElementById('achGrid'); grid.innerHTML = '';
      ACH_DEFS.forEach(a => {
        const on = achievements.has(a.id);
        const el = document.createElement('div');
        el.className = 'ach-card' + (on ? ' unlocked' : '');
        el.innerHTML = `<div class="ach-ico">${a.ico}</div><div class="ach-name">${a.name}</div><div class="ach-desc">${a.desc}</div>`;
        grid.appendChild(el);
      });
    }

    function renderCustomList() {
      const list = document.getElementById('customList'); list.innerHTML = '';
      customQuestions.forEach((q, idx) => {
        const row = document.createElement('div'); row.className = 'custom-item';
        row.innerHTML = `<span><b>[${esc(q.categoria)}]</b> ${esc(q.domanda)}</span><button class="del-btn">Elimina</button>`;
        row.querySelector('.del-btn').addEventListener('click', () => {
          customQuestions.splice(idx, 1); saveCustom(); updateAlbumBadge(); renderCustomList(); updateStatsRow();
        });
        list.appendChild(row);
      });
      if (customQuestions.length >= 5) unlockAch('custom5');
    }

    document.getElementById('addQuestionBtn').addEventListener('click', () => {
      const dom = document.getElementById('edQuestion').value.trim();
      const o1 = document.getElementById('edOpt1').value.trim();
      const o2 = document.getElementById('edOpt2').value.trim();
      const o3 = document.getElementById('edOpt3').value.trim();
      const o4 = document.getElementById('edOpt4').value.trim();
      const fb = document.getElementById('editorFeedback');
      if (!dom || !o1 || !o2 || !o3 || !o4) { fb.style.color = 'var(--err)'; fb.textContent = 'Compila tutto.'; return; }
      customQuestions.push({
        id: `custom_${Date.now()}`, categoria: document.getElementById('edCat').value,
        difficolta: document.getElementById('edDiff').value,
        domanda: dom, opzioni: [o1, o2, o3, o4], risposta_corretta: o1
      });
      saveCustom(); updateAlbumBadge(); renderCustomList(); updateStatsRow();
      ['edQuestion','edOpt1','edOpt2','edOpt3','edOpt4'].forEach(id => document.getElementById(id).value = '');
      fb.style.color = 'var(--ok)'; fb.textContent = 'Domanda salvata!';
    });

    document.getElementById('exportJsonBtn').addEventListener('click', () => {
      const blob = new Blob([JSON.stringify(allQuestions(), null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a'); a.href = url; a.download = 'orbita-quiz-deck.json'; a.click();
      URL.revokeObjectURL(url);
    });

    
    const VALID_CATS = new Set(['Geografia','Storia','Scienza','Arte','Sport','Intrattenimento']);
    const VALID_DIFF = new Set(['bambini','ragazzi','adulti','esperto']);

    function validateQuestion(q, idx) {
      const errors = [];
      if (!q || typeof q !== 'object') return { ok: false, errors: ['non è un oggetto'] };
      const domanda = typeof q.domanda === 'string' ? q.domanda.trim() : '';
      if (domanda.length < 5) errors.push('domanda troppo corta');
      if (domanda.length > 300) errors.push('domanda troppo lunga');
      const opzioni = Array.isArray(q.opzioni)
        ? q.opzioni.map(o => String(o == null ? '' : o).trim()).filter(Boolean)
        : [];
      if (opzioni.length < 2 || opzioni.length > 6) errors.push('opzioni: da 2 a 6');
      if (new Set(opzioni.map(o => o.toLowerCase())).size !== opzioni.length) errors.push('opzioni duplicate');
      const risposta = typeof q.risposta_corretta === 'string' ? q.risposta_corretta.trim() : '';
      if (!risposta) errors.push('manca risposta_corretta');
      else if (!opzioni.includes(risposta)) errors.push('risposta_corretta non tra le opzioni');
      let categoria = typeof q.categoria === 'string' ? q.categoria.trim() : 'Geografia';
      if (!VALID_CATS.has(categoria)) categoria = 'Intrattenimento';
      let difficolta = typeof q.difficolta === 'string' ? q.difficolta.trim() : 'adulti';
      if (!VALID_DIFF.has(difficolta)) difficolta = 'adulti';
      if (errors.length) return { ok: false, errors };
      const idRaw = typeof q.id === 'string' ? q.id.trim() : '';
      return {
        ok: true,
        q: {
          id: idRaw ? idRaw.slice(0, 64) : `imp_${Date.now()}_${idx}`,
          categoria, difficolta, domanda,
          opzioni, risposta_corretta: risposta
        }
      };
    }

    
    function mazzoDownloadBlob(data, filename) {
      const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = filename || 'orbita-mazzo.json';
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1500);
    }

    function updateMazzoMeta() {
      const el = document.getElementById('mazzoMeta');
      if (!el) return;
      const nBase = baseQuestions.length;
      const nCustom = customQuestions.length;
      const nAll = allQuestions().length;
      el.innerHTML = `Mazzo base: <b>${nBase}</b> · Custom: <b>${nCustom}</b> · Totale in gioco: <b>${nAll}</b>`;
      // keep href fresh for base file
      const a = document.getElementById('downloadMazzoBtn');
      if (a) a.setAttribute('download', 'orbita-mazzo-completo-' + nBase + 'q.json');
    }

    async function downloadBaseMazzo(ev) {
      if (ev) ev.preventDefault();
      try {
        // Prefer live file; fallback to in-memory baseQuestions
        let data = baseQuestions;
        try {
          const res = await fetch('./quiz.json', { cache: 'no-store' });
          if (res.ok) data = await res.json();
        } catch (_) {}
        if (!Array.isArray(data) || !data.length) throw new Error('Mazzo vuoto');
        mazzoDownloadBlob(data, 'orbita-mazzo-completo.json');
        if (typeof showToast === 'function') showToast('⬇ Download mazzo: ' + data.length + ' domande');
      } catch (e) {
        if (typeof showToast === 'function') showToast('Errore download mazzo');
      }
    }

    function downloadMergedMazzo() {
      const data = allQuestions();
      mazzoDownloadBlob(data, 'orbita-mazzo-base-e-custom.json');
      if (typeof showToast === 'function') showToast('⬇ ' + data.length + ' domande (base+custom)');
    }

function importQuestions(parsed, mode) {
      if (!Array.isArray(parsed)) throw new Error('Il JSON deve essere un array di domande');
      if (parsed.length > 500) throw new Error('Massimo 500 domande per import');
      const mapped = [];
      let rejected = 0;
      parsed.forEach((raw, i) => {
        const res = validateQuestion(raw, i);
        if (res.ok) mapped.push(res.q); else rejected++;
      });
      if (mode === 'replace') {
        customQuestions = mapped;
        return { total: parsed.length, added: mapped.length, rejected };
      }
      const ids = new Set(customQuestions.map(q => q.id));
      const doms = new Set(customQuestions.map(q => q.domanda.trim().toLowerCase()));
      const fresh = mapped.filter(q => !ids.has(q.id) && !doms.has(q.domanda.trim().toLowerCase()));
      customQuestions = [...customQuestions, ...fresh];
      return { total: parsed.length, added: fresh.length, rejected, skippedDup: mapped.length - fresh.length };
    }


    function handleImport(e, mode) {
      const file = e.target.files[0]; if (!file) return;
      const reader = new FileReader();
      reader.onload = () => {
        try {
          const res = importQuestions(JSON.parse(reader.result), mode);
          saveCustom(); updateAlbumBadge(); renderCustomList(); updateStatsRow();
          document.getElementById('editorFeedback').style.color = 'var(--ok)';
          const rej = res.rejected ? ` · scartate ${res.rejected}` : '';
          document.getElementById('editorFeedback').textContent = mode === 'replace'
            ? `Sostituito: ${res.added} domande${rej}.`
            : `+${res.added} nuove (su ${res.total})${rej}.`;
        } catch (err) {
          document.getElementById('editorFeedback').style.color = 'var(--err)';
          document.getElementById('editorFeedback').textContent = 'Errore: ' + (err && err.message ? err.message : 'JSON non valido');
        }
        e.target.value = '';
      };
      reader.readAsText(file);
    }
    document.getElementById('importJsonInput').addEventListener('change', e => handleImport(e, 'merge'));
    document.getElementById('replaceJsonInput').addEventListener('change', e => handleImport(e, 'replace'));

    document.getElementById('resetCustomBtn').addEventListener('click', () => {
      if (!confirm('Azerare domande custom?')) return;
      customQuestions = []; saveCustom(); updateAlbumBadge(); renderCustomList(); updateStatsRow();
      document.getElementById('editorFeedback').textContent = 'Custom azzerate.';
    });
    document.getElementById('resetAlbumBtn').addEventListener('click', () => {
      if (!confirm('Reset album?')) return;
      unlockedAlbum.clear(); saveAlbum(); renderAlbum();
      document.getElementById('editorFeedback').textContent = 'Album azzerato.';
    });

    document.getElementById('menuFromWheel').addEventListener('click', () => { leaveMatch(); clearSave(); show('step1'); });
    document.getElementById('quitBtn').addEventListener('click', () => {
      if (confirm('Esci? La partita resta salvata.')) { show('step1'); }
    });
    document.getElementById('replayBtn').addEventListener('click', () => show('step1'));


    // Tabellone sort toggle
    const endTbSortBtn = document.getElementById('endTbSort');
    if (endTbSortBtn) {
      endTbSortBtn.addEventListener('click', () => {
        endSortMode = endSortMode === 'nuclei' ? 'score' : 'nuclei';
        endTbSortBtn.textContent = endSortMode === 'nuclei' ? 'Ordina: Nuclei' : 'Ordina: Punti';
        renderEndTabellone();
      });
    }

    // Flash tabellone when score changes (hook via Mutation-free: call after answer)
    const _origAnswerCard = typeof answerCard === 'function' ? answerCard : null;


    // —— History ——
    function loadHistory() {
      try { return JSON.parse(localStorage.getItem('orbita_history') || '[]'); }
      catch { return []; }
    }
    function pushHistory(entry) {
      const h = loadHistory();
      h.unshift(entry);
      localStorage.setItem('orbita_history', JSON.stringify(h.slice(0, 12)));
      renderHistory();
    }
    function renderHistory() {
      const list = document.getElementById('historyList');
      if (!list) return;
      const h = loadHistory();
      if (!h.length) {
        list.innerHTML = '<div class="history-item" style="color:var(--muted)">Nessuna partita ancora</div>';
        return;
      }
      list.innerHTML = '';
      h.forEach(e => {
        const row = document.createElement('div');
        row.className = 'history-item';
        const d = new Date(e.ts);
        const when = d.toLocaleDateString('it-IT', { day: '2-digit', month: 'short' }) + ' ' +
          d.toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit' });
        row.innerHTML = `<div><span class="winner" style="color:${esc(e.color || 'var(--text)')}">${esc(e.winner)}</span>
          <div class="when">${e.players} giocatori · obiettivo ${e.goal}</div></div>
          <div class="when">${when}</div>`;
        list.appendChild(row);
      });
    }

    // —— Quick solo match ——
    function startQuick(key) {
      playerCount = 1;
      players = [{
        name: 'Tu', diff: 'mista', color: PLAYER_COLORS[0],
        score: 0, streak: 0, earned: new Set(),
        pwr: { f5050: 0, time: 0, skip: 0 }, isBot: false, boardPos: 0
      }];
      currentPlayerIdx = 0;
      wrongLog = [];
      questionTime = 25;
      gameMode = 'classic';
      clearSave();
      leaveMatch(); inMatch = true;

      // Packs vs single category
      const packs = ['80s90s', 'cartoni', 'sport'];
      if (packs.includes(key)) {
        activePack = key;
        window._quickCat = null;
        winGoal = 3;
      } else if (key === 'all') {
        activePack = 'all';
        window._quickCat = null;
        winGoal = 6;
      } else {
        activePack = 'all';
        window._quickCat = key; // category force
        winGoal = 3;
      }

      document.querySelectorAll('#packGrid .pack-btn').forEach(b => {
        b.classList.toggle('active', b.dataset.pack === activePack);
      });

      setSoloClass();
      renderPlayersStrip(); updateComboUI(); show('wheel'); saveGame();
      startMatchTimer();
      const n = packQuestions(activePack).length;
      if (typeof showToast === 'function') showToast('Partita rapida · ' + n + ' domande nel pool');
      setTimeout(() => {
        if (!document.getElementById('wheelScreen').classList.contains('hidden')) {
          document.getElementById('spinBtn').click();
        }
      }, 400);
    }

    document.querySelectorAll('.quick-chip').forEach(btn => {
      btn.addEventListener('click', () => startQuick(btn.dataset.quick));
    });

    // Fullscreen tabellone
    document.getElementById('openFsTb')?.addEventListener('click', () => {
      document.getElementById('tabelloneFs').classList.remove('hidden');
      renderTabellone('fsTabelloneBody', { sort: 'nuclei', animate: true });
      renderRaceTrack('fsRaceTrack');
    });
    document.getElementById('closeFsTb')?.addEventListener('click', () => {
      document.getElementById('tabelloneFs').classList.add('hidden');
    });
    document.getElementById('tabelloneFs')?.addEventListener('click', (e) => {
      if (e.target.id === 'tabelloneFs') document.getElementById('tabelloneFs').classList.add('hidden');
    });


    renderHistory();

    // —— Device detection · Install · Update · Cache ——
    const APP_VERSION = '12.18.0';
    const APP_BUILD = 'v' + APP_VERSION;
    function detectDevice() {
      const ua = navigator.userAgent || '';
      const isIOS = /iPad|iPhone|iPod/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
      const isAndroid = /Android/i.test(ua);
      const isMobile = isIOS || isAndroid || /Mobile/i.test(ua);
      const isStandalone = window.matchMedia('(display-mode: standalone)').matches
        || window.navigator.standalone === true
        || document.referrer.includes('android-app://');
      const isTablet = isMobile && Math.min(screen.width, screen.height) >= 600;
      let label = '💻 Desktop';
      let icon = '💻';
      if (isIOS && isTablet) { label = 'iPad'; icon = '📱'; }
      else if (isIOS) { label = 'iPhone'; icon = '📱'; }
      else if (isAndroid && isTablet) { label = 'Android tablet'; icon = '📱'; }
      else if (isAndroid) { label = 'Android'; icon = '📱'; }
      else if (isMobile) { label = 'Mobile'; icon = '📱'; }
      if (isStandalone) label += ' · App installata';
      return { isIOS, isAndroid, isMobile, isTablet, isStandalone, label, icon, ua };
    }

    function renderDevicePill() {
      const d = detectDevice();
      const pill = document.getElementById('devicePill');
      if (pill) pill.textContent = d.icon + ' ' + d.label + ' · ' + APP_BUILD;
      const ios = document.getElementById('iosHint');
      if (ios) ios.classList.toggle('show', d.isIOS && !d.isStandalone);
      document.body.dataset.device = d.isIOS ? 'ios' : d.isAndroid ? 'android' : d.isMobile ? 'mobile' : 'desktop';
      document.body.dataset.installed = d.isStandalone ? '1' : '0';
      return d;
    }

    let deferredPrompt = null;
    let waitingWorker = null;

    function showInstallButtons(show) {
      ['installBtn', 'installBtnTop'].forEach(id => {
        const el = document.getElementById(id);
        if (!el) return;
        el.classList.toggle('hidden', !show);
      });
    }

    async function promptInstall() {
      const d = detectDevice();
      if (d.isIOS) {
        document.getElementById('iosHint')?.classList.add('show');
        if (typeof showToast === 'function') showToast('Su iOS: Condividi → Aggiungi a Home');
        return;
      }
      if (deferredPrompt) {
        deferredPrompt.prompt();
        const choice = await deferredPrompt.userChoice;
        deferredPrompt = null;
        showInstallButtons(false);
        if (choice.outcome === 'accepted' && typeof showToast === 'function') {
          showToast('📲 App in installazione…');
        }
        return;
      }
      if (typeof showToast === 'function') {
        showToast('Installazione non disponibile qui — usa il menu del browser');
      }
    }

    window.addEventListener('beforeinstallprompt', (e) => {
      e.preventDefault();
      deferredPrompt = e;
      const d = detectDevice();
      if (!d.isStandalone) {
        showInstallButtons(true);
        // soft auto-prompt once per session after delay
        if (!sessionStorage.getItem('orbita_install_asked')) {
          sessionStorage.setItem('orbita_install_asked', '1');
          setTimeout(() => {
            if (deferredPrompt && !detectDevice().isStandalone) {
              // show banner style toast instead of forced prompt (browsers block auto prompt)
              if (typeof showToast === 'function') showToast('📲 Puoi installare Orbita Quiz come app');
            }
          }, 2500);
        }
      }
    });
    window.addEventListener('appinstalled', () => {
      deferredPrompt = null;
      showInstallButtons(false);
      renderDevicePill();
    renderCatCountStrip();
      if (typeof showToast === 'function') showToast('✅ App installata su questo dispositivo');
    });

    function showUpdateBanner(show) {
      document.getElementById('updateBanner')?.classList.toggle('show', !!show);
    }

    async function registerSW() {
      if (!('serviceWorker' in navigator)) return null;
      try {
        const reg = await navigator.serviceWorker.register('./sw.js', { updateViaCache: 'none' });
        // already waiting?
        if (reg.waiting) {
          waitingWorker = reg.waiting;
          showUpdateBanner(true);
        }
        reg.addEventListener('updatefound', () => {
          const nw = reg.installing;
          if (!nw) return;
          nw.addEventListener('statechange', () => {
            if (nw.state === 'installed' && navigator.serviceWorker.controller) {
              waitingWorker = reg.waiting || nw;
              showUpdateBanner(true);
              if (typeof showToast === 'function') showToast('🔄 Aggiornamento trovato');
            }
          });
        });
        // periodic update check every 30 min + on focus
        const check = () => reg.update().catch(() => {});
        setInterval(check, 30 * 60 * 1000);
        document.addEventListener('visibilitychange', () => {
          if (document.visibilityState === 'visible') check();
        });
        window.addEventListener('online', check);
        // first check soon
        setTimeout(check, 4000);
        return reg;
      } catch (err) {
        console.warn('SW register failed', err);
        return null;
      }
    }

    function applyUpdate() {
      if (waitingWorker) {
        waitingWorker.postMessage({ type: 'SKIP_WAITING' });
      }
      // reload when new SW takes control
      let refreshing = false;
      navigator.serviceWorker.addEventListener('controllerchange', () => {
        if (refreshing) return;
        refreshing = true;
        location.reload();
      });
      // fallback reload
      setTimeout(() => location.reload(), 800);
    }

    async function clearAllCaches() {
      try {
        if (navigator.serviceWorker.controller) {
          navigator.serviceWorker.controller.postMessage({ type: 'CLEAR_CACHE' });
        }
        const keys = await caches.keys();
        await Promise.all(keys.map((k) => caches.delete(k)));
        if (typeof showToast === 'function') showToast('🧹 Cache pulita — ricarico…');
        setTimeout(() => location.reload(), 600);
      } catch (e) {
        if (typeof showToast === 'function') showToast('Errore pulizia cache');
      }
    }

    async function manualUpdateCheck() {
      if (typeof showToast === 'function') showToast('🔍 Cerco aggiornamenti…');
      if (!('serviceWorker' in navigator)) {
        if (typeof showToast === 'function') showToast('Service Worker non supportato');
        return;
      }
      const reg = await navigator.serviceWorker.getRegistration();
      if (!reg) {
        await document.getElementById('rollDiceBtn')?.addEventListener('click', () => { rollDice(); });
    registerSW();
        if (typeof showToast === 'function') showToast('SW registrato');
        return;
      }
      await reg.update();
      if (reg.waiting) {
        waitingWorker = reg.waiting;
        showUpdateBanner(true);
        if (typeof showToast === 'function') showToast('🔄 Aggiornamento disponibile');
      } else if (typeof showToast === 'function') {
        showToast('✅ Sei già aggiornato (' + APP_BUILD + ')');
      }
    }

    navigator.serviceWorker?.addEventListener('message', (event) => {
      const data = event.data || {};
      if (data.type === 'SW_ACTIVATED') {
        showUpdateBanner(false);
      }
      if (data.type === 'CACHE_CLEARED') {
        if (typeof showToast === 'function') showToast('🧹 Cache ricostruita · ' + (data.version || ''));
      }
      if (data.type === 'SW_VERSION' && typeof showToast === 'function') {
        showToast('Versione SW: ' + data.version);
      }
    });


    document.getElementById('installBtn')?.addEventListener('click', promptInstall);
    document.getElementById('installBtnTop')?.addEventListener('click', promptInstall);
    document.getElementById('checkUpdateBtn')?.addEventListener('click', manualUpdateCheck);
    document.getElementById('clearCacheBtn')?.addEventListener('click', clearAllCaches);
    document.getElementById('resetStatsBtn')?.addEventListener('click', () => { if (confirm('Azzerare tutte le statistiche?')) resetStats(); });
    document.getElementById('downloadMazzoBtn')?.addEventListener('click', downloadBaseMazzo);
    document.getElementById('downloadMazzoHome')?.addEventListener('click', downloadBaseMazzo);
    document.getElementById('downloadMergedBtn')?.addEventListener('click', downloadMergedMazzo);
    document.getElementById('applyUpdateBtn')?.addEventListener('click', applyUpdate);

    renderDevicePill();
    renderCatCountStrip();
    document.getElementById('rollDiceBtn')?.addEventListener('click', () => { rollDice(); });
    registerSW();
    if (typeof renderHistory === 'function') renderHistory();
    checkResumeBanner();
    updateAlbumBadge();
    checkAlbumAch();

/* partita a schermo intero: senza barre del telefono; ☰ richiama i menu */
(() => {
  const full = () => {
    if (!document.fullscreenElement) document.documentElement.requestFullscreen?.({ navigationUI: 'hide' })?.catch(() => {});
  };
  document.addEventListener('click', e => {
    if (e.target.closest('#launchGameBtn, #tpBoard')) full();
    if (e.target.closest('.bars-btn')) document.body.classList.toggle('show-bars');
    else if (e.target.closest('.tabbar')) document.body.classList.remove('show-bars');
  }, true);
  document.addEventListener('pointerup', e => { if (e.target.closest?.('#tpBoard')) full(); }, true);
})();

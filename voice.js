/* Sophia voce: audio diretto tra i telefoni della stanza (WebRTC, tutti con tutti).
   Il server della stanza fa solo da tramite per mettersi d'accordo: l'audio non lo attraversa.
   Tra due persone fa la chiamata quella con il numero di posto più basso. */
(() => {
  const ICON = {
    mic: '<path d="M12 3a3 3 0 0 0-3 3v5a3 3 0 0 0 6 0V6a3 3 0 0 0-3-3z"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3"/>',
    off: '<path d="M9 9v2a3 3 0 0 0 5 2M15 10V6a3 3 0 0 0-6-1M5 11a7 7 0 0 0 11 6M19 11a7 7 0 0 1-.5 3M12 18v3M4 4l16 16"/>',
    exit: '<path d="M6 6l12 12M18 6L6 18"/>',
  };
  const svg = (n) => `<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true">${ICON[n]}</svg>`;
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  function create({ send, people, room, openRoom }) {
    let stream = null, sid = '', servers = null, muted = false, message = '', visible = false, busy = false, dead = false;
    const peers = new Map(); // numero di posto -> collegamento
    const silenced = new Set();

    const bar = document.createElement('div');
    bar.className = 'vc hidden';
    document.body.append(bar);

    const me = () => people().find((p) => p.me);
    const newSid = () => [...crypto.getRandomValues(new Uint8Array(12))].map((b) => (b % 36).toString(36)).join('');

    async function join() {
      if (busy || stream) return;
      busy = true; message = ''; paint();
      try {
        const got = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } });
        if (dead) { got.getTracks().forEach((t) => t.stop()); return; }
        stream = got; muted = false;
        announce();
      } catch (e) {
        message = e?.name === 'NotAllowedError' ? 'Microfono non autorizzato: abilitalo nelle impostazioni del browser.' : 'Microfono non disponibile.';
      }
      busy = false; paint();
    }

    function drop(id) {
      const p = peers.get(id);
      if (!p) return;
      clearTimeout(p.timer);
      p.pc.close(); p.audio.remove(); peers.delete(id);
    }
    const dropAll = () => [...peers.keys()].forEach(drop);

    function leave() {
      dropAll();
      stream?.getTracks().forEach((t) => t.stop());
      stream = null; sid = ''; message = '';
      send({ t: 'voice', sid: '' });
      paint();
    }

    // alla prima entrata e a ogni riconnessione: si riparte puliti
    function announce() {
      if (!stream) return;
      dropAll(); servers = null; sid = newSid();
      send({ t: 'voice', sid });
    }

    function peer(id, theirs) {
      const old = peers.get(id);
      if (old?.sid === theirs) return old;
      drop(id);
      const pc = new RTCPeerConnection({ iceServers: servers });
      const audio = document.createElement('audio');
      audio.autoplay = true; audio.playsInline = true; audio.muted = silenced.has(id);
      document.body.append(audio);
      const p = { pc, audio, sid: theirs, pending: [], queue: Promise.resolve(), tries: 0, timer: null };
      peers.set(id, p);
      stream.getTracks().forEach((t) => pc.addTrack(t, stream));
      const signal = (data) => send({ t: 'rtc', to: id, data: { ...data, from: sid, to: theirs } });
      p.signal = signal;
      pc.onicecandidate = (e) => { if (e.candidate) signal({ ice: e.candidate }); };
      pc.ontrack = (e) => {
        audio.srcObject = e.streams[0];
        audio.play().catch(() => { message = 'Tocca qui per sentire gli altri'; paint(); });
      };
      pc.onconnectionstatechange = () => {
        if (pc.connectionState === 'failed' && me()?.id < id && p.tries++ < 2) offer(p, true);
        paint();
      };
      return p;
    }

    function offer(p, iceRestart = false) {
      p.queue = p.queue.then(async () => {
        await p.pc.setLocalDescription(await p.pc.createOffer({ iceRestart }));
        p.signal({ sdp: p.pc.localDescription });
      }).catch((e) => console.warn('[voce] offerta', e));
    }

    // allinea i collegamenti a chi è in voce adesso
    function sync(list) {
      if (!stream || !servers) return paint();
      const mine = me();
      const wanted = new Map(list.filter((p) => !p.me && p.online && p.voice).map((p) => [p.id, p.voice]));
      for (const [id, p] of peers) if (wanted.get(id) !== p.sid) drop(id);
      for (const [id, theirs] of wanted) {
        if (peers.has(id)) continue;
        const p = peer(id, theirs);
        if (mine && mine.id < id) offer(p);
      }
      paint();
    }

    function signal(from, d) {
      if (!stream || !servers || !d || d.to !== sid) return;
      const p = peer(from, d.from);
      p.queue = p.queue.then(async () => {
        if (d.sdp) {
          await p.pc.setRemoteDescription(d.sdp);
          for (const c of p.pending.splice(0)) await p.pc.addIceCandidate(c);
          if (d.sdp.type === 'offer') {
            await p.pc.setLocalDescription(await p.pc.createAnswer());
            p.signal({ sdp: p.pc.localDescription });
          }
        } else if (d.ice) {
          if (p.pc.remoteDescription) await p.pc.addIceCandidate(d.ice);
          else p.pending.push(d.ice);
        }
      }).catch((e) => console.warn('[voce] segnale', e));
    }

    function setServers(list) { servers = list; sync(people()); }

    function paint(show = visible) {
      visible = show;
      bar.classList.toggle('hidden', !show);
      document.body.classList.toggle('vc-on', show);
      if (!show) return;
      const chips = people().filter((p) => !p.me && p.online && p.voice).map((p) => {
        const state = peers.get(p.id)?.pc.connectionState;
        const bad = stream && state !== 'connected';
        const label = `${p.name}: ${silenced.has(p.id) ? 'silenziato' : bad ? (state === 'failed' ? 'non raggiungibile' : 'in collegamento') : 'tocca per silenziare'}`;
        return `<button type="button" class="vc-who ${silenced.has(p.id) ? 'silenced' : ''} ${bad ? 'bad' : ''}" data-vc="who" data-id="${p.id}" title="${esc(label)}" aria-label="${esc(label)}">
          <img src="img/avatars/a${(p.look?.a ?? 0) + 1}.svg" alt=""><small>${state === 'failed' ? 'errore' : esc(p.name)}</small></button>`;
      }).join('');
      const code = room?.() || '';
      const html = `${code ? `<button type="button" class="vc-btn vc-room" data-vc="room" aria-label="Apri la stanza">${esc(code)}</button>` : ''}${message ? `<button type="button" class="vc-msg" data-vc="play">${esc(message)}</button>` : ''}
        ${stream
          ? `<button type="button" class="vc-btn ${muted ? 'muted' : 'live'}" data-vc="mute" aria-pressed="${muted}" aria-label="${muted ? 'Riattiva il microfono' : 'Spegni il microfono'}">${svg(muted ? 'off' : 'mic')}</button>${chips}
             <button type="button" class="vc-btn" data-vc="leave" aria-label="Esci dalla voce">${svg('exit')}</button>`
          : `${chips}<button type="button" class="vc-btn join" data-vc="join" ${busy ? 'disabled' : ''}>${svg('mic')}<span>Parla</span></button>`}`;
      // si riscrive solo se cambia, altrimenti si perdono i tocchi
      if (bar.dataset.html !== html) { bar.dataset.html = html; bar.innerHTML = html; }
      talking();
      place();
    }

    // sopra il menu in basso, quando c'è
    function place() {
      const nav = document.getElementById('tabPlay')?.closest('nav');
      const h = nav && !document.querySelector('.ol:not(.hidden)') ? nav.getBoundingClientRect().height : 0;
      bar.style.setProperty('--vc-nav', h + 'px');
    }

    // cerchio acceso su chi sta parlando
    function talking() {
      for (const [id, p] of peers) {
        const level = p.pc.getReceivers()[0]?.getSynchronizationSources?.()[0]?.audioLevel || 0;
        bar.querySelector(`.vc-who[data-id="${id}"]`)?.classList.toggle('talk', level > 0.02);
      }
    }
    const meter = setInterval(() => { talking(); place(); }, 250);

    bar.addEventListener('click', (e) => {
      const b = e.target.closest('[data-vc]');
      if (!b) return;
      const a = b.dataset.vc;
      if (a === 'room') openRoom?.();
      else if (a === 'join') join();
      else if (a === 'leave') leave();
      else if (a === 'mute') { muted = !muted; stream?.getAudioTracks().forEach((t) => { t.enabled = !muted; }); paint(); }
      else if (a === 'play') { message = ''; peers.forEach((p) => p.audio.play().catch(() => {})); paint(); }
      else if (a === 'who') {
        const id = Number(b.dataset.id);
        silenced.has(id) ? silenced.delete(id) : silenced.add(id);
        const p = peers.get(id);
        if (p) p.audio.muted = silenced.has(id);
        paint();
      }
    });

    function destroy() {
      dead = true;
      clearInterval(meter);
      dropAll();
      stream?.getTracks().forEach((t) => t.stop());
      stream = null;
      bar.remove();
      document.body.classList.remove('vc-on');
    }

    return { announce, sync, signal, setServers, paint, destroy };
  }

  window.SophiaVoice = { create };
})();

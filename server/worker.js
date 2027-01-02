// Sophia online: una stanza = un Durable Object che fa solo da tramite.
// Il telefono dell'host tiene le regole; gli ospiti mandano le mosse e ricevono la vista.
import { DurableObject } from 'cloudflare:workers';

const MAX_GUESTS = 5;
const TTL = 8 * 3600 * 1000;
// quante scelte ci sono: colori, pedine (vedi online.js)
const LOOKS = { c: 32, k: 64 }; // margine: nuovi colori e pedine non richiedono di ripubblicare
// foto: solo un JPEG piccolo, già ridotto dal telefono
const PHOTO = /^data:image\/jpeg;base64,[A-Za-z0-9+/=]{100,16000}$/;
const STUN = [{ urls: 'stun:stun.cloudflare.com:3478' }];

// primo valore libero per ogni scelta, rispettando quelle degli altri
function pickLook(wanted, old, others) {
  const out = {};
  for (const [key, n] of Object.entries(LOOKS)) {
    const taken = new Set(others.filter(Boolean).map((l) => l[key]));
    const w = wanted?.[key];
    if (Number.isInteger(w) && w >= 0 && w < n && !taken.has(w)) out[key] = w;
    else if (old) out[key] = old[key];
    else out[key] = [...Array(n).keys()].find((v) => !taken.has(v)) ?? 0;
  }
  return out;
}
const clean = (s) => String(s || '').replace(/[<>&"'\x60*+\u0000-\u001f]/g, '').trim().slice(0, 18);

export class Room extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('ping', 'pong'));
  }

  async fetch(req) {
    const q = new URL(req.url).searchParams;
    const role = q.get('role') === 'host' ? 'host' : 'guest';
    const pid = (q.get('pid') || '').slice(0, 64);
    const [client, server] = Object.values(new WebSocketPair());
    const reply = () => new Response(null, { status: 101, webSocket: client });
    const refuse = (error) => {
      server.accept();
      server.send(JSON.stringify({ t: 'error', error }));
      server.close(4000, error);
      return reply();
    };
    if (pid.length < 16) return refuse('Richiesta non valida');

    const host = await this.ctx.storage.get('host');
    const members = (await this.ctx.storage.get('members')) || {};
    if (role === 'host') {
      if (host && host !== pid) return refuse('Codice già in uso');
      await this.ctx.storage.put('host', pid);
      const others = Object.values(members).map((m) => m.look);
      const look = pickLook(null, await this.ctx.storage.get('hostLook'), others);
      await this.ctx.storage.put({ hostLook: look, hostName: clean(q.get('name')) || 'Ospite' });
    } else {
      if (!host) return refuse('Stanza inesistente');
      if (!members[pid]) {
        if (Object.keys(members).length >= MAX_GUESTS) return refuse('Stanza piena');
        // id = numero pubblico del posto; nome sempre diverso dagli altri
        const all = Object.values(members);
        let id = 1;
        while (all.some((m) => m.id === id)) id++;
        let name = clean(q.get('name')) || 'Ospite';
        if (all.some((m) => m.name === name)) name = name.slice(0, 16) + ' ' + (id + 1);
        const look = pickLook(null, null, [await this.ctx.storage.get('hostLook'), ...all.map((m) => m.look)]);
        members[pid] = { id, name, look };
        await this.ctx.storage.put('members', members);
      }
    }

    for (const old of this.ctx.getWebSockets(pid)) {
      old.serializeAttachment({ gone: true });
      old.close(4001, 'sostituito');
    }
    this.ctx.acceptWebSocket(server, [pid]);
    server.serializeAttachment({ role, pid });
    await this.ctx.storage.setAlarm(Date.now() + TTL);
    await this.roster();
    this.send(server, { t: 'photos', photos: await this.photos() });
    return reply();
  }

  live(skip) {
    return this.ctx.getWebSockets().filter((ws) => ws !== skip && !ws.deserializeAttachment()?.gone);
  }

  send(ws, msg) {
    try { ws.send(JSON.stringify(msg)); } catch (_) {}
  }

  async roster(skip) {
    const members = (await this.ctx.storage.get('members')) || {};
    const socks = this.live(skip);
    const online = new Set(socks.map((ws) => ws.deserializeAttachment().pid));
    const hostOnline = socks.some((ws) => ws.deserializeAttachment().role === 'host');
    const voice = new Map(socks.map((ws) => { const a = ws.deserializeAttachment(); return [a.pid, a.voice || '']; }));
    const hostPid = await this.ctx.storage.get('host');
    const host = {
      id: 0, name: (await this.ctx.storage.get('hostName')) || 'Ospite', online: hostOnline,
      look: await this.ctx.storage.get('hostLook'), voice: voice.get(hostPid) || '',
    };
    for (const ws of socks) {
      const me = ws.deserializeAttachment();
      // i pid sono le "chiavi" dei posti: li vede solo l'host
      const players = Object.entries(members).map(([pid, { id, name, look }]) => ({
        id, name, look, voice: voice.get(pid) || '', online: online.has(pid), ...(me.role === 'host' ? { pid } : { me: pid === me.pid }),
      }));
      this.send(ws, { t: 'roster', players, hostOnline, host });
    }
  }

  async webSocketMessage(ws, data) {
    const me = ws.deserializeAttachment();
    if (!me || me.gone || typeof data !== 'string' || data.length > 40000) return; // 40k: la vista dell'host; il resto è più piccolo
    let msg;
    try { msg = JSON.parse(data); } catch (_) { return; }
    if (msg.t === 'photo') return this.setPhoto(me, msg.data);
    if (msg.t === 'look' && data.length < 200) return this.setLook(me, msg.look);
    if (msg.t === 'voice' && data.length < 200) return this.setVoice(ws, me, msg.sid);
    if (msg.t === 'rtc' && data.length < 20000) return this.signal(me, msg);
    if (msg.t === 'react' && data.length < 100) return this.react(ws, me, msg.i);
    if (msg.t === 'chat' && data.length < 600) return this.chat(ws, me, msg.text);
    const socks = this.live();
    if (msg.t === 'leave' && me.role === 'guest') {
      // libera posto, colore e pedina
      const members = (await this.ctx.storage.get('members')) || {};
      if (members[me.pid]) await this.ctx.storage.delete('photo:' + members[me.pid].id);
      delete members[me.pid];
      await this.ctx.storage.put('members', members);
      ws.serializeAttachment({ gone: true });
      ws.close(1000, 'uscito');
      await this.sendPhotos();
      return this.roster(ws);
    }
    if (me.role === 'host') {
      if (msg.t === 'view') {
        for (const s of socks) if (s !== ws) this.send(s, { t: 'view', view: msg.view });
      } else if (msg.t === 'close') {
        for (const s of socks) if (s !== ws) { this.send(s, { t: 'error', error: 'La stanza è stata chiusa' }); s.close(4000, 'chiusa'); }
        ws.serializeAttachment({ gone: true });
        ws.close(4000, 'chiusa');
        await this.ctx.storage.deleteAll();
      }
    } else if (msg.t === 'act' && data.length < 600) {
      for (const s of socks) {
        if (s.deserializeAttachment().role === 'host') this.send(s, { t: 'act', pid: me.pid, act: msg.act });
      }
    }
  }

  // foto per numero di posto, a parte: la lista dei presenti viaggia spesso e resta leggera
  async photos() {
    const all = await this.ctx.storage.list({ prefix: 'photo:' });
    return Object.fromEntries([...all].map(([k, v]) => [k.slice(6), v]));
  }

  async sendPhotos() {
    const photos = await this.photos();
    for (const s of this.live()) this.send(s, { t: 'photos', photos });
  }

  async setPhoto(me, data) {
    const members = (await this.ctx.storage.get('members')) || {};
    const id = me.role === 'host' ? 0 : members[me.pid]?.id;
    if (id === undefined) return;
    const key = 'photo:' + id;
    if (PHOTO.test(data)) {
      if ((await this.ctx.storage.get(key)) === data) return;
      await this.ctx.storage.put(key, data);
    } else if (data !== '' || !(await this.ctx.storage.delete(key))) return;
    await this.sendPhotos();
  }

  async setLook(me, wanted) {
    const members = (await this.ctx.storage.get('members')) || {};
    const hostLook = await this.ctx.storage.get('hostLook');
    const others = Object.entries(members).filter(([pid]) => pid !== me.pid).map(([, m]) => m.look);
    if (me.role === 'host') {
      await this.ctx.storage.put('hostLook', pickLook(wanted, hostLook, others));
    } else if (members[me.pid]) {
      members[me.pid].look = pickLook(wanted, members[me.pid].look, [hostLook, ...others]);
      await this.ctx.storage.put('members', members);
    }
    await this.roster();
  }

  // sid vuoto = fuori dalla voce. L'audio non passa da qui: va da telefono a telefono.
  async setVoice(ws, me, sid) {
    const voice = /^[a-z0-9]{8,16}$/.test(sid) ? sid : '';
    ws.serializeAttachment({ ...me, voice });
    if (voice) this.send(ws, { t: 'ice', iceServers: await this.iceServers() });
    await this.roster();
  }

  // TURN facoltativo: senza i due segreti resta solo STUN
  async iceServers() {
    const { TURN_KEY_ID: id, TURN_KEY_API_TOKEN: token } = this.env;
    if (!id || !token) return STUN;
    try {
      const res = await fetch(`https://rtc.live.cloudflare.com/v1/turn/keys/${id}/credentials/generate-ice-servers`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ ttl: TTL / 1000 }),
      });
      if (res.ok) return (await res.json()).iceServers;
      console.error('TURN', res.status);
    } catch (e) { console.error('TURN', e); }
    return STUN;
  }

  // reazione rapida a tutti, al massimo una ogni secondo e mezzo a testa
  async react(ws, me, i) {
    if (!Number.isInteger(i) || i < 0 || i > 39 || Date.now() - (me.reacted || 0) < 1500) return;
    const members = (await this.ctx.storage.get('members')) || {};
    const from = me.role === 'host' ? 0 : members[me.pid]?.id;
    if (from === undefined) return;
    ws.serializeAttachment({ ...me, reacted: Date.now() });
    for (const s of this.live()) this.send(s, { t: 'react', from, i });
  }

  // messaggio di chat a tutti, non salvato
  async chat(ws, me, text) {
    const body = String(text || '').replace(/[\u0000-\u001f]/g, ' ').trim().slice(0, 200);
    if (!body || Date.now() - (me.chatted || 0) < 700) return;
    const members = (await this.ctx.storage.get('members')) || {};
    const from = me.role === 'host' ? 0 : members[me.pid]?.id;
    if (from === undefined) return;
    ws.serializeAttachment({ ...ws.deserializeAttachment(), chatted: Date.now() });
    for (const s of this.live()) this.send(s, { t: 'chat', from, text: body });
  }

  async signal(me, msg) {
    const members = (await this.ctx.storage.get('members')) || {};
    const idOf = (a) => (a.role === 'host' ? 0 : members[a.pid]?.id);
    const from = idOf(me);
    if (from === undefined) return;
    const to = this.live().find((s) => idOf(s.deserializeAttachment()) === msg.to);
    if (to) this.send(to, { t: 'rtc', from, data: msg.data });
  }

  async webSocketClose(ws) {
    try { ws.close(1000, 'ciao'); } catch (_) {}
    if (!ws.deserializeAttachment()?.gone) await this.roster(ws);
  }

  async webSocketError(ws) {
    await this.webSocketClose(ws);
  }

  async alarm() {
    for (const ws of this.ctx.getWebSockets()) ws.close(4000, 'scaduta');
    await this.ctx.storage.deleteAll();
  }
}

export default {
  async fetch(req, env) {
    const url = new URL(req.url);
    const code = (url.searchParams.get('room') || '').toUpperCase();
    if (url.pathname !== '/ws') return new Response('sophia-online');
    if (req.headers.get('Upgrade') !== 'websocket' || !/^[A-Z2-9]{5}$/.test(code)) {
      return new Response('Richiesta non valida', { status: 400 });
    }
    return env.ROOMS.get(env.ROOMS.idFromName(code)).fetch(req);
  },
};

// Sophia online: una stanza = un Durable Object che fa solo da tramite.
// Il telefono dell'host tiene le regole; gli ospiti mandano le mosse e ricevono la vista.
import { DurableObject } from 'cloudflare:workers';

const MAX_GUESTS = 5;
const TTL = 8 * 3600 * 1000;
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
        members[pid] = { id, name };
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
    for (const ws of socks) {
      const me = ws.deserializeAttachment();
      // i pid sono le "chiavi" dei posti: li vede solo l'host
      const players = Object.entries(members).map(([pid, { id, name }]) => ({
        id, name, online: online.has(pid), ...(me.role === 'host' ? { pid } : { me: pid === me.pid }),
      }));
      this.send(ws, { t: 'roster', players, hostOnline });
    }
  }

  async webSocketMessage(ws, data) {
    const me = ws.deserializeAttachment();
    if (!me || me.gone || typeof data !== 'string' || data.length > 40000) return;
    let msg;
    try { msg = JSON.parse(data); } catch (_) { return; }
    const socks = this.live();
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

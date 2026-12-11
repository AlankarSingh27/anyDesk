import { randomBytes, randomUUID } from 'node:crypto';
import { createServer } from 'node:http';
import express from 'express';
import { WebSocketServer, WebSocket } from 'ws';
import { DeviceStore, hashToken } from './devices.js';
import type { ClientMessage, ErrorCode, ServerMessage } from '../../shared/protocol.js';

const PORT = Number(process.env.PORT ?? 8080);

interface Connection {
  ws: WebSocket;
  deviceId: string;
  name: string;
}

interface Session {
  id: string;
  from: string;
  to: string;
}

const store = await DeviceStore.create();
const connections = new Map<string, Connection>();
const sessions = new Map<string, Session>();
const alive = new WeakSet<WebSocket>();

function send(ws: WebSocket, message: ServerMessage): void {
  if (ws.readyState === WebSocket.OPEN) {
    ws.send(JSON.stringify(message));
  }
}

function peerOf(session: Session, deviceId: string): string {
  return session.from === deviceId ? session.to : session.from;
}

function participates(session: Session, deviceId: string): boolean {
  return session.from === deviceId || session.to === deviceId;
}

function isBusy(deviceId: string): boolean {
  for (const session of sessions.values()) {
    if (participates(session, deviceId)) {
      return true;
    }
  }
  return false;
}

function release(deviceId: string, ws: WebSocket): void {
  const current = connections.get(deviceId);
  if (current && current.ws === ws) {
    connections.delete(deviceId);
  }

  for (const session of [...sessions.values()]) {
    if (!participates(session, deviceId)) {
      continue;
    }
    const peer = connections.get(peerOf(session, deviceId));
    if (peer) {
      send(peer.ws, { t: 'ended', sessionId: session.id });
    }
    sessions.delete(session.id);
  }
}

const app = express();

app.get('/api/health', (_req, res) => {
  res.json({ ok: true, online: connections.size, sessions: sessions.size });
});

app.get('/api/devices/:id', async (req, res) => {
  const record = await store.find(req.params.id);
  if (!record) {
    res.status(404).json({ error: 'not-found' });
    return;
  }
  res.json({ id: record.id, name: record.name, online: connections.has(record.id) });
});

const server = createServer(app);
const wss = new WebSocketServer({ server, path: '/ws' });

wss.on('connection', (ws) => {
  let deviceId: string | null = null;
  alive.add(ws);

  const fail = (code: ErrorCode, message: string): void => {
    send(ws, { t: 'error', code, message });
  };

  const handle = async (raw: string): Promise<void> => {
    let msg: ClientMessage;
    try {
      msg = JSON.parse(raw) as ClientMessage;
    } catch {
      fail('bad-message', 'Malformed JSON');
      return;
    }

    if (msg.t === 'register') {
      const requested = msg.deviceId;
      let record = requested ? await store.find(requested) : null;
      if (record && record.tokenHash !== hashToken(msg.token ?? '')) {
        fail('auth', 'Invalid device token');
        return;
      }

      let token = msg.token ?? '';
      if (!record) {
        const id = requested ?? (await store.generateId());
        if (connections.has(id)) {
          fail('busy', 'Device id is already in use');
          return;
        }
        token = randomBytes(24).toString('hex');
        record = await store.create(id, hashToken(token), msg.name);
      } else {
        await store.touch(record.id, msg.name);
      }

      const existing = connections.get(record.id);
      if (existing && existing.ws !== ws) {
        existing.ws.close(4000, 'Replaced by a newer connection');
      }

      deviceId = record.id;
      connections.set(record.id, { ws, deviceId: record.id, name: msg.name });
      send(ws, { t: 'registered', deviceId: record.id, token, name: msg.name });
      return;
    }

    if (!deviceId) {
      fail('auth', 'Register before starting a session');
      return;
    }

    switch (msg.t) {
      case 'connect': {
        if (!/^\d{9}$/.test(msg.targetId)) {
          fail('not-found', 'Unknown device id');
          return;
        }
        if (msg.targetId === deviceId) {
          fail('bad-message', 'Cannot connect to yourself');
          return;
        }
        const target = connections.get(msg.targetId);
        if (!target) {
          fail('offline', 'Device is offline');
          return;
        }
        if (isBusy(deviceId) || isBusy(msg.targetId)) {
          fail('busy', 'Device is already in a session');
          return;
        }

        const session: Session = { id: randomUUID(), from: deviceId, to: msg.targetId };
        sessions.set(session.id, session);
        const self = connections.get(deviceId);
        send(target.ws, {
          t: 'incoming',
          sessionId: session.id,
          fromId: deviceId,
          fromName: self?.name ?? deviceId,
        });
        return;
      }

      case 'auth':
      case 'challenge':
      case 'signal': {
        const session = sessions.get(msg.sessionId);
        if (!session || !participates(session, deviceId)) {
          fail('unknown-session', 'No such session');
          return;
        }
        const peer = connections.get(peerOf(session, deviceId));
        if (!peer) {
          return;
        }
        if (msg.t === 'auth') {
          send(peer.ws, { t: 'auth', sessionId: msg.sessionId, proof: msg.proof });
        } else if (msg.t === 'challenge') {
          send(peer.ws, { t: 'challenge', sessionId: msg.sessionId, nonce: msg.nonce });
        } else {
          send(peer.ws, { t: 'signal', sessionId: msg.sessionId, data: msg.data });
        }
        return;
      }

      case 'accept': {
        const session = sessions.get(msg.sessionId);
        if (!session || session.to !== deviceId) {
          fail('unknown-session', 'No such session');
          return;
        }
        const client = connections.get(session.from);
        const host = connections.get(session.to);
        if (client && host) {
          send(client.ws, {
            t: 'accepted',
            sessionId: session.id,
            peerId: session.to,
            peerName: host.name,
          });
        }
        return;
      }

      case 'decline': {
        const session = sessions.get(msg.sessionId);
        if (!session || session.to !== deviceId) {
          fail('unknown-session', 'No such session');
          return;
        }
        const client = connections.get(session.from);
        if (client) {
          send(client.ws, { t: 'declined', sessionId: session.id, reason: msg.reason });
        }
        sessions.delete(session.id);
        return;
      }

      case 'end': {
        const session = sessions.get(msg.sessionId);
        if (!session || !participates(session, deviceId)) {
          return;
        }
        const peer = connections.get(peerOf(session, deviceId));
        if (peer) {
          send(peer.ws, { t: 'ended', sessionId: session.id });
        }
        sessions.delete(session.id);
        return;
      }

      default:
        fail('bad-message', 'Unsupported message');
    }
  };

  ws.on('message', (raw) => {
    void handle(raw.toString()).catch((error: unknown) => {
      console.error('[ws] handler failed', error);
      fail('bad-message', 'Message could not be processed');
    });
  });

  ws.on('pong', () => {
    alive.add(ws);
  });

  ws.on('close', () => {
    if (deviceId) {
      release(deviceId, ws);
    }
  });
});

const heartbeat = setInterval(() => {
  for (const ws of wss.clients) {
    if (!alive.has(ws)) {
      ws.terminate();
      continue;
    }
    alive.delete(ws);
    ws.ping();
  }
}, 30_000);

wss.on('close', () => {
  clearInterval(heartbeat);
});

server.listen(PORT, () => {
  console.log(`[server] listening on http://localhost:${PORT} (websocket path /ws)`);
});

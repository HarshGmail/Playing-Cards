import type { IncomingMessage, Server } from 'node:http';
import type { Duplex } from 'node:stream';
import { WebSocket, WebSocketServer } from 'ws';
import { verifyJwt } from '@/lib/auth/jwt';
import { logger } from '@/lib/logger';
import { subscribeToChanges } from './bus';
import {
  parseClientFrame,
  REALTIME_PATH,
  roomKeyForChange,
  roomKeyForSubscription,
  roomOfFrame,
  serverFrameFor,
  type RealtimeChange,
} from './protocol';
import { KEEPALIVE_INTERVAL_MS } from './policy';
import { RoomRegistry } from './rooms';
import { authorizeMatchSubscription } from './subscriptionAccess';

const AUTH_COOKIE_NAME = 'auth';

export type UpgradeHandler = (request: IncomingMessage, socket: Duplex, head: Buffer) => unknown;

export interface RealtimeServer {
  close: () => void;
}

interface RealtimeSocket extends WebSocket {
  userId: string;
  isAlive: boolean;
}

export function attachRealtimeServer(
  server: Server,
  handleOtherUpgrades: UpgradeHandler
): RealtimeServer {
  const sockets = new WebSocketServer({ noServer: true });
  const rooms = new RoomRegistry<RealtimeSocket>();

  const routeUpgrade = (request: IncomingMessage, socket: Duplex, head: Buffer) => {
    if (pathnameOf(request) === REALTIME_PATH) {
      acceptRealtimeUpgrade(request, socket, head).catch((err) => {
        logger.warn('Realtime upgrade failed', {
          message: err instanceof Error ? err.message : String(err),
        });
        refuse(socket, 500, 'Internal Server Error');
      });
      return;
    }
    Promise.resolve(handleOtherUpgrades(request, socket, head)).catch(() => socket.destroy());
  };

  server.on('upgrade', routeUpgrade);
  const restoreUpgradeEmitter = ownUpgradeEvents(server, routeUpgrade);

  const acceptRealtimeUpgrade = async (request: IncomingMessage, socket: Duplex, head: Buffer) => {
    const userId = await authenticatedUserId(request);
    if (!userId) return refuse(socket, 401, 'Unauthorized');
    if (!isSameOrigin(request)) return refuse(socket, 403, 'Forbidden');
    sockets.handleUpgrade(request, socket, head, (ws) => {
      const realtime = ws as RealtimeSocket;
      realtime.userId = userId;
      realtime.isAlive = true;
      sockets.emit('connection', realtime, request);
    });
  };

  const handleClientMessage = async (socket: RealtimeSocket, raw: string) => {
    const frame = parseClientFrame(raw);
    if (!frame) return;
    const room = roomOfFrame(frame);
    const roomKey = roomKeyForSubscription(room, socket.userId);
    if (frame.type === 'unsubscribe') {
      rooms.leave(roomKey, socket);
      return;
    }
    if (room.kind === 'match' && !(await authorizeMatchSubscription(room.matchId, socket.userId))) {
      return;
    }
    if (socket.readyState !== WebSocket.OPEN) return;
    rooms.join(roomKey, socket);
  };

  sockets.on('connection', (socket: RealtimeSocket) => {
    socket.on('message', (data) => {
      handleClientMessage(socket, data.toString()).catch((err) => {
        logger.warn('Realtime subscribe failed', {
          message: err instanceof Error ? err.message : String(err),
        });
      });
    });
    socket.on('pong', () => {
      socket.isAlive = true;
    });
    socket.on('close', () => rooms.leaveAll(socket));
    socket.on('error', (err) => {
      logger.warn('Realtime socket error', { message: err.message });
    });
  });

  const broadcast = (change: RealtimeChange) => {
    const payload = JSON.stringify(serverFrameFor(change));
    for (const socket of rooms.members(roomKeyForChange(change))) {
      if (socket.readyState === WebSocket.OPEN) socket.send(payload);
    }
  };

  const unsubscribe = subscribeToChanges(broadcast);

  const keepalive = setInterval(() => {
    for (const socket of sockets.clients as Set<RealtimeSocket>) {
      if (socket.readyState !== WebSocket.OPEN) continue;
      if (!socket.isAlive) {
        socket.terminate();
        continue;
      }
      socket.isAlive = false;
      socket.ping();
    }
  }, KEEPALIVE_INTERVAL_MS);

  return {
    close() {
      clearInterval(keepalive);
      unsubscribe();
      restoreUpgradeEmitter();
      server.off('upgrade', routeUpgrade);
      for (const socket of sockets.clients) socket.terminate();
      sockets.close();
    },
  };
}

function ownUpgradeEvents(
  server: Server,
  routeUpgrade: (request: IncomingMessage, socket: Duplex, head: Buffer) => void
): () => void {
  const originalEmit: Server['emit'] = server.emit;
  const emitOwningUpgrades = (eventName: string | symbol, ...args: unknown[]): boolean => {
    if (eventName !== 'upgrade') return Reflect.apply(originalEmit, server, [eventName, ...args]);
    routeUpgrade(args[0] as IncomingMessage, args[1] as Duplex, args[2] as Buffer);
    return true;
  };
  server.emit = emitOwningUpgrades as Server['emit'];
  return () => {
    server.emit = originalEmit;
  };
}

function pathnameOf(request: IncomingMessage): string {
  return new URL(request.url ?? '/', 'http://localhost').pathname;
}

async function authenticatedUserId(request: IncomingMessage): Promise<string | null> {
  const token = cookieValue(request.headers.cookie, AUTH_COOKIE_NAME);
  if (!token) return null;
  const payload = await verifyJwt(token);
  return payload?.userId ?? null;
}

function cookieValue(header: string | undefined, name: string): string | null {
  const prefix = `${name}=`;
  const pair = header
    ?.split(';')
    .map((part) => part.trim())
    .find((part) => part.startsWith(prefix));
  return pair ? pair.slice(prefix.length) : null;
}

function isSameOrigin(request: IncomingMessage): boolean {
  const origin = request.headers.origin;
  if (!origin) return true;
  try {
    return new URL(origin).host === request.headers.host;
  } catch {
    return false;
  }
}

function refuse(socket: Duplex, status: number, reason: string): void {
  socket.write(`HTTP/1.1 ${status} ${reason}\r\nConnection: close\r\n\r\n`);
  socket.destroy();
}

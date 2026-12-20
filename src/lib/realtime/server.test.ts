import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import type { Duplex } from 'node:stream';
import { SignJWT } from 'jose';
import WebSocket from 'ws';
import { afterAll, beforeAll, afterEach, describe, expect, it } from 'vitest';
import type { RealtimeServer } from './server';

const TEST_SECRET = 'realtime-test-secret-value-that-is-long-enough';
const USER_ID = '66a1b2c3d4e5f60718293a4b';
const OTHER_USER_ID = '77b2c3d4e5f60718293a4b5c';

type Publish = typeof import('./bus').publishUserChange;

let httpServer: Server;
let realtime: RealtimeServer;
let url: string;
let publishUserChange: Publish;
const openSockets: WebSocket[] = [];

async function tokenFor(userId: string): Promise<string> {
  return new SignJWT({ userId, email: 'player@example.com', username: 'player' })
    .setProtectedHeader({ alg: 'HS256' })
    .setIssuedAt()
    .setExpirationTime('5m')
    .sign(new TextEncoder().encode(TEST_SECRET));
}

function connect(headers: Record<string, string> = {}): Promise<WebSocket> {
  const socket = new WebSocket(url, { headers });
  openSockets.push(socket);
  return new Promise((resolve, reject) => {
    socket.once('open', () => resolve(socket));
    socket.once('error', reject);
  });
}

function refusalStatus(headers: Record<string, string>): Promise<number> {
  const socket = new WebSocket(url, { headers });
  openSockets.push(socket);
  return new Promise((resolve) => {
    socket.once('unexpected-response', (_request, response) => resolve(response.statusCode ?? 0));
    socket.once('error', () => undefined);
  });
}

function nextMessage(socket: WebSocket): Promise<string> {
  return new Promise((resolve) => {
    socket.once('message', (data) => resolve(data.toString()));
  });
}

function settle(): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, 100));
}

beforeAll(async () => {
  process.env.JWT_SECRET = TEST_SECRET;
  process.env.MONGODB_URI ??= 'mongodb://127.0.0.1:1/playing-cards-test';
  const { attachRealtimeServer } = await import('./server');
  ({ publishUserChange } = await import('./bus'));
  httpServer = createServer((_request, response) => response.end());
  const fallbackUpgrade = (_request: unknown, socket: Duplex) => socket.destroy();
  realtime = attachRealtimeServer(httpServer, fallbackUpgrade);
  await new Promise<void>((resolve) => httpServer.listen(0, '127.0.0.1', resolve));
  const { port } = httpServer.address() as AddressInfo;
  url = `ws://127.0.0.1:${port}/ws`;
});

afterEach(() => {
  for (const socket of openSockets.splice(0)) socket.terminate();
});

afterAll(async () => {
  realtime.close();
  await new Promise<void>((resolve) => httpServer.close(() => resolve()));
});

describe('realtime server', () => {
  it('refuses an upgrade without a session cookie', async () => {
    await expect(refusalStatus({})).resolves.toBe(401);
  });

  it('refuses an upgrade with a forged session cookie', async () => {
    await expect(refusalStatus({ cookie: 'auth=not-a-real-token' })).resolves.toBe(401);
  });

  it('refuses an upgrade from another origin', async () => {
    const cookie = `auth=${await tokenFor(USER_ID)}`;
    await expect(
      refusalStatus({ cookie, origin: 'https://attacker.example', host: '127.0.0.1' })
    ).resolves.toBe(403);
  });

  it('delivers a user change only to that user as an invalidation frame', async () => {
    const socket = await connect({ cookie: `auth=${await tokenFor(USER_ID)}` });
    socket.send(JSON.stringify({ type: 'subscribe', channel: 'me' }));
    await settle();

    const received = nextMessage(socket);
    publishUserChange(OTHER_USER_ID, ['invites']);
    publishUserChange(USER_ID, ['notifications']);

    expect(JSON.parse(await received)).toEqual({
      type: 'changed',
      channel: 'me',
      topics: ['notifications'],
    });
  });

  it('stops delivering a me channel after unsubscribe', async () => {
    const socket = await connect({ cookie: `auth=${await tokenFor(USER_ID)}` });
    socket.send(JSON.stringify({ type: 'subscribe', channel: 'me' }));
    await settle();
    socket.send(JSON.stringify({ type: 'unsubscribe', channel: 'me' }));
    await settle();

    const messages: string[] = [];
    socket.on('message', (data) => messages.push(data.toString()));
    publishUserChange(USER_ID, ['notifications']);
    await settle();

    expect(messages).toEqual([]);
  });
});

import { createServer } from 'node:http';
import next from 'next';
import { attachRealtimeServer } from './src/lib/realtime/server.ts';

const port = Number(process.env.PORT) || 3000;
const app = next({ dev: false, dir: import.meta.dirname });
const handle = app.getRequestHandler();
const handleUpgrade = app.getUpgradeHandler();

await app.prepare();

const server = createServer((request, response) => handle(request, response));
const realtime = attachRealtimeServer(server, handleUpgrade);

server.listen(port, () => {
  console.log(`Playing Cards listening on port ${port}`);
});

const SHUTDOWN_GRACE_MS = 5_000;

function shutdown() {
  realtime.close();
  server.close(() => process.exit(0));
  server.closeIdleConnections();
  setTimeout(() => process.exit(0), SHUTDOWN_GRACE_MS);
}

process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);

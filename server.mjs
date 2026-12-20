import { createServer } from 'node:http';
import next from 'next';

const port = Number(process.env.PORT) || 3000;
const app = next({ dev: false, dir: import.meta.dirname });
const handle = app.getRequestHandler();

await app.prepare();

createServer((request, response) => handle(request, response)).listen(port, () => {
  console.log(`Playing Cards listening on port ${port}`);
});

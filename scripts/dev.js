import http from 'node:http';
import { createServer } from 'vite';
import { api } from '../server/api.js';
const port = Number(process.env.PORT || 4173);
const vite = await createServer({ server: { middlewareMode: true }, appType: 'spa' });
http
  .createServer((req, res) =>
    req.url.startsWith('/api/') ? api(req, res) : vite.middlewares(req, res),
  )
  .listen(port, '127.0.0.1', () => console.log('EventProof on http://127.0.0.1:' + port));

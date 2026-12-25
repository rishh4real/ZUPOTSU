import chatHandler from './api/chat.mjs';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';

const rootDir = fileURLToPath(new URL('.', import.meta.url));
try {
  const env = await readFile(join(rootDir, '.env'), 'utf8');
  for (const line of env.split(/\r?\n/)) {
    const match = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$/);
    if (match && !process.env[match[1]]) process.env[match[1]] = match[2].replace(/^['\"]|['\"]$/g, '');
  }
} catch { /* .env is optional in production, where secrets are supplied by the host. */ }

const port = Number(process.env.PORT || 4175);
const publicDir = join(rootDir, 'dist');
const mime = { '.html':'text/html; charset=utf-8', '.js':'text/javascript; charset=utf-8', '.mjs':'text/javascript; charset=utf-8', '.css':'text/css; charset=utf-8', '.png':'image/png', '.webp':'image/webp', '.jpg':'image/jpeg', '.jpeg':'image/jpeg', '.svg':'image/svg+xml', '.ico':'image/x-icon' };
const localCors = { 'Access-Control-Allow-Origin':'http://localhost:4174', 'Access-Control-Allow-Headers':'Content-Type', 'Access-Control-Allow-Methods':'POST, OPTIONS' };
const send = (res, status, body, headers={}) => { res.writeHead(status, { 'Content-Type':'application/json; charset=utf-8', ...localCors, ...headers }); res.end(JSON.stringify(body)); };
createServer(async (req, res) => {
  if (req.url === '/api/chat') {
    if (req.headers.origin === localCors['Access-Control-Allow-Origin']) {
      for (const [name, value] of Object.entries(localCors)) res.setHeader(name, value);
      delete req.headers.origin;
    }
    if (req.method === 'OPTIONS') { res.writeHead(204); return res.end(); }
    if (req.method === 'POST') {
      try {
        const chunks = [];
        let size = 0;
        for await (const chunk of req) {
          size += chunk.length;
          if (size > 256 * 1024) return send(res, 413, { error: 'Chat request is too large.' });
          chunks.push(chunk);
        }
        req.body = Buffer.concat(chunks).toString('utf8');
      } catch {
        return send(res, 400, { error: 'Could not read the chat request.' });
      }
    }
    return chatHandler(req, res);
  }
  try {
    const cleanPath = req.url === '/' ? '/ai.html' : decodeURIComponent(req.url.split('?')[0]);
    const filePath = normalize(join(publicDir, cleanPath));
    if (!filePath.startsWith(publicDir)) throw new Error('invalid path');
    const file = await readFile(filePath); res.writeHead(200, { 'Content-Type':mime[extname(filePath)] || 'application/octet-stream' }); res.end(file);
  } catch { res.writeHead(404); res.end('Not found'); }
}).listen(port, () => console.log(`Zupotsu AI running at http://localhost:${port}`));

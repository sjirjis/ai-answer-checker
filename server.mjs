// Serves the static files in public/ on this PC. Nothing runs on a server: the whole demo runs in the browser.
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const PORT = Number(process.env.PORT) || 4410;
const root = fileURLToPath(new URL('./public', import.meta.url));
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8' };

createServer(async (req, res) => {
  try {
    const path = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    const file = normalize(join(root, path === '/' ? 'index.html' : path));
    const data = file.startsWith(root + sep) ? await readFile(file).catch(() => null) : null;
    if (!data) return res.writeHead(404).end('Not found');
    res.writeHead(200, { 'Content-Type': TYPES[extname(file)] || 'text/plain', 'Cache-Control': 'no-cache' }).end(data);
  } catch {
    res.writeHead(400).end('Bad request');
  }
}).listen(PORT, '127.0.0.1', () => console.log(`Answer checker demo: http://localhost:${PORT}`));

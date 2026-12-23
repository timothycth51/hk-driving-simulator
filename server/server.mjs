/**
 * Zero-dependency Node.js local development server & CORS-free Live Data Proxy.
 * Serves web/ static assets and proxies allow-listed Hong Kong gov & map endpoints
 * with strict no-cache / no-store headers to guarantee fresh data on every search.
 */

import http from 'node:http';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const WEB_DIR = path.resolve(__dirname, '..', 'web');
const PORT = Number(process.env.PORT || 3080);

const ALLOWED_PROXY_HOSTS = new Set([
  'www.td.gov.hk',
  'api.data.gov.hk',
  'static.data.gov.hk',
  'geodata.gov.hk',
  'router.project-osrm.org',
  'nominatim.openstreetmap.org',
  'overpass-api.de',
  'www.googleapis.com',
  'generativelanguage.googleapis.com'
]);

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon'
};

async function handleProxy(req, res, urlObj) {
  const targetStr = urlObj.searchParams.get('url');
  if (!targetStr) {
    res.writeHead(400, { 'Content-Type': 'application/json; charset=utf-8' });
    res.end(JSON.stringify({ error: 'Missing url parameter' }));
    return;
  }

  let target;
  try {
    target = new URL(targetStr);
  } catch {
    res.writeHead(400, { 'Content-Type': 'application/json; charset=utf-8' });
    res.end(JSON.stringify({ error: 'Invalid target URL' }));
    return;
  }

  if (target.protocol !== 'https:' || !ALLOWED_PROXY_HOSTS.has(target.hostname)) {
    res.writeHead(403, { 'Content-Type': 'application/json; charset=utf-8' });
    res.end(JSON.stringify({ error: `Host not allowed: ${target.hostname}` }));
    return;
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 7500);
  try {
    const upstream = await fetch(target.toString(), {
      method: 'GET',
      cache: 'no-store',
      headers: {
        'Cache-Control': 'no-cache, no-store',
        'User-Agent': 'HK-DriveSim/1.0'
      },
      signal: controller.signal
    });
    const buf = Buffer.from(await upstream.arrayBuffer());
    res.writeHead(upstream.status, {
      'Content-Type': upstream.headers.get('content-type') || 'text/plain; charset=utf-8',
      'Cache-Control': 'no-store, no-cache, must-revalidate',
      'Access-Control-Allow-Origin': '*'
    });
    res.end(buf);
  } catch (err) {
    res.writeHead(502, {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store'
    });
    res.end(JSON.stringify({ error: 'Upstream unavailable', detail: String(err.message || err) }));
  } finally {
    clearTimeout(timer);
  }
}

async function serveStatic(res, reqPath) {
  const normalized = reqPath === '/' ? '/index.html' : reqPath;
  const fullPath = path.resolve(WEB_DIR, `.${normalized}`);
  if (!fullPath.startsWith(WEB_DIR)) {
    res.writeHead(403);
    res.end('Forbidden');
    return;
  }

  try {
    const data = await fs.readFile(fullPath);
    const ext = path.extname(fullPath).toLowerCase();
    res.writeHead(200, {
      'Content-Type': MIME_TYPES[ext] || 'application/octet-stream',
      'Cache-Control': 'no-cache'
    });
    res.end(data);
  } catch {
    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Not Found');
  }
}

const server = http.createServer(async (req, res) => {
  const urlObj = new URL(req.url || '/', `http://localhost:${PORT}`);
  if (urlObj.pathname === '/api/health') {
    res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
    res.end(JSON.stringify({ ok: true, service: 'hk-drivesim', timestamp: new Date().toISOString() }));
    return;
  }
  if (urlObj.pathname === '/api/proxy') {
    await handleProxy(req, res, urlObj);
    return;
  }
  await serveStatic(res, urlObj.pathname);
});

server.listen(PORT, '127.0.0.1', () => {
  console.log(`HK DriveSim Web Server running at http://127.0.0.1:${PORT}`);
});

import { readFileSync, statSync } from 'node:fs';
import { join, extname, normalize } from 'node:path';
import {
  currentUser,
  handleSignup,
  handleLogin,
  handleLogout,
  handleForgot,
  handleReset,
  readJson
} from './auth.js';
import { getStore, saveStore } from './db.js';

const PUBLIC = join(import.meta.dir, 'public');
const PORT = Number(process.env.PORT || 3000);
const HOST = process.env.HOST || '127.0.0.1';

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
  '.txt': 'text/plain; charset=utf-8',
  '.webmanifest': 'application/manifest+json'
};

const SECURITY_HEADERS = {
  'x-content-type-options': 'nosniff',
  'x-frame-options': 'DENY',
  'referrer-policy': 'same-origin'
};

const indexTemplate = readFileSync(join(PUBLIC, 'index.html'), 'utf8');

function html(body, status, headers) {
  return new Response(body, {
    status: status || 200,
    headers: Object.assign(
      { 'content-type': MIME['.html'], 'cache-control': 'no-store' },
      SECURITY_HEADERS,
      headers || {}
    )
  });
}

function redirect(to) {
  return new Response(null, { status: 302, headers: Object.assign({ location: to }, SECURITY_HEADERS) });
}

function json(body, status, headers) {
  return new Response(JSON.stringify(body), {
    status: status || 200,
    headers: Object.assign(
      { 'content-type': MIME['.json'], 'cache-control': 'no-store' },
      SECURITY_HEADERS,
      headers || {}
    )
  });
}

function bootJson(value) {
  return JSON.stringify(value).replace(/</g, '\\u003c').replace(/\u2028|\u2029/g, '');
}

function appPage(user) {
  const store = getStore(user.id);
  const boot =
    '<script>window.__CM_USER__=' +
    bootJson({ email: user.email, name: user.name }) +
    ';window.__CM_VERSION__=' +
    store.version +
    ';window.__CM_DATA__=' +
    bootJson(store.data) +
    ';</script>';
  return indexTemplate
    .replace('</head>', boot + '\n</head>')
    .replace('</body>', '<script src="saas.js"></script>\n</body>');
}

/* --- login throttling --- */
const attempts = new Map();
const WINDOW = 10 * 60 * 1000;
const MAX_TRIES = 12;

function tooManyAttempts(ip) {
  const rec = attempts.get(ip);
  if (!rec) return false;
  if (Date.now() - rec.at > WINDOW) {
    attempts.delete(ip);
    return false;
  }
  return rec.count >= MAX_TRIES;
}

const resetAsked = new Map();
const RESET_WINDOW = 15 * 60 * 1000;
const RESET_MAX = 5;

// At most 5 reset emails per IP in 15 minutes.
function resetTooOften(ip) {
  const rec = resetAsked.get(ip);
  if (!rec) return false;
  if (Date.now() - rec.at > RESET_WINDOW) {
    resetAsked.delete(ip);
    return false;
  }
  return rec.count >= RESET_MAX;
}

function noteResetAsked(ip) {
  const rec = resetAsked.get(ip) || { at: Date.now(), count: 0 };
  if (Date.now() - rec.at > RESET_WINDOW) {
    rec.at = Date.now();
    rec.count = 0;
  }
  rec.count++;
  resetAsked.set(ip, rec);
}

function noteAttempt(ip, failed) {
  const rec = attempts.get(ip) || { at: Date.now(), count: 0 };
  if (Date.now() - rec.at > WINDOW) {
    rec.at = Date.now();
    rec.count = 0;
  }
  if (failed) rec.count++;
  attempts.set(ip, rec);
}

async function api(req, pathname) {
  const ip = req.headers.get('x-forwarded-for') || 'local';

  if (pathname === '/api/auth/signup' && req.method === 'POST') {
    if (tooManyAttempts(ip)) return json({ error: 'Too many tries. Wait 10 minutes.' }, 429);
    const res = await handleSignup(req);
    noteAttempt(ip, res.status >= 400);
    return res;
  }

  if (pathname === '/api/auth/login' && req.method === 'POST') {
    if (tooManyAttempts(ip)) return json({ error: 'Too many tries. Wait 10 minutes.' }, 429);
    const res = await handleLogin(req);
    noteAttempt(ip, res.status >= 400);
    return res;
  }

  if (pathname === '/api/auth/forgot' && req.method === 'POST') {
    if (resetTooOften(ip)) return json({ ok: true });
    noteResetAsked(ip);
    return handleForgot(req);
  }

  if (pathname === '/api/auth/reset' && req.method === 'POST') {
    return handleReset(req);
  }

  if (pathname === '/api/auth/logout' && req.method === 'POST') {
    return handleLogout(req);
  }

  const user = currentUser(req);

  if (pathname === '/api/me' && req.method === 'GET') {
    if (!user) return json({ error: 'Not signed in.' }, 401);
    return json({ user: { email: user.email, name: user.name } });
  }

  if (pathname === '/api/data') {
    if (!user) return json({ error: 'Not signed in.' }, 401);
    if (req.method === 'GET') {
      const store = getStore(user.id);
      return json({ data: store.data, updatedAt: store.updatedAt, version: store.version });
    }
    if (req.method === 'PUT') {
      let body;
      try {
        body = await readJson(req);
      } catch (e) {
        return json({ error: 'That data is too large or not valid.' }, 400);
      }
      const data = body && body.data;
      if (!data || typeof data !== 'object' || !Array.isArray(data.items)) {
        return json({ error: 'Bad data.' }, 400);
      }
      if (data.items.length > 20000) return json({ error: 'Too many cheques.' }, 400);
      const baseVersion = Number(body.baseVersion);
      if (!Number.isInteger(baseVersion) || baseVersion < 0) {
        return json({ error: 'Send the version of the copy you have.' }, 400);
      }
      const result = saveStore(user.id, data, baseVersion);
      if (!result.ok) {
        return json(
          {
            conflict: true,
            error: 'Another device saved newer changes.',
            version: result.version,
            updatedAt: result.updatedAt,
            data: result.data
          },
          409
        );
      }
      return json({ ok: true, version: result.version, updatedAt: result.updatedAt });
    }
    return json({ error: 'Method not allowed.' }, 405);
  }

  return json({ error: 'Not found.' }, 404);
}

function serveFile(pathname) {
  const rel = pathname === '/' ? 'index.html' : pathname.replace(/^\/+/, '');
  if (rel.indexOf('..') !== -1) return null;
  const file = normalize(join(PUBLIC, rel));
  if (!file.startsWith(PUBLIC)) return null;
  try {
    if (!statSync(file).isFile()) return null;
  } catch (e) {
    return null;
  }
  const type = MIME[extname(file).toLowerCase()] || 'application/octet-stream';
  const cache = rel.endsWith('.html') || rel === 'saas.js' ? 'no-store' : 'public, max-age=300';
  return new Response(Bun.file(file), {
    headers: Object.assign({ 'content-type': type, 'cache-control': cache }, SECURITY_HEADERS)
  });
}

const server = Bun.serve({
  port: PORT,
  hostname: HOST,
  async fetch(req) {
    const url = new URL(req.url);
    const pathname = url.pathname;

    if (pathname.startsWith('/api/')) {
      try {
        return await api(req, pathname);
      } catch (e) {
        console.error('api error', e);
        return json({ error: 'Something went wrong.' }, 500);
      }
    }

    if (pathname === '/login.html') {
      if (currentUser(req)) return redirect('/');
      return serveFile(pathname) || new Response('Not found', { status: 404 });
    }

    if (pathname === '/') {
      const user = currentUser(req);
      if (!user) return redirect('/login.html');
      return html(appPage(user));
    }

    if (req.method !== 'GET' && req.method !== 'HEAD') {
      return new Response('Method not allowed', { status: 405 });
    }

    if (pathname === '/favicon.ico') return new Response(null, { status: 204 });

    const res = serveFile(pathname);
    if (res) return res;
    return new Response('Not found', { status: 404, headers: SECURITY_HEADERS });
  }
});

console.log('Cheque Manager web app on http://' + HOST + ':' + server.port);

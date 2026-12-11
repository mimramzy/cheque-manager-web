import {
  createUser,
  findUserByEmail,
  createSession,
  userForSession,
  endSession
} from './db.js';

export const COOKIE = 'cm_session';

export function parseCookies(req) {
  const out = {};
  const raw = req.headers.get('cookie') || '';
  raw.split(';').forEach((part) => {
    const i = part.indexOf('=');
    if (i > 0) out[part.slice(0, i).trim()] = decodeURIComponent(part.slice(i + 1).trim());
  });
  return out;
}

export function sessionToken(req) {
  return parseCookies(req)[COOKIE] || '';
}

export function currentUser(req) {
  return userForSession(sessionToken(req));
}

function cookieHeader(req, token, maxAge) {
  const secure =
    new URL(req.url).protocol === 'https:' || req.headers.get('x-forwarded-proto') === 'https';
  return (
    COOKIE +
    '=' +
    token +
    '; Path=/; HttpOnly; SameSite=Lax; Max-Age=' +
    maxAge +
    (secure ? '; Secure' : '')
  );
}

export function startSession(req, user) {
  const token = createSession(user.id);
  return cookieHeader(req, token, 30 * 86400);
}

export function clearSession(req) {
  endSession(sessionToken(req));
  return cookieHeader(req, '', 0);
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export function normaliseEmail(raw) {
  const email = String(raw || '').trim().toLowerCase();
  return EMAIL_RE.test(email) && email.length <= 190 ? email : '';
}

export async function readJson(req) {
  const text = await req.text();
  if (text.length > 4000000) throw new Error('too large');
  try {
    return JSON.parse(text);
  } catch (e) {
    throw new Error('bad json');
  }
}

function json(body, status, headers) {
  return new Response(JSON.stringify(body), {
    status: status || 200,
    headers: Object.assign(
      { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' },
      headers || {}
    )
  });
}

export async function handleSignup(req) {
  let body;
  try {
    body = await readJson(req);
  } catch (e) {
    return json({ error: 'Enter valid details.' }, 400);
  }
  const email = normaliseEmail(body.email);
  const password = String(body.password || '');
  const name = String(body.name || '').trim().slice(0, 80);
  if (!email) return json({ error: 'Enter a valid email address.' }, 400);
  if (password.length < 8) return json({ error: 'Use a password of 8 characters or more.' }, 400);
  if (password.length > 200) return json({ error: 'That password is too long.' }, 400);
  if (findUserByEmail(email)) {
    return json({ error: 'An account with this email already exists. Log in instead.' }, 409);
  }
  const hash = await Bun.password.hash(password);
  let user;
  try {
    user = createUser(email, name, hash);
  } catch (e) {
    return json({ error: 'An account with this email already exists. Log in instead.' }, 409);
  }
  return json(
    { ok: true, user: { email: user.email, name: user.name } },
    201,
    { 'set-cookie': startSession(req, user) }
  );
}

export async function handleLogin(req) {
  let body;
  try {
    body = await readJson(req);
  } catch (e) {
    return json({ error: 'Enter valid details.' }, 400);
  }
  const email = normaliseEmail(body.email);
  const password = String(body.password || '');
  if (!email || !password) return json({ error: 'Enter your email and password.' }, 400);
  const user = findUserByEmail(email);
  const ok = user ? await Bun.password.verify(password, user.pass_hash) : false;
  if (!ok) return json({ error: 'Wrong email or password.' }, 401);
  return json(
    { ok: true, user: { email: user.email, name: user.name } },
    200,
    { 'set-cookie': startSession(req, user) }
  );
}

export function handleLogout(req) {
  return json({ ok: true }, 200, { 'set-cookie': clearSession(req) });
}

import { createHash, randomBytes } from 'node:crypto';
import { sendPasswordResetEmail } from './mailer.js';
import {
  createUser,
  findUserByEmail,
  createSession,
  userForSession,
  endSession,
  savePasswordReset,
  findPasswordReset,
  markPasswordResetUsed,
  clearPasswordResets,
  updatePassword,
  deleteSessionsForUser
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

const RESET_MINUTES = 60;

function resetBaseUrl(req) {
  const configured = (process.env.PUBLIC_URL || '').trim().replace(/\/+$/, '');
  if (configured) return configured;
  const url = new URL(req.url);
  const proto = (req.headers.get('x-forwarded-proto') || url.protocol.replace(':', '')).split(',')[0].trim();
  const host = req.headers.get('x-forwarded-host') || req.headers.get('host') || url.host;
  return proto + '://' + host;
}

function hashToken(token) {
  return createHash('sha256').update(token).digest('hex');
}

// Always answers the same way, so the page cannot be used to find out which
// emails have an account.
export async function handleForgot(req) {
  let body;
  try {
    body = await readJson(req);
  } catch (e) {
    return json({ error: 'Enter valid details.' }, 400);
  }
  const email = normaliseEmail(body.email);
  if (!email) return json({ error: 'Enter a valid email address.' }, 400);

  const user = findUserByEmail(email);
  if (user) {
    const token = randomBytes(32).toString('hex');
    const expiresAt = Date.now() + RESET_MINUTES * 60000;
    savePasswordReset(hashToken(token), user.id, expiresAt);
    const link = resetBaseUrl(req) + '/reset-password.html?token=' + token;
    try {
      await sendPasswordResetEmail(user.email, link);
    } catch (e) {
      console.error('[mail] Could not send the reset email:', e.message);
    }
  }
  return json({ ok: true });
}

export async function handleReset(req) {
  let body;
  try {
    body = await readJson(req);
  } catch (e) {
    return json({ error: 'Enter valid details.' }, 400);
  }
  const token = String(body.token || '').trim();
  const password = String(body.password || '');

  if (!/^[a-f0-9]{64}$/.test(token)) {
    return json({ error: 'This link is not valid. Ask for a new one.' }, 400);
  }
  if (password.length < 8) return json({ error: 'Use a password of 8 characters or more.' }, 400);
  if (password.length > 200) return json({ error: 'That password is too long.' }, 400);

  const row = findPasswordReset(hashToken(token));
  if (!row || row.used_at || row.expires_at < Date.now()) {
    return json({ error: 'This link has expired. Ask for a new one.' }, 400);
  }

  const passHash = await Bun.password.hash(password);
  updatePassword(row.user_id, passHash);
  markPasswordResetUsed(row.token_hash);
  clearPasswordResets(row.user_id);
  // A reset signs the account out everywhere else.
  deleteSessionsForUser(row.user_id);
  return json({ ok: true });
}

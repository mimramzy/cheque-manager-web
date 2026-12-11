# Cheque Manager (web)

A small SaaS web app for tracking issued and received cheques. Users create an
account and their cheques are kept per account on the server, so the same list
opens on any device they sign in on.

## Run it

You need [Bun](https://bun.sh) (1.1 or newer).

```bash
cd web
bun server.js
```

The app starts on <http://127.0.0.1:3000>. Set `PORT` or `HOST` to change that.

The database is SQLite at `web/data/app.db`. It is created on first start and
is not in git.

## Accounts

- Sign up with name, email and password (8 characters or more).
- Passwords are hashed with Argon2id (`Bun.password`), never stored as text.
- Sessions last 30 days and use an HttpOnly, SameSite=Lax cookie.
- Each account has its own cheque list. One account cannot read another.

## API

| Method | Path | Purpose |
| --- | --- | --- |
| POST | `/api/auth/signup` | Create an account and log in |
| POST | `/api/auth/login` | Log in |
| POST | `/api/auth/logout` | Log out |
| GET | `/api/me` | Current user |
| GET | `/api/data` | Cheques, trash and settings for the user |
| PUT | `/api/data` | Save cheques, trash and settings |
| POST | `/api/auth/forgot` | Send a password reset link |
| POST | `/api/auth/reset` | Set a new password with the link token |

## Password reset email

The forgot-password flow sends email with [Resend](https://resend.com). Create
a free account, then set these variables (Bun reads `web/.env`):

| Variable | What it is |
| --- | --- |
| `PUBLIC_URL` | Public address of the site, for example `https://cheques.example.com`. It is used in the email link. |
| `RESEND_API_KEY` | API key from <https://resend.com/api-keys>. |
| `EMAIL_FROM` | Sender, for example `Cheque Manager <no-reply@yourdomain.com>`. |

See `.env.example` for a ready template.

Without `RESEND_API_KEY` the server prints the reset link to its console, so
the flow works on your machine. Until you verify a domain in Resend, keep the
test sender `onboarding@resend.dev`: Resend then delivers only to the email
address of your own Resend account.

Reset links work for 1 hour and once only. A reset signs the account out on all
devices and lets the user log in with the new password.

## Safe sync

Every save sends the data version that the page loaded. The server keeps a
version number per account and refuses a save when another device saved in
between (HTTP 409). The page then shows a warning with two choices: load the
server data, or keep the local changes after a confirmation. An older tab can
no longer erase newer cheques without asking.

## Deploy

The server is one Bun process with a SQLite file. Put it on any host that runs
Bun (a small VPS, Fly.io, Railway, Render) behind HTTPS, and keep `web/data` on a
persistent volume. Log in attempts are limited per IP.

## Notes

The client is the same HTML, CSS and JavaScript as the Android app in this
repository, with two web-only additions: `saas.js` (account line, server sync,
PDF report in the browser) and the `web` build of `storage.js`, which reads the
data that the server injects on page load.

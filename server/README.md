# Wolf Finance — Server

Node.js + Express + TypeScript + Mongoose (MongoDB Atlas). Implements `../docs/API_CONTRACT.md`.

## Run
```bash
cp .env.example .env   # set MONGODB_URI (required in production), SESSION_SECRET, CRON_SECRET
npm install
npm run dev            # tsx watch, port 5000
npm run build && npm start
npm test               # vitest unit tests (no MongoDB needed)
npm run job:reminders  # one reminder-processing pass (Render Cron)
npm run seed:demo      # optional demo user/data
```
If `MONGODB_URI` is empty outside production, an ephemeral in-memory MongoDB
(`mongodb-memory-server`) is used and data is lost on restart. Production refuses to start without it.

## Design notes
- Money is integer paise everywhere (`*Minor` fields). Confirmed transactions apply
  ledger balance deltas; pending ones do not. Edit/delete/restore reverse and re-apply effects.
- Person-loan creation with an account auto-creates the lending/borrowing ledger
  transaction; repayments auto-create repayment transactions and reduce outstanding once.
  Salary marked received auto-creates income; expected salary does not move balances.
- Auth: bcryptjs password hashing, opaque session tokens (SHA-256 hashed at rest)
  in HTTP-only cookies, session revocation, logout-all, password reset tokens.
- Security: helmet, CORS allowlist with credentials, foreign-origin CSRF rejection,
  rate limiting (stricter on auth), zod validation, per-user isolation on every query,
  soft deletes, idempotency keys, audit logs, no secrets in responses/logs.
- Reminders: MongoDB-backed queue with dedupe key, attempts, exponential retry
  (`snoozedUntil`), recurrence advancement, auto-cancel when linked loan/bill settles.
  Email (SMTP via nodemailer) and Web Push (VAPID) activate only when configured;
  otherwise in-app notifications still work and status is reported at `GET /api/health`.
- Serves `../client/dist` in production when present; SPA fallback excludes `/api`.
- Health: `GET /health` and `GET /api/health`. Graceful SIGTERM/SIGINT shutdown.

## Known limitations
- Attachments are stored as metadata/URLs on records (no GridFS upload endpoint in the contract).
- Email verification token fields exist; verification mail is sent only when SMTP is configured.
- No TOTP 2FA/WebAuthn endpoints in the contract; sessions + reset are implemented.
- Multi-document MongoDB transactions are not used (Atlas free tier / memory server
  compatibility); balance updates use atomic `$inc` and idempotency keys instead.

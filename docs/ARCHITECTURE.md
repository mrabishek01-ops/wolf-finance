# Wolf Finance architecture

## Overview
Single Render Web Service: Express serves `/api/*` and the built React SPA from `client/dist`. A separate cron process (`server/dist/jobs/reminders.js`) processes due reminders against the same MongoDB database. MongoDB Atlas is the only persistent store; Render's filesystem is never used for data.

## Money & ledger
- All money is integer minor units (paise): `amountMinor`, `balanceMinor`, etc.
- `transactions` is the ledger source of truth. Confirmed transactions apply balance effects to accounts; pending ones do not. Edit/delete/restore reverse and re-apply effects. Idempotency keys prevent duplicate submissions.
- Accounting rules: internal transfers, savings/goal transfers, loan principal, investment purchases and credit-card repayments are balance-sheet movements, not income/expenses. Interest and fees are income/expenses. Refunds adjust expenses. Opening balances are not income.
- Person loans (lent/borrowed) auto-create linked ledger transactions; repayments reduce `outstandingMinor` exactly once. Received salary auto-creates income; expected salary does not.
- Atomic `$inc` updates + idempotency instead of multi-document transactions (Atlas M0 / in-memory compatibility).

## Data model
Distinct Mongoose collections: users, sessions, profiles, accounts, transactions, ledgerEntries, categories, salaries, incomeSources, contacts, personLoans, repayments, budgets, goals, goalContributions, investments, investmentTransactions, debts, creditCards, emis, bills, subscriptions, reminders, notifications, notificationJobs, purchases, sales, inventory, wishlist, groups, diary, templates, attachments, auditLogs, userSettings. Every user-owned record has `userId`, timestamps, status and optional `deletedAt`; every query is scoped by `userId`.

## Auth & security
Bcrypt password hashing, opaque session tokens hashed (SHA-256) at rest, HTTP-only cookies, logout-all, password reset tokens hashed with expiry, helmet, CORS allowlist, foreign-origin CSRF rejection, rate limiting (stricter on auth), zod validation, audit logs, sensitive values redacted from logs.

## Reminders
Mongo-backed queue with dedupe keys, attempt counts, exponential retry, recurrence advancement and auto-cancellation when the linked loan/bill is settled. Delivery: in-app notifications always; SMTP email and Web Push when configured, otherwise reported unconfigured.

## Frontend
React + Vite + TypeScript, Tailwind, shadcn-style local UI components, Lucide icons, Recharts, React Hook Form + Zod, TanStack Query, hash routing, PWA manifest + service worker (API never cached), dark/light themes, privacy mode, Indian formatting (`en-IN`, DD/MM/YYYY).

# Feature checklist

## Implemented and verified
- [x] Auth: register/login/logout/me/logout-all/forgot/reset/delete account, HTTP-only cookies
- [x] Dashboard: 18 summary cards, date presets incl. Indian FY + custom, charts (income vs expense, daily trend, category donut, savings, net worth, budget vs actual, lending/borrowing, cash-flow forecast, heatmap), widgets, insights, health score with breakdown, hide/reorder sections
- [x] Salary & income: salary records with components, expected vs received (expected does not move balances), multiple income sources, 50/30/20 allocation settings
- [x] Expenses/transactions: CRUD + duplicate, search/filter/sort, categories (26 defaults + custom), payment methods/accounts, essential/reimbursable flags, recurring flag, quick-entry natural language with confirmation preview, CSV import with per-row errors, CSV/JSON export
- [x] Accounts & transfers: bank/cash/wallet/credit-card/FD/RD/investment accounts, opening/current balance, transfers, account history via transactions
- [x] Budgets: category/period budgets, progress, remaining, safe-to-spend calculation
- [x] Savings & goals: targets, contributions, progress, required monthly/daily, predicted completion
- [x] Lending & borrowing: contacts, lent/borrowed tabs, partial repayments, outstanding, overdue, settled, WhatsApp click-to-chat reminder (editable, never auto-sent), correct balance-sheet accounting
- [x] Loans/EMI/credit cards: principal, rate, EMI, outstanding, credit limit/utilisation, due dates; card purchases count once, repayments reduce liability
- [x] Investments/assets: manual valuation, invested vs current, allocation, maturity, XIRR helper, net worth
- [x] Purchases/sales/inventory: cost, sale price, expenses, profit = sale − cost − expenses, warranty/return dates, stock status, profit & loss page
- [x] Bills & subscriptions: due dates, recurrence, monthly/annual equivalents, renewal reminders
- [x] Reminders & notifications: CRUD, recurrence, snooze/complete, in-app centre, cron processor with dedupe/retry, optional SMTP email + Web Push
- [x] Smart assistant: deterministic answers from real data with calculations; no data sent to third-party AI by default
- [x] Reports: transactions/income/expenses/cashflow/lending/borrowing/net-worth/category/merchant/account, CSV + JSON download, print/PDF view
- [x] Calculators: EMI, affordability, emergency fund, retirement projection, goal
- [x] Import/export/backup/restore, settings (currency/timezone/theme/privacy/allocation/quiet hours), PWA, dark/light, privacy mode, global search, mobile bottom nav, floating quick-add
- [x] Acceptance scenario reconciles exactly in unit tests and a live in-memory-Mongo smoke test
- [x] Render blueprint (`render.yaml`), env examples, health endpoint, graceful shutdown

## Partial / limitations (clearly documented, not silently skipped)
- Attachments (receipts/payslips/invoices): metadata/URL references only; no GridFS/file-upload endpoint or receipt OCR yet.
- Email verification, TOTP 2FA, WebAuthn/biometric and PIN lock: not implemented (password reset email works when SMTP is configured; dev reset token shown only outside production).
- Live market prices: manual valuation only, by design — no fake prices. External API integration point is configuration-only.
- PDF invoices/statements: print/PDF view of reports; no server-side PDF invoice generator yet.
- Family/shared budgets: groups/split-expense records exist; multi-user permissioned sharing is not enforced beyond per-user isolation.
- Offline drafts: PWA shell caches the app; offline transaction queueing/sync is not implemented.
- Multi-document Mongo transactions: atomic increments + idempotency instead (Atlas free tier).
- Render Cron Job and Atlas automated backups may require paid plans; free alternatives are documented in the README.

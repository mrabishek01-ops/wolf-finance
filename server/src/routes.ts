import { Router } from 'express';
import mongoose from 'mongoose';
import { z } from 'zod';
import rateLimit from 'express-rate-limit';
import { RESOURCES, User, Session, seedCategories, publicUser } from './models';
import { requireAuth, createSession, hashPassword, verifyPassword, COOKIE } from './auth';
import { asyncH, bad, cleanBody, notFound, parseCsv, randomToken, sha256, toCsv, HttpError } from './utils';
import { applyTransactionEffects, audit, createLedgerTx } from './ledger';
import { computeDashboard, loadUserData } from './dashboard';
import { answerQuestion, parseQuickEntry } from './assistant';
import { processReminders } from './reminders';
import { sendEmail } from './notify';
import { config, emailConfigured, pushConfigured } from './config';
import { dbState } from './db';
import { emi, saleProfitMinor, xirr } from './accounting';

export const router = Router();
const authLimit = rateLimit({ windowMs: 15 * 60e3, max: 50, standardHeaders: true, legacyHeaders: false });
const plain = (d: any) => d?.toObject ? d.toObject() : d;

router.get('/health', (_req, res) => res.json({
  ok: true, service: 'wolf-finance', db: dbState(), time: new Date().toISOString(),
  integrations: { email: emailConfigured() ? 'configured' : 'unconfigured', push: pushConfigured() ? 'configured' : 'unconfigured', ai: process.env.AI_ENABLED === 'true' ? 'configured' : 'disabled' },
  vapidPublicKey: pushConfigured() ? config.vapid.publicKey : null,
}));

// ---------- Auth ----------
const credSchema = z.object({ name: z.string().min(1).max(120).optional(), email: z.string().email(), password: z.string().min(8).max(200) });
router.post('/auth/register', authLimit, asyncH(async (req: any, res: any) => {
  const { name, email, password } = credSchema.parse(req.body);
  if (!name) throw bad('Name is required');
  if (await User.findOne({ email: email.toLowerCase() })) throw new HttpError(409, 'Email already registered');
  const user = await User.create({ name, email: email.toLowerCase(), passwordHash: await hashPassword(password) });
  await seedCategories(user._id);
  await createSession(res, user._id, req);
  await audit(user._id, 'register', 'auth', user._id);
  res.status(201).json({ user: publicUser(user) });
}));
router.post('/auth/login', authLimit, asyncH(async (req: any, res: any) => {
  const { email, password } = credSchema.omit({ name: true }).parse(req.body);
  const user = await User.findOne({ email: email.toLowerCase(), deletedAt: null }).select('+passwordHash');
  if (!user || !(await verifyPassword(password, user.passwordHash))) throw new HttpError(401, 'Invalid email or password');
  await seedCategories(user._id);
  await createSession(res, user._id, req);
  res.json({ user: publicUser(user) });
}));
router.post('/auth/logout', asyncH(async (req: any, res: any) => {
  const token = req.cookies?.[COOKIE];
  if (token) await Session.deleteOne({ tokenHash: sha256(token) });
  res.clearCookie(COOKIE, { path: '/' }); res.json({ ok: true });
}));
router.get('/auth/me', requireAuth, (req: any, res: any) => res.json({ user: publicUser(req.user) }));
router.post('/auth/logout-all', requireAuth, asyncH(async (req: any, res: any) => {
  await Session.deleteMany({ userId: req.user._id });
  res.clearCookie(COOKIE, { path: '/' }); res.json({ ok: true });
}));
router.post('/auth/forgot-password', authLimit, asyncH(async (req: any, res: any) => {
  const { email } = z.object({ email: z.string().email() }).parse(req.body);
  const user = await User.findOne({ email: email.toLowerCase(), deletedAt: null });
  let devResetToken: string | undefined;
  if (user) {
    const token = randomToken();
    user.resetTokenHash = sha256(token); user.resetTokenExpires = new Date(Date.now() + 3600e3); await user.save();
    const sent = await sendEmail(user.email, 'Wolf Finance password reset', `Reset your password: ${config.appUrl}/reset-password?token=${token} (valid 1 hour)`);
    if (!sent && !config.isProd) devResetToken = token;
  }
  res.json({ ok: true, message: 'If that email exists, a reset link has been sent.', ...(devResetToken ? { devResetToken } : {}) });
}));
router.post('/auth/reset-password', authLimit, asyncH(async (req: any, res: any) => {
  const { token, password } = z.object({ token: z.string().min(10), password: z.string().min(8) }).parse(req.body);
  const user = await User.findOne({ resetTokenHash: sha256(token), resetTokenExpires: { $gt: new Date() }, deletedAt: null });
  if (!user) throw bad('Invalid or expired reset token');
  user.passwordHash = await hashPassword(password); user.resetTokenHash = undefined; user.resetTokenExpires = undefined;
  await user.save(); await Session.deleteMany({ userId: user._id });
  res.json({ ok: true });
}));
router.delete('/auth/account', requireAuth, asyncH(async (req: any, res: any) => {
  const { password } = z.object({ password: z.string().min(1) }).parse(req.body || {});
  const user = await User.findById(req.user._id).select('+passwordHash');
  if (!user || !(await verifyPassword(password, user.passwordHash))) throw new HttpError(401, 'Incorrect password');
  user.deletedAt = new Date(); await user.save();
  await Session.deleteMany({ userId: user._id });
  for (const Model of Object.values(RESOURCES)) await Model.updateMany({ userId: user._id, deletedAt: null }, { $set: { deletedAt: new Date() } });
  res.clearCookie(COOKIE, { path: '/' }); res.json({ ok: true });
}));
router.get('/settings', requireAuth, (req: any, res: any) => res.json({ settings: publicUser(req.user).settings }));
router.put('/settings', requireAuth, asyncH(async (req: any, res: any) => {
  const incoming = cleanBody(req.body?.settings ?? req.body);
  const current = publicUser(req.user).settings || {};
  req.user.settings = { ...current, ...incoming };
  await req.user.save();
  res.json({ settings: publicUser(req.user).settings, user: publicUser(req.user) });
}));
router.post('/push/subscribe', requireAuth, asyncH(async (req: any, res: any) => {
  const sub = req.body?.subscription ?? req.body;
  if (!sub?.endpoint) throw bad('Push subscription endpoint required');
  const settings = publicUser(req.user).settings || {};
  const subs = (settings.pushSubscriptions || []).filter((s: any) => s.endpoint !== sub.endpoint);
  subs.push(sub); req.user.settings = { ...settings, pushSubscriptions: subs }; await req.user.save();
  res.json({ ok: true, configured: pushConfigured() });
}));

// ---------- Generic resources ----------
function getModel(resource: string) {
  const m = RESOURCES[resource]; if (!m) throw notFound(`Unknown resource: ${resource}`); return m;
}
function derive(resource: string, body: any) {
  if (resource === 'sales') body.profitMinor = saleProfitMinor(body.salePriceMinor ?? body.amountMinor ?? 0, body.costMinor ?? 0, body.expensesMinor ?? 0);
  if (resource === 'accounts' && body.balanceMinor == null) body.balanceMinor = body.openingBalanceMinor ?? 0;
  if (resource === 'person-loans' && body.outstandingMinor == null) body.outstandingMinor = body.amountMinor ?? 0;
  if (resource === 'goals' && body.currentMinor == null) body.currentMinor = 0;
  if (resource === 'debts' && body.outstandingMinor == null) body.outstandingMinor = body.principalMinor ?? body.amountMinor ?? 0;
  if (resource === 'investments' && body.currentValueMinor == null) body.currentValueMinor = body.investedMinor ?? body.amountMinor ?? 0;
  return body;
}
/** Side-effects for non-transaction resources, designed to avoid double-counting. */
async function afterCreate(userId: any, resource: string, item: any) {
  const id = String(item._id);
  if (resource === 'person-loans' && item.accountId) {
    await createLedgerTx(userId, {
      type: item.direction === 'borrowed' ? 'borrowing' : 'lending', amountMinor: item.amountMinor,
      accountId: item.accountId, personLoanId: id, contactId: item.contactId, date: item.date || new Date(),
      title: item.title || `${item.direction === 'borrowed' ? 'Borrowed from' : 'Lent to'} ${item.contactName || 'contact'}`,
      category: item.direction === 'borrowed' ? 'Borrowing' : 'Lending', paymentMethod: item.paymentMethod,
      idempotencyKey: `person-loan:${id}`, metadata: { auto: true },
    }, { skipLoan: true });
  }
  if (resource === 'repayments' && item.personLoanId) {
    const loan = await RESOURCES['person-loans'].findOne({ _id: item.personLoanId, userId });
    if (loan) {
      const accountId = item.accountId || loan.accountId;
      if (accountId) await createLedgerTx(userId, {
        type: loan.direction === 'borrowed' ? 'repayment_paid' : 'repayment_received',
        amountMinor: item.amountMinor, accountId, personLoanId: String(loan._id), contactId: loan.contactId,
        date: item.date || new Date(), title: item.title || 'Repayment', paymentMethod: item.paymentMethod,
        idempotencyKey: `repayment:${id}`, metadata: { auto: true },
      }); // tx effect updates loan outstanding exactly once
      else { // no account: update outstanding directly
        loan.outstandingMinor = Math.max(0, (loan.outstandingMinor ?? loan.amountMinor) - Math.abs(item.amountMinor));
        loan.repaidMinor = (loan.repaidMinor || 0) + Math.abs(item.amountMinor);
        if (loan.outstandingMinor === 0) loan.status = 'settled';
        await loan.save();
      }
    }
  }
  if (resource === 'salaries' && item.accountId && ['received', 'confirmed', 'paid'].includes(String(item.status || '').toLowerCase())) {
    await createLedgerTx(userId, {
      type: 'income', amountMinor: item.netMinor ?? item.amountMinor ?? 0, accountId: item.accountId,
      date: item.receivedDate || item.date || new Date(), title: item.title || `Salary — ${item.employer || ''}`.trim(),
      category: 'Salary', idempotencyKey: `salary:${id}`, metadata: { auto: true, salaryId: id },
    });
  }
  if ((resource === 'bills' || resource === 'subscriptions') && item.accountId && item.metadata?.createTransaction
      && ['paid', 'confirmed'].includes(String(item.status || '').toLowerCase())) {
    await createLedgerTx(userId, {
      type: 'expense', amountMinor: item.amountMinor, accountId: item.accountId, date: item.date || new Date(),
      title: item.title || item.name, category: item.category || (resource === 'bills' ? 'Bills' : 'Subscriptions'),
      idempotencyKey: `${resource}:${id}`, metadata: { auto: true },
    });
  }
}

router.get('/resources/:resource', requireAuth, asyncH(async (req: any, res: any) => {
  const Model = getModel(req.params.resource);
  const { search, status, from, to, limit, includeDeleted } = req.query;
  const q: any = { userId: req.user._id };
  if (!includeDeleted) q.deletedAt = null;
  if (status) q.status = status;
  if (from || to) { q.date = {}; if (from) q.date.$gte = new Date(from); if (to) q.date.$lte = new Date(to); }
  if (search) q.$or = ['title', 'name', 'merchant', 'category', 'contactName', 'notes', 'employer']
    .map(f => ({ [f]: { $regex: String(search).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), $options: 'i' } }));
  const items = await Model.find(q).sort({ date: -1, createdAt: -1 }).limit(Math.min(1000, Number(limit) || 500)).lean();
  res.json({ items });
}));
router.post('/resources/:resource', requireAuth, asyncH(async (req: any, res: any) => {
  const resource = req.params.resource; const Model = getModel(resource);
  const body = derive(resource, cleanBody(req.body));
  if (body.amountMinor != null && body.amountMinor < 0) throw bad('amountMinor must not be negative');
  if (body.idempotencyKey) {
    const existing = await Model.findOne({ userId: req.user._id, idempotencyKey: body.idempotencyKey, deletedAt: null });
    if (existing) return res.json({ item: plain(existing), deduplicated: true });
  }
  let item: any;
  if (resource === 'transactions') {
    item = await createLedgerTx(req.user._id, body);
  } else {
    item = await Model.create({ ...body, userId: req.user._id });
    await afterCreate(req.user._id, resource, plain(item));
    item = await Model.findById(item._id); // refresh derived/linked changes
  }
  await audit(req.user._id, 'create', resource, item._id);
  res.status(201).json({ item: plain(item) });
}));
router.get('/resources/:resource/:id', requireAuth, asyncH(async (req: any, res: any) => {
  const item = await getModel(req.params.resource).findOne({ _id: req.params.id, userId: req.user._id, deletedAt: null }).lean();
  if (!item) throw notFound();
  res.json({ item });
}));
router.put('/resources/:resource/:id', requireAuth, asyncH(async (req: any, res: any) => {
  const resource = req.params.resource; const Model = getModel(resource);
  const existing = await Model.findOne({ _id: req.params.id, userId: req.user._id, deletedAt: null });
  if (!existing) throw notFound();
  const body = derive(resource, cleanBody(req.body));
  delete body._id; delete body.createdAt;
  if (resource === 'transactions') await applyTransactionEffects(req.user._id, plain(existing), -1);
  Object.assign(existing, body);
  await existing.save();
  if (resource === 'transactions') await applyTransactionEffects(req.user._id, plain(existing), 1);
  await audit(req.user._id, 'update', resource, existing._id);
  res.json({ item: plain(existing) });
}));
router.delete('/resources/:resource/:id', requireAuth, asyncH(async (req: any, res: any) => {
  const resource = req.params.resource; const Model = getModel(resource);
  const existing = await Model.findOne({ _id: req.params.id, userId: req.user._id, deletedAt: null });
  if (!existing) throw notFound();
  if (resource === 'transactions') await applyTransactionEffects(req.user._id, plain(existing), -1);
  // Reverse auto ledger transactions linked to a deleted loan/repayment/salary
  if (['person-loans', 'repayments', 'salaries'].includes(resource)) {
    const prefix = resource === 'person-loans' ? 'person-loan:' : resource === 'repayments' ? 'repayment:' : 'salary:';
    const linked = await RESOURCES['transactions'].find({ userId: req.user._id, idempotencyKey: prefix + existing._id, deletedAt: null });
    for (const tx of linked) { await applyTransactionEffects(req.user._id, plain(tx), -1); tx.deletedAt = new Date(); await tx.save(); }
  }
  existing.deletedAt = new Date(); await existing.save();
  await audit(req.user._id, 'delete', resource, existing._id);
  res.json({ ok: true });
}));
router.post('/resources/:resource/:id/restore', requireAuth, asyncH(async (req: any, res: any) => {
  const resource = req.params.resource; const Model = getModel(resource);
  const existing = await Model.findOne({ _id: req.params.id, userId: req.user._id });
  if (!existing) throw notFound();
  const wasDeleted = Boolean(existing.deletedAt);
  existing.deletedAt = null; await existing.save();
  if (wasDeleted && resource === 'transactions') await applyTransactionEffects(req.user._id, plain(existing), 1);
  res.json({ item: plain(existing) });
}));

// ---------- Dashboard / assistant / reports ----------
router.get('/dashboard', requireAuth, asyncH(async (req: any, res: any) => {
  const data = await loadUserData(req.user._id);
  const { _monthStart, ...dash } = computeDashboard(data, req.query.from, req.query.to) as any;
  res.json(dash);
}));
router.post('/assistant/ask', requireAuth, asyncH(async (req: any, res: any) => {
  const { question } = z.object({ question: z.string().min(1).max(500) }).parse(req.body);
  const data = await loadUserData(req.user._id);
  const dash: any = computeDashboard(data);
  res.json(answerQuestion(question, { transactions: data.transactions, loans: data.loans, summary: dash.summary, upcomingBills: dash.upcomingBills, monthStart: dash._monthStart }));
}));
router.post('/quick-entry/parse', requireAuth, asyncH(async (req: any, res: any) => {
  const { text } = z.object({ text: z.string().min(1).max(500) }).parse(req.body);
  res.json(parseQuickEntry(text));
}));
router.get('/reports/:type', requireAuth, asyncH(async (req: any, res: any) => {
  const data = await loadUserData(req.user._id);
  const from = req.query.from ? new Date(req.query.from) : new Date(0);
  const to = req.query.to ? new Date(req.query.to) : new Date(Date.now() + 864e5);
  const txs = data.transactions.filter((t: any) => new Date(t.date || t.createdAt) >= from && new Date(t.date || t.createdAt) <= to);
  const type = req.params.type;
  let items: any[] = txs;
  if (type === 'income') items = txs.filter((t: any) => ['income', 'interest_income'].includes(t.type));
  if (type === 'expenses') items = txs.filter((t: any) => ['expense', 'fee', 'interest_expense', 'credit_card_purchase'].includes(t.type));
  if (type === 'lending') items = data.loans.filter((l: any) => l.direction === 'lent');
  if (type === 'borrowing') items = data.loans.filter((l: any) => l.direction === 'borrowed');
  if (type === 'networth') { const d: any = computeDashboard(data); items = [{ date: new Date().toISOString(), title: 'Net worth', amountMinor: d.summary.netWorthMinor, assetsMinor: d.summary.assetsMinor, liabilitiesMinor: d.summary.liabilitiesMinor }]; }
  if (type === 'category' || type === 'merchant' || type === 'account') {
    const key = type === 'category' ? 'category' : type === 'merchant' ? 'merchant' : 'accountId';
    const map = new Map<string, any>();
    txs.forEach((t: any) => { const k = t[key] || 'Other'; const cur = map.get(k) || { [key]: k, title: k, amountMinor: 0, count: 0 }; cur.amountMinor += Math.abs(t.amountMinor || 0); cur.count++; map.set(k, cur); });
    items = [...map.values()];
  }
  const totalMinor = items.reduce((s, i) => s + Math.abs(i.amountMinor || i.outstandingMinor || 0), 0);
  if (req.query.format === 'csv') {
    res.setHeader('Content-Type', 'text/csv'); res.setHeader('Content-Disposition', `attachment; filename="wolf-${type}.csv"`);
    return res.send(toCsv(items, ['date', 'title', 'name', 'type', 'category', 'merchant', 'amountMinor', 'outstandingMinor', 'paymentMethod', 'status', 'notes']));
  }
  res.json({ type, from, to, totalMinor, items });
}));
router.post('/import/transactions', requireAuth, asyncH(async (req: any, res: any) => {
  const { csv } = z.object({ csv: z.string().min(1) }).parse(req.body);
  const rows = parseCsv(csv); const errors: any[] = []; let imported = 0;
  for (let i = 0; i < rows.length; i++) {
    const r: any = {}; for (const [k, v] of Object.entries(rows[i])) r[k.toLowerCase().replace(/\s+/g, '')] = v;
    try {
      const amountMinor = r.amountminor ? Math.trunc(Number(r.amountminor)) : Math.round(parseFloat(String(r.amount || '0').replace(/[₹,]/g, '')) * 100);
      if (!amountMinor) throw new Error('Missing/invalid amount');
      await createLedgerTx(req.user._id, {
        type: (r.type || 'expense').toLowerCase(), amountMinor, title: r.title || r.name || r.description || 'Imported transaction',
        category: r.category, merchant: r.merchant, paymentMethod: r.paymentmethod || r.method,
        date: r.date ? new Date(r.date) : new Date(), notes: r.notes, accountId: r.accountid || undefined,
        status: 'confirmed', idempotencyKey: `csv:${sha256(JSON.stringify(rows[i]))}`,
      });
      imported++;
    } catch (e: any) { errors.push({ row: i + 2, error: e.message }); }
  }
  res.json({ imported, errors });
}));
router.get('/export/backup', requireAuth, asyncH(async (req: any, res: any) => {
  const resources: any = {};
  for (const [name, Model] of Object.entries(RESOURCES))
    resources[name] = await Model.find({ userId: req.user._id, deletedAt: null }).lean();
  res.json({ app: 'wolf-finance', version: 1, exportedAt: new Date().toISOString(), user: { name: req.user.name, email: req.user.email, settings: publicUser(req.user).settings }, resources });
}));
router.post('/import/backup', requireAuth, asyncH(async (req: any, res: any) => {
  const backup = req.body?.backup ?? req.body;
  if (!backup?.resources) throw bad('Invalid backup: resources missing');
  const counts: any = {};
  for (const [name, Model] of Object.entries(RESOURCES)) {
    const items = backup.resources[name] || []; let n = 0;
    for (const raw of items) {
      const { _id, userId, __v, ...rest } = cleanBody(raw);
      // Restore as new records owned by this user; balances come from backed-up
      // account records, so ledger effects are intentionally not re-applied.
      await Model.create({ ...rest, userId: req.user._id, idempotencyKey: undefined, metadata: { ...(rest.metadata || {}), restoredFrom: _id } });
      n++;
    }
    counts[name] = n;
  }
  await audit(req.user._id, 'import-backup', 'backup', undefined, counts);
  res.json({ ok: true, counts });
}));
router.post('/calculators/emi', requireAuth, asyncH(async (req: any, res: any) => {
  const b = z.object({ principalMinor: z.number().int().positive(), annualRate: z.number().min(0).max(100), months: z.number().int().positive().max(600) }).parse(req.body);
  res.json(emi(b.principalMinor, b.annualRate, b.months));
}));
router.post('/calculators/xirr', requireAuth, asyncH(async (req: any, res: any) => {
  const b = z.object({ flows: z.array(z.object({ date: z.string(), amountMinor: z.number() })).min(2) }).parse(req.body);
  res.json({ xirrPercent: xirr(b.flows) });
}));
router.post('/reminders/process', asyncH(async (req: any, res: any) => {
  if (config.cronSecret) {
    if (req.headers['x-cron-secret'] !== config.cronSecret) throw new HttpError(401, 'Invalid cron secret');
  } else if (config.isProd) throw new HttpError(503, 'CRON_SECRET not configured');
  res.json(await processReminders());
}));
export { mongoose };

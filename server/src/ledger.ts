import mongoose from 'mongoose';
import { RESOURCES, AuditLog } from './models';
import { balanceDeltas, isConfirmed } from './accounting';

export async function audit(userId: any, action: string, resource: string, resourceId?: any, detail?: any) {
  try { await AuditLog.create({ userId, action, resource, resourceId: resourceId ? String(resourceId) : undefined, detail }); } catch {}
}
async function incAccount(userId: any, accountId: string, delta: number) {
  if (!accountId || !delta || !mongoose.isValidObjectId(accountId)) return;
  await RESOURCES['accounts'].updateOne({ _id: accountId, userId }, { $inc: { balanceMinor: delta } });
}
/** Apply (sign=+1) or reverse (sign=-1) a transaction's balance + linked-record effects. */
export async function applyTransactionEffects(userId: any, tx: any, sign: 1 | -1, opts: { skipLoan?: boolean } = {}) {
  if (!tx || tx.deletedAt && sign === 1) { /* still allow reverse of deleted */ }
  for (const [id, v] of Object.entries(balanceDeltas(tx))) await incAccount(userId, id, v * sign);
  if (!isConfirmed(tx.status)) return;
  const amt = Math.abs(Math.trunc(tx.amountMinor || 0)) * sign;
  // Person-loan outstanding: repayments reduce it. Lending/borrowing disbursement
  // does not change it (the loan record already carries the principal), avoiding double-count.
  if (tx.personLoanId && !opts.skipLoan && mongoose.isValidObjectId(tx.personLoanId)) {
    if (tx.type === 'repayment_received' || tx.type === 'repayment_paid') {
      const loan = await RESOURCES['person-loans'].findOne({ _id: tx.personLoanId, userId });
      if (loan) {
        const outstandingMinor = Math.max(0, (loan.outstandingMinor ?? loan.amountMinor ?? 0) - amt);
        loan.set({
          outstandingMinor,
          repaidMinor: Math.max(0, (loan.repaidMinor || 0) + amt),
          status: outstandingMinor === 0 ? 'settled' : (loan.status === 'settled' ? 'partially_paid' : loan.status),
        });
        await loan.save();
        if (outstandingMinor === 0) await cancelRemindersFor(userId, 'person-loan', String(loan._id));
      }
    }
  }
  const goalId = tx.goalId || tx.metadata?.goalId;
  if (goalId && mongoose.isValidObjectId(goalId) && (tx.type === 'goal_contribution' || tx.type === 'goal_withdrawal')) {
    const delta = tx.type === 'goal_contribution' ? amt : -amt;
    await RESOURCES['goals'].updateOne({ _id: goalId, userId }, { $inc: { currentMinor: delta } });
  }
  const debtId = tx.debtId || tx.metadata?.debtId;
  if (debtId && mongoose.isValidObjectId(debtId)) {
    if (tx.type === 'credit_card_payment' || tx.type === 'repayment_paid')
      await RESOURCES['debts'].updateOne({ _id: debtId, userId }, { $inc: { outstandingMinor: -amt } });
    if (tx.type === 'credit_card_purchase')
      await RESOURCES['debts'].updateOne({ _id: debtId, userId }, { $inc: { outstandingMinor: amt } });
  }
  const invId = tx.investmentId || tx.metadata?.investmentId;
  if (invId && mongoose.isValidObjectId(invId)) {
    if (tx.type === 'investment_buy') await RESOURCES['investments'].updateOne({ _id: invId, userId }, { $inc: { investedMinor: amt, currentValueMinor: amt } });
    if (tx.type === 'investment_sell') await RESOURCES['investments'].updateOne({ _id: invId, userId }, { $inc: { currentValueMinor: -amt } });
  }
}
export async function cancelRemindersFor(userId: any, linkedType: string, linkedId: string) {
  await RESOURCES['reminders'].updateMany(
    { userId, linkedType, linkedId, status: { $in: ['active', 'pending'] }, deletedAt: null },
    { $set: { status: 'cancelled' } });
}
/** Create a ledger transaction (idempotent by key) and apply its effects once. */
export async function createLedgerTx(userId: any, data: any, opts: { skipLoan?: boolean } = {}) {
  const Tx = RESOURCES['transactions'];
  if (data.idempotencyKey) {
    const existing = await Tx.findOne({ userId, idempotencyKey: data.idempotencyKey, deletedAt: null });
    if (existing) return existing;
  }
  const tx = await Tx.create({ ...data, userId, date: data.date || new Date(), status: data.status || 'confirmed' });
  await applyTransactionEffects(userId, tx.toObject(), 1, opts);
  await audit(userId, 'create', 'transactions', tx._id, { type: tx.type, amountMinor: tx.amountMinor });
  return tx;
}

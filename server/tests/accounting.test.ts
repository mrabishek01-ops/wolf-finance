import { describe, it, expect } from 'vitest';
import { reconcile, balanceDeltas, saleProfitMinor, emi, xirr, savingsRate } from '../src/accounting';
import { parseQuickEntry, answerQuestion } from '../src/assistant';

const R = (rupees: number) => rupees * 100;
describe('acceptance scenario', () => {
  it('reconciles exactly', () => {
    const txs = [
      { type: 'income', amountMinor: R(50000), accountId: 'main', category: 'Salary' },
      { type: 'expense', amountMinor: R(10000), accountId: 'main', category: 'Rent' },
      { type: 'expense', amountMinor: R(5000), accountId: 'main', category: 'Food' },
      { type: 'lending', amountMinor: R(8000), accountId: 'main' },
      { type: 'repayment_received', amountMinor: R(3000), accountId: 'main' },
      { type: 'transfer', amountMinor: R(10000), accountId: 'main', toAccountId: 'savings' },
      { type: 'borrowing', amountMinor: R(4000), accountId: 'main' },
    ];
    const loans = [
      { direction: 'lent', amountMinor: R(8000), repaidMinor: R(3000) },
      { direction: 'borrowed', amountMinor: R(4000), repaidMinor: 0 },
    ];
    const r = reconcile({ main: 0, savings: 0 }, txs, loans);
    expect(r.balances.main).toBe(R(24000));
    expect(r.balances.savings).toBe(R(10000));
    expect(r.liquidMinor).toBe(R(34000));
    expect(r.receivablesMinor).toBe(R(5000));
    expect(r.payablesMinor).toBe(R(4000));
    expect(r.incomeMinor).toBe(R(50000));
    expect(r.expensesMinor).toBe(R(15000));
    expect(r.savingsMinor).toBe(R(35000));
    expect(r.savingsRate).toBe(70);
    expect(r.netWorthMinor).toBe(R(35000));
  });
  it('pending transactions do not move balances; loan principal is not income/expense', () => {
    expect(balanceDeltas({ type: 'income', amountMinor: R(100), accountId: 'a', status: 'pending' })).toEqual({});
    const r = reconcile({ a: 0 }, [
      { type: 'borrowing', amountMinor: R(1000), accountId: 'a' },
      { type: 'lending', amountMinor: R(400), accountId: 'a' },
    ], [{ direction: 'borrowed', amountMinor: R(1000) }, { direction: 'lent', amountMinor: R(400) }]);
    expect(r.incomeMinor).toBe(0); expect(r.expensesMinor).toBe(0); expect(r.netWorthMinor).toBe(0);
  });
  it('credit card purchase is expense, payment is not double-counted', () => {
    const r = reconcile({ bank: R(10000), card: 0 }, [
      { type: 'credit_card_purchase', amountMinor: R(2000), accountId: 'card' },
      { type: 'credit_card_payment', amountMinor: R(2000), accountId: 'bank', toAccountId: 'card' },
    ]);
    expect(r.expensesMinor).toBe(R(2000));
    expect(r.balances.bank).toBe(R(8000)); expect(r.balances.card).toBe(0);
  });
  it('profit, emi, xirr, savings rate edge cases', () => {
    expect(saleProfitMinor(R(1500), R(1000), R(100))).toBe(R(400));
    const e = emi(R(100000), 12, 12);
    expect(e.schedule).toHaveLength(12); expect(e.schedule[11].balanceMinor).toBe(0); expect(e.emiMinor).toBeGreaterThan(R(8000));
    expect(xirr([{ date: '2024-01-01', amountMinor: -R(10000) }, { date: '2025-01-01', amountMinor: R(11000) }])).toBeCloseTo(10, 0);
    expect(savingsRate(0, 500)).toBe(0);
  });
});
describe('quick entry + assistant', () => {
  it('parses examples', () => {
    expect(parseQuickEntry('Spent 250 on lunch today using UPI').draft).toMatchObject({ type: 'expense', amountMinor: 25000, category: 'Food', paymentMethod: 'UPI' });
    expect(parseQuickEntry('Received salary 50000').draft).toMatchObject({ type: 'income', amountMinor: 5000000 });
    expect(parseQuickEntry('Lent Rahul 2000 yesterday').draft).toMatchObject({ type: 'lending', amountMinor: 200000, contactName: 'Rahul' });
    expect(parseQuickEntry('Purchased headphones for 1500').draft.category).toBe('Electronics');
    expect(parseQuickEntry('Saved 5000 for laptop').draft.type).toBe('goal_contribution');
  });
  it('answers who owes me', () => {
    const a = answerQuestion('Who owes me money?', { transactions: [], loans: [{ direction: 'lent', contactName: 'Rahul', outstandingMinor: R(7000) }], summary: {}, upcomingBills: [], monthStart: new Date() });
    expect(a.answer).toContain('Rahul'); expect(a.answer).toContain('7,000');
  });
});

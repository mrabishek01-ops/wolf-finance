// Pure financial calculations. All money is integer minor units (paise).
export type TxType =
  | 'income' | 'expense' | 'transfer' | 'lending' | 'borrowing'
  | 'repayment_received' | 'repayment_paid' | 'investment_buy' | 'investment_sell'
  | 'credit_card_purchase' | 'credit_card_payment' | 'refund' | 'opening'
  | 'goal_contribution' | 'goal_withdrawal' | 'interest_income' | 'interest_expense' | 'fee';

export interface TxLike {
  type: string; amountMinor: number; accountId?: string | null; toAccountId?: string | null;
  status?: string; date?: Date | string; category?: string; paymentMethod?: string;
}
export const CONFIRMED = new Set(['confirmed', 'completed', 'paid', 'received', 'settled', 'active', '']);
export const isConfirmed = (s?: string) => CONFIRMED.has(String(s ?? '').toLowerCase());

/** Balance deltas per account id for a transaction. Empty when pending. */
export function balanceDeltas(tx: TxLike): Record<string, number> {
  if (!isConfirmed(tx.status)) return {};
  const amt = Math.trunc(Math.abs(Number(tx.amountMinor) || 0));
  const a = tx.accountId ? String(tx.accountId) : '';
  const b = tx.toAccountId ? String(tx.toAccountId) : '';
  const d: Record<string, number> = {};
  const add = (id: string, v: number) => { if (id) d[id] = (d[id] || 0) + v; };
  switch (tx.type) {
    case 'income': case 'interest_income': case 'refund': case 'borrowing':
    case 'repayment_received': case 'investment_sell': case 'opening':
      add(a, amt); break;
    case 'expense': case 'interest_expense': case 'fee': case 'lending':
    case 'repayment_paid': case 'investment_buy': case 'credit_card_purchase':
      add(a, -amt); break;
    case 'transfer': case 'goal_contribution': case 'goal_withdrawal':
      // Internal movement: not income/expense. With only one account named,
      // a goal contribution leaves that account; a withdrawal returns to it.
      if (a && b) { add(a, -amt); add(b, amt); }
      else if (tx.type === 'goal_contribution') add(a, -amt);
      else if (tx.type === 'goal_withdrawal') add(a, amt);
      break;
    case 'credit_card_payment':
      // Bank (accountId) pays card (toAccountId): liability moves toward zero.
      if (a && b) { add(a, -amt); add(b, amt); }
      else add(a || b, -amt);
      break;
    default: break;
  }
  return d;
}

export const INCOME_TYPES = new Set(['income', 'interest_income']);
export const EXPENSE_TYPES = new Set(['expense', 'interest_expense', 'fee', 'credit_card_purchase']);
export function recognizedIncome(txs: TxLike[]): number {
  return txs.filter(t => isConfirmed(t.status) && INCOME_TYPES.has(t.type))
    .reduce((s, t) => s + Math.abs(t.amountMinor), 0);
}
export function recognizedExpenses(txs: TxLike[]): number {
  const exp = txs.filter(t => isConfirmed(t.status) && EXPENSE_TYPES.has(t.type))
    .reduce((s, t) => s + Math.abs(t.amountMinor), 0);
  const refunds = txs.filter(t => isConfirmed(t.status) && t.type === 'refund')
    .reduce((s, t) => s + Math.abs(t.amountMinor), 0);
  return Math.max(0, exp - refunds);
}
export const savingsRate = (income: number, expenses: number) =>
  income > 0 ? Math.round(((income - expenses) / income) * 10000) / 100 : 0;

export interface ScenarioResult {
  balances: Record<string, number>; liquidMinor: number; receivablesMinor: number;
  payablesMinor: number; incomeMinor: number; expensesMinor: number;
  savingsMinor: number; savingsRate: number; netWorthMinor: number;
}
/** Reconcile a set of transactions + person-loan principals from opening balances. */
export function reconcile(
  opening: Record<string, number>, txs: TxLike[],
  loans: { direction: string; amountMinor: number; repaidMinor?: number; writtenOffMinor?: number }[] = [],
): ScenarioResult {
  const balances = { ...opening };
  for (const tx of txs) for (const [id, v] of Object.entries(balanceDeltas(tx))) balances[id] = (balances[id] || 0) + v;
  const liquidMinor = Object.values(balances).reduce((s, v) => s + v, 0);
  let receivablesMinor = 0, payablesMinor = 0;
  for (const l of loans) {
    const out = Math.max(0, l.amountMinor - (l.repaidMinor || 0) - (l.writtenOffMinor || 0));
    if (l.direction === 'lent') receivablesMinor += out; else payablesMinor += out;
  }
  const incomeMinor = recognizedIncome(txs), expensesMinor = recognizedExpenses(txs);
  return {
    balances, liquidMinor, receivablesMinor, payablesMinor, incomeMinor, expensesMinor,
    savingsMinor: incomeMinor - expensesMinor, savingsRate: savingsRate(incomeMinor, expensesMinor),
    netWorthMinor: liquidMinor + receivablesMinor - payablesMinor,
  };
}

export const saleProfitMinor = (salePriceMinor = 0, costMinor = 0, expensesMinor = 0) =>
  Math.trunc(salePriceMinor) - Math.trunc(costMinor) - Math.trunc(expensesMinor);

export function emi(principalMinor: number, annualRatePct: number, months: number) {
  if (months <= 0) return { emiMinor: 0, totalInterestMinor: 0, schedule: [] as any[] };
  const r = annualRatePct / 1200;
  const emiMinor = r === 0 ? Math.round(principalMinor / months)
    : Math.round((principalMinor * r * Math.pow(1 + r, months)) / (Math.pow(1 + r, months) - 1));
  let bal = principalMinor, totalInterestMinor = 0; const schedule: any[] = [];
  for (let i = 1; i <= months; i++) {
    const interestMinor = Math.round(bal * r);
    const principalPaidMinor = i === months ? bal : Math.min(bal, emiMinor - interestMinor);
    bal -= principalPaidMinor; totalInterestMinor += interestMinor;
    schedule.push({ installment: i, emiMinor: principalPaidMinor + interestMinor, principalMinor: principalPaidMinor, interestMinor, balanceMinor: bal });
  }
  return { emiMinor, totalInterestMinor, schedule };
}

/** XIRR via Newton/bisection on dated cashflows (minor units, sign matters). */
export function xirr(flows: { date: Date | string; amountMinor: number }[]): number | null {
  if (flows.length < 2) return null;
  const t0 = new Date(flows[0].date).getTime();
  const years = flows.map(f => (new Date(f.date).getTime() - t0) / (365.25 * 864e5));
  const npv = (r: number) => flows.reduce((s, f, i) => s + f.amountMinor / Math.pow(1 + r, years[i]), 0);
  let lo = -0.9999, hi = 10;
  if (npv(lo) * npv(hi) > 0) return null;
  for (let i = 0; i < 200; i++) { const mid = (lo + hi) / 2; (npv(lo) * npv(mid) <= 0) ? hi = mid : lo = mid; }
  return Math.round(((lo + hi) / 2) * 10000) / 100;
}

export function healthScore(p: { savingsRate: number; liquidMinor: number; monthlyExpenseMinor: number; liabilitiesMinor: number; assetsMinor: number; overdueCount: number }) {
  const clamp = (v: number, m: number) => Math.max(0, Math.min(m, v));
  const savings = clamp((p.savingsRate / 30) * 35, 35);
  const emergencyMonths = p.monthlyExpenseMinor > 0 ? p.liquidMinor / p.monthlyExpenseMinor : (p.liquidMinor > 0 ? 6 : 0);
  const emergency = clamp((emergencyMonths / 6) * 25, 25);
  const debtRatio = p.assetsMinor > 0 ? p.liabilitiesMinor / p.assetsMinor : (p.liabilitiesMinor > 0 ? 1 : 0);
  const debt = clamp((1 - debtRatio) * 25, 25);
  const overdue = clamp(15 - p.overdueCount * 5, 15);
  const breakdown = {
    savings: Math.round(savings), emergencyFund: Math.round(emergency),
    debt: Math.round(debt), overdue: Math.round(overdue),
    explanation: 'Savings rate (35) + emergency cover up to 6 months (25) + low debt ratio (25) + no overdue payments (15).',
  };
  return { score: breakdown.savings + breakdown.emergencyFund + breakdown.debt + breakdown.overdue, breakdown };
}

export const formatINR = (minor: number) =>
  '₹' + (minor / 100).toLocaleString('en-IN', { maximumFractionDigits: minor % 100 === 0 ? 0 : 2 });

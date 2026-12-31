import { RESOURCES } from './models';
import { healthScore, isConfirmed, recognizedExpenses, recognizedIncome, savingsRate } from './accounting';
import { istMonthRange } from './utils';

const plain = (docs: any[]) => docs.map(d => d.toObject ? d.toObject() : d);
export async function loadUserData(userId: any) {
  const q = { userId, deletedAt: null };
  const [accounts, transactions, loans, budgets, goals, investments, debts, bills, subscriptions, purchases, salaries, reminders] =
    await Promise.all(['accounts', 'transactions', 'person-loans', 'budgets', 'goals', 'investments', 'debts', 'bills', 'subscriptions', 'purchases', 'salaries', 'reminders']
      .map(r => RESOURCES[r].find(q).sort({ date: -1, createdAt: -1 }).lean()));
  return { accounts, transactions, loans, budgets, goals, investments, debts, bills, subscriptions, purchases, salaries, reminders };
}
const inRange = (t: any, from: Date, to: Date) => { const d = new Date(t.date || t.createdAt); return d >= from && d < to; };
const outstanding = (l: any) => Math.max(0, l.outstandingMinor ?? (l.amountMinor || 0) - (l.repaidMinor || 0));

export function computeDashboard(data: any, fromQ?: string, toQ?: string) {
  const { start, end, daysRemaining, day } = istMonthRange();
  const from = fromQ ? new Date(fromQ) : start;
  const to = toQ ? new Date(toQ) : end;
  const period = data.transactions.filter((t: any) => inRange(t, from, to));
  const monthTx = data.transactions.filter((t: any) => inRange(t, start, end));
  const activeAccounts = data.accounts.filter((a: any) => !a.archived && a.status !== 'archived');
  const liquidTypes = new Set(['bank', 'savings', 'current', 'cash', 'wallet', 'digital_wallet', '']);
  const liquidBalanceMinor = activeAccounts.filter((a: any) => liquidTypes.has(String(a.type || '').toLowerCase()))
    .reduce((s: number, a: any) => s + (a.balanceMinor ?? a.openingBalanceMinor ?? 0), 0);
  const creditCardOutstandingMinor = activeAccounts.filter((a: any) => /credit/.test(String(a.type || '').toLowerCase()))
    .reduce((s: number, a: any) => s + Math.max(0, -(a.balanceMinor || 0)) + Math.max(0, a.outstandingMinor || 0), 0);
  const investmentsMinor = data.investments.reduce((s: number, i: any) => s + (i.currentValueMinor ?? i.investedMinor ?? 0), 0)
    + activeAccounts.filter((a: any) => /investment|fixed|recurring|\bfd\b|\brd\b/.test(String(a.type || '').toLowerCase()))
      .reduce((s: number, a: any) => s + Math.max(0, a.balanceMinor || 0), 0);
  const receivablesMinor = data.loans.filter((l: any) => l.direction === 'lent').reduce((s: number, l: any) => s + outstanding(l), 0);
  const payablesMinor = data.loans.filter((l: any) => l.direction === 'borrowed').reduce((s: number, l: any) => s + outstanding(l), 0);
  const inventoryMinor = data.purchases.filter((p: any) => ['available', 'in_stock', 'active'].includes(String(p.status || '').toLowerCase()))
    .reduce((s: number, p: any) => s + (p.currentValueMinor ?? p.amountMinor ?? p.costMinor ?? 0), 0);
  const assetsMinor = Math.max(0, liquidBalanceMinor) + investmentsMinor + receivablesMinor + inventoryMinor;
  const debtOutstanding = data.debts.reduce((s: number, d: any) => s + Math.max(0, d.outstandingMinor ?? d.principalMinor ?? 0), 0);
  const liabilitiesMinor = payablesMinor + debtOutstanding + creditCardOutstandingMinor;
  const netWorthMinor = assetsMinor - liabilitiesMinor;
  const monthlyIncomeMinor = recognizedIncome(period);
  const monthlyExpenseMinor = recognizedExpenses(period);
  const monthlySavingsMinor = monthlyIncomeMinor - monthlyExpenseMinor;
  const now = new Date(); const in30 = new Date(now.getTime() + 30 * 864e5);
  const upcomingItems = [
    ...data.bills.filter((b: any) => !['paid', 'settled', 'cancelled'].includes(String(b.status || '').toLowerCase())),
    ...data.subscriptions.filter((s: any) => s.status !== 'cancelled' && s.status !== 'paused'),
    ...data.reminders.filter((r: any) => ['active', 'pending'].includes(String(r.status || 'active').toLowerCase())),
  ].map((x: any) => ({ ...x, _due: new Date(x.dueDate || x.nextRenewalDate || x.date || x.createdAt) }))
    .filter((x: any) => x._due >= new Date(now.getTime() - 864e5) && x._due <= in30)
    .sort((a: any, b: any) => a._due - b._due);
  const upcomingPaymentsMinor = upcomingItems.reduce((s: number, x: any) => s + Math.abs(x.amountMinor || 0), 0);
  const monthBudgets = data.budgets.filter((b: any) => !b.category || true);
  const budgetLimit = monthBudgets.reduce((s: number, b: any) => s + (b.limitMinor ?? b.amountMinor ?? 0), 0);
  const remainingBudgetMinor = budgetLimit ? budgetLimit - monthlyExpenseMinor : Math.max(0, monthlyIncomeMinor - monthlyExpenseMinor);
  const reservedGoals = data.goals.reduce((s: number, g: any) => s + (g.monthlyContributionMinor || 0), 0);
  const safePool = Math.max(0, liquidBalanceMinor - upcomingPaymentsMinor - reservedGoals);
  const safeToSpendTodayMinor = Math.floor(Math.min(safePool, Math.max(0, remainingBudgetMinor) || safePool) / daysRemaining);
  const expectedSalary = data.salaries.filter((s: any) => ['expected', 'pending'].includes(String(s.status || '').toLowerCase()))
    .reduce((s: number, x: any) => s + (x.netMinor ?? x.amountMinor ?? 0), 0);
  const dailyAvg = day > 0 ? recognizedExpenses(monthTx) / day : 0;
  const expectedMonthEndMinor = Math.round(liquidBalanceMinor + expectedSalary - upcomingPaymentsMinor - dailyAvg * Math.max(0, daysRemaining - 1));
  const overdueLoans = data.loans.filter((l: any) => outstanding(l) > 0 && l.dueDate && new Date(l.dueDate) < now);
  const overdueBills = data.bills.filter((b: any) => !['paid', 'settled'].includes(String(b.status || '').toLowerCase()) && (b.dueDate || b.date) && new Date(b.dueDate || b.date) < now);
  const health = healthScore({ savingsRate: savingsRate(monthlyIncomeMinor, monthlyExpenseMinor), liquidMinor: liquidBalanceMinor, monthlyExpenseMinor, liabilitiesMinor, assetsMinor, overdueCount: overdueLoans.length + overdueBills.length });

  // Charts
  const months: any[] = [];
  for (let i = 5; i >= 0; i--) {
    const s = new Date(Date.UTC(start.getUTCFullYear(), start.getUTCMonth() - i, 1));
    const e = new Date(Date.UTC(start.getUTCFullYear(), start.getUTCMonth() - i + 1, 1));
    const list = data.transactions.filter((t: any) => inRange(t, s, e));
    const inc = recognizedIncome(list), exp = recognizedExpenses(list);
    months.push({ month: s.toISOString().slice(0, 7), label: s.toLocaleDateString('en-IN', { month: 'short', year: '2-digit', timeZone: 'UTC' }), incomeMinor: inc, expenseMinor: exp, savingsMinor: inc - exp });
  }
  let cumulative = netWorthMinor - months.reduce((s, m) => s + m.savingsMinor, 0);
  const netWorthTrend = months.map(m => ({ month: m.month, label: m.label, netWorthMinor: (cumulative += m.savingsMinor) }));
  const byCat = new Map<string, number>();
  period.filter((t: any) => t.type === 'expense' && isConfirmed(t.status))
    .forEach((t: any) => byCat.set(t.category || 'Other', (byCat.get(t.category || 'Other') || 0) + Math.abs(t.amountMinor)));
  const categorySpending = [...byCat.entries()].map(([category, amountMinor]) => ({ category, name: category, amountMinor, value: amountMinor })).sort((a, b) => b.amountMinor - a.amountMinor);
  const dailyMap = new Map<string, number>();
  monthTx.filter((t: any) => t.type === 'expense').forEach((t: any) => {
    const k = new Date(t.date).toISOString().slice(0, 10); dailyMap.set(k, (dailyMap.get(k) || 0) + Math.abs(t.amountMinor));
  });
  const dailyExpenses = [...dailyMap.entries()].sort().map(([date, amountMinor]) => ({ date, amountMinor }));
  const budgetVsActual = data.budgets.map((b: any) => ({
    category: b.category || b.name || b.title || 'Budget', limitMinor: b.limitMinor ?? b.amountMinor ?? 0,
    actualMinor: b.category ? (byCat.get(b.category) || 0) : monthlyExpenseMinor,
  }));
  const insights: string[] = [];
  if (categorySpending[0]) insights.push(`Highest spending category: ${categorySpending[0].category}.`);
  if (monthlyIncomeMinor && savingsRate(monthlyIncomeMinor, monthlyExpenseMinor) < 20) insights.push('Savings rate is below 20% this period.');
  if (overdueLoans.length) insights.push(`${overdueLoans.length} repayment(s) are overdue.`);
  if (expectedMonthEndMinor < 0) insights.push('Projected month-end balance is negative — upcoming payments exceed expected funds.');
  const dupes = period.filter((t: any, i: number) => period.findIndex((x: any) => x.amountMinor === t.amountMinor && x.title === t.title && x._id !== t._id) >= 0);
  if (dupes.length) insights.push('Possible duplicate transactions detected this period.');
  if (!insights.length) insights.push('Add transactions to unlock personalised insights.');

  return {
    summary: {
      liquidBalanceMinor, totalBalanceMinor: liquidBalanceMinor, monthlyIncomeMinor, monthlyExpenseMinor,
      monthlySavingsMinor, savingsRate: savingsRate(monthlyIncomeMinor, monthlyExpenseMinor),
      monthlySalaryMinor: period.filter((t: any) => t.type === 'income' && /salary/i.test(t.category || t.title || '')).reduce((s: number, t: any) => s + Math.abs(t.amountMinor), 0),
      investmentsMinor, assetsMinor, liabilitiesMinor, netWorthMinor, receivablesMinor, payablesMinor,
      upcomingPaymentsMinor, creditCardOutstandingMinor, remainingBudgetMinor, safeToSpendTodayMinor,
      expectedMonthEndMinor, healthScore: health.score, healthBreakdown: health.breakdown,
    },
    charts: {
      incomeExpense: months, dailyExpenses, categorySpending, savingsTrend: months, netWorthTrend,
      budgetVsActual, lendingBorrowing: [{ name: 'Lent', amountMinor: receivablesMinor }, { name: 'Borrowed', amountMinor: payablesMinor }],
      cashFlowForecast: months.map((m, i) => ({ month: m.month, label: m.label, forecastMinor: liquidBalanceMinor + (i - 5) * Math.max(0, monthlySavingsMinor) })),
      heatmap: dailyExpenses,
    },
    recentTransactions: plain(data.transactions.slice(0, 10)),
    upcomingBills: plain(upcomingItems.slice(0, 10)),
    pendingRepayments: plain(data.loans.filter((l: any) => outstanding(l) > 0).slice(0, 10)),
    overdue: plain([...overdueLoans, ...overdueBills]),
    goals: plain(data.goals), topCategories: categorySpending.slice(0, 5), insights,
    _monthStart: start,
  };
}

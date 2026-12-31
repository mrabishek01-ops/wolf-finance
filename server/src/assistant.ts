import { formatINR, recognizedExpenses, recognizedIncome } from './accounting';

const CATEGORY_HINTS: [RegExp, string][] = [
  [/lunch|dinner|breakfast|food|restaurant|coffee|tea|snack/i, 'Food'],
  [/grocer|vegetable|milk|rice|supermarket/i, 'Groceries'],
  [/rent/i, 'Rent'], [/electric/i, 'Electricity'], [/internet|wifi|broadband/i, 'Internet'],
  [/recharge|mobile/i, 'Mobile recharge'], [/fuel|petrol|diesel/i, 'Fuel'],
  [/cab|uber|ola|bus|train|metro|transport/i, 'Transportation'],
  [/headphone|phone|laptop|electronics|gadget/i, 'Electronics'],
  [/cloth|shirt|shoes/i, 'Clothing'], [/medicine|doctor|hospital|medical/i, 'Medical'],
  [/movie|netflix|spotify|entertainment/i, 'Entertainment'], [/travel|flight|hotel|trip/i, 'Travel'],
  [/shop|amazon|flipkart/i, 'Shopping'],
];
export function parseQuickEntry(text: string, now = new Date()) {
  const t = String(text || '').trim();
  const lower = t.toLowerCase();
  let amountMinor = 0;
  const m = t.match(/(?:₹|rs\.?|inr)?\s*([\d,]+(?:\.\d+)?)\s*(k|thousand|lakh|lac|crore|cr)?\b/i);
  if (m) {
    let v = parseFloat(m[1].replace(/,/g, ''));
    const unit = (m[2] || '').toLowerCase();
    if (unit === 'k' || unit === 'thousand') v *= 1e3;
    if (unit === 'lakh' || unit === 'lac') v *= 1e5;
    if (unit === 'crore' || unit === 'cr') v *= 1e7;
    amountMinor = Math.round(v * 100);
  }
  let type = 'expense';
  if (/\b(lent|lend|loaned)\b/.test(lower)) type = 'lending';
  else if (/\b(borrowed|borrow)\b/.test(lower)) type = 'borrowing';
  else if (/\b(received|got|salary|income|credited)\b/.test(lower) && !/returned|repaid/.test(lower)) type = 'income';
  else if (/\b(saved|save|saving)\b/.test(lower)) type = 'goal_contribution';
  else if (/\b(returned|repaid me|paid me back)\b/.test(lower)) type = 'repayment_received';
  const date = new Date(now);
  if (/yesterday/.test(lower)) date.setDate(date.getDate() - 1);
  if (/tomorrow/.test(lower)) date.setDate(date.getDate() + 1);
  let contactName: string | undefined;
  const cm = t.match(/\b(?:lent|lend|borrowed from|from|to)\s+([A-Za-z][a-zA-Z]+)/i) || t.match(/\b([A-Za-z][a-zA-Z]+)\s+(?:returned|repaid)/i);
  if (cm && !/^(Upi|Cash|Card|Today|Yesterday)$/i.test(cm[1])) contactName = cm[1];
  const paymentMethod = /upi|gpay|phonepe|paytm/.test(lower) ? 'UPI'
    : /cash/.test(lower) ? 'Cash' : /credit card/.test(lower) ? 'Credit card'
    : /debit card|card/.test(lower) ? 'Debit card' : /net ?banking/.test(lower) ? 'Net banking' : undefined;
  const category = type === 'income' && /salary/.test(lower) ? 'Salary'
    : CATEGORY_HINTS.find(([re]) => re.test(t))?.[1] || (type === 'expense' ? 'Other' : undefined);
  const title = t.replace(/\s+/g, ' ').slice(0, 80) || 'Transaction';
  const confidence = amountMinor > 0 ? (type !== 'expense' || category !== 'Other' ? 0.9 : 0.7) : 0.3;
  return { draft: { type, amountMinor, title, category, date: date.toISOString(), paymentMethod, contactName, notes: t }, confidence };
}

export function answerQuestion(question: string, data: any): { answer: string; calculation: string } {
  const q = String(question || '').toLowerCase();
  const txs = data.transactions || [];
  const monthStart = data.monthStart as Date;
  const inMonth = txs.filter((t: any) => new Date(t.date) >= monthStart);
  const sum = (list: any[]) => list.reduce((s, t) => s + Math.abs(t.amountMinor || 0), 0);
  const catMatch = q.match(/spend(?:t)? on ([a-z ]+?)(?: this month|\?|$)/);
  if (/who owes|owes me|receivable/.test(q)) {
    const lent = (data.loans || []).filter((l: any) => l.direction === 'lent' && (l.outstandingMinor ?? l.amountMinor) > 0);
    if (!lent.length) return { answer: 'Nobody owes you money right now.', calculation: 'No lent loans with outstanding balance.' };
    return { answer: lent.map((l: any) => `${l.contactName || 'Contact'} owes you ${formatINR(l.outstandingMinor ?? l.amountMinor)}`).join('; ') + '.',
      calculation: `Total receivable ${formatINR(lent.reduce((s: number, l: any) => s + (l.outstandingMinor ?? l.amountMinor), 0))} across ${lent.length} loan(s).` };
  }
  if (/need to repay|i owe|payable|borrowed/.test(q)) {
    const bor = (data.loans || []).filter((l: any) => l.direction === 'borrowed' && (l.outstandingMinor ?? l.amountMinor) > 0);
    const total = bor.reduce((s: number, l: any) => s + (l.outstandingMinor ?? l.amountMinor), 0);
    return { answer: total ? `You need to repay ${formatINR(total)}.` : 'You have no outstanding borrowings.',
      calculation: bor.map((l: any) => `${l.contactName || 'Contact'}: ${formatINR(l.outstandingMinor ?? l.amountMinor)}`).join('; ') || 'No borrowed loans outstanding.' };
  }
  if (/afford|accommodate|can i buy/.test(q)) {
    const amt = parseQuickEntry(question).draft.amountMinor;
    const safe = data.summary?.safeToSpendTodayMinor ?? 0;
    const liquid = data.summary?.liquidBalanceMinor ?? 0;
    return { answer: amt <= liquid ? `Yes, a ${formatINR(amt)} purchase fits your liquid balance of ${formatINR(liquid)}${amt > safe ? ', though it exceeds today’s safe-to-spend amount' : ''}.`
      : `Not comfortably — ${formatINR(amt)} exceeds your liquid balance of ${formatINR(liquid)}.`,
      calculation: `Liquid ${formatINR(liquid)}; safe-to-spend today ${formatINR(safe)}; upcoming payments ${formatINR(data.summary?.upcomingPaymentsMinor ?? 0)}.` };
  }
  if (/net worth/.test(q)) return { answer: `Your net worth is ${formatINR(data.summary?.netWorthMinor ?? 0)}.`,
    calculation: `Assets ${formatINR(data.summary?.assetsMinor ?? 0)} − liabilities ${formatINR(data.summary?.liabilitiesMinor ?? 0)}.` };
  if (/upcoming bill|bills due/.test(q)) {
    const bills = data.upcomingBills || [];
    return { answer: bills.length ? bills.map((b: any) => `${b.title || b.name}: ${formatINR(b.amountMinor || 0)} due ${new Date(b.dueDate || b.date).toLocaleDateString('en-IN')}`).join('; ') + '.' : 'No upcoming bills recorded.',
      calculation: `${bills.length} upcoming bill(s) in the next 30 days.` };
  }
  if (/upi/.test(q)) {
    const list = inMonth.filter((t: any) => /upi/i.test(t.paymentMethod || '') && t.type === 'expense');
    return { answer: `You spent ${formatINR(sum(list))} through UPI this month.`, calculation: `${list.length} UPI expense transaction(s) this month.` };
  }
  if (/save|saved|saving/.test(q)) {
    const year = /year/.test(q);
    const list = year ? txs.filter((t: any) => new Date(t.date).getFullYear() === new Date().getFullYear()) : inMonth;
    const inc = recognizedIncome(list), exp = recognizedExpenses(list);
    return { answer: `You saved ${formatINR(inc - exp)} ${year ? 'this year' : 'this month'}.`,
      calculation: `Income ${formatINR(inc)} − expenses ${formatINR(exp)} = ${formatINR(inc - exp)}.` };
  }
  if (/salary going|where.*money|highest|most.*spend/.test(q) || catMatch) {
    if (catMatch && !/highest|most/.test(q)) {
      const cat = catMatch[1].trim();
      const list = inMonth.filter((t: any) => (t.category || '').toLowerCase().includes(cat) && t.type === 'expense');
      return { answer: `You spent ${formatINR(sum(list))} on ${cat} this month.`, calculation: `${list.length} matching expense(s).` };
    }
    const byCat = new Map<string, number>();
    inMonth.filter((t: any) => t.type === 'expense').forEach((t: any) => byCat.set(t.category || 'Other', (byCat.get(t.category || 'Other') || 0) + Math.abs(t.amountMinor)));
    const top = [...byCat.entries()].sort((a, b) => b[1] - a[1]);
    return { answer: top.length ? `Most of your spending this month went to ${top[0][0]} (${formatINR(top[0][1])}).` : 'No expenses recorded this month.',
      calculation: top.slice(0, 5).map(([c, v]) => `${c}: ${formatINR(v)}`).join('; ') || 'No data.' };
  }
  const inc = recognizedIncome(inMonth), exp = recognizedExpenses(inMonth);
  return { answer: `This month: income ${formatINR(inc)}, expenses ${formatINR(exp)}, savings ${formatINR(inc - exp)}, net worth ${formatINR(data.summary?.netWorthMinor ?? 0)}.`,
    calculation: 'Deterministic totals from your stored transactions; try asking about a category, UPI, bills, lending, or net worth.' };
}

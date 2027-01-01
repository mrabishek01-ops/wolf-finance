import { useQuery } from '@tanstack/react-query';

export type AnyRec = Record<string, any>;

export async function api<T = any>(path: string, opts: RequestInit = {}): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`/api${path}`, {
      credentials: 'include',
      headers: { 'Content-Type': 'application/json', ...(opts.headers || {}) },
      ...opts,
    });
  } catch {
    // Network-level failure (Safari shows this as "Load failed"), often the
    // free-tier server waking up or restarting during a deploy. Retry once.
    await new Promise(r => setTimeout(r, 2000));
    try {
      res = await fetch(`/api${path}`, {
        credentials: 'include',
        headers: { 'Content-Type': 'application/json', ...(opts.headers || {}) },
        ...opts,
      });
    } catch {
      throw new Error('Network error — the server may be waking up. Please try again in a few seconds.');
    }
  }
  const text = await res.text();
  let data: any = null;
  try { data = text ? JSON.parse(text) : null; } catch { data = { message: text }; }
  if (!res.ok) throw new Error(data?.message || data?.error || `Request failed (${res.status})`);
  return data as T;
}
export const post = (p: string, body?: any) => api(p, { method: 'POST', body: JSON.stringify(body ?? {}) });
export const put = (p: string, body?: any) => api(p, { method: 'PUT', body: JSON.stringify(body ?? {}) });
export const del = (p: string) => api(p, { method: 'DELETE' });

export function useResource(resource: string, params: Record<string, string> = {}, enabled = true) {
  const qs = new URLSearchParams(Object.entries(params).filter(([, v]) => v !== '' && v != null)).toString();
  return useQuery({
    queryKey: ['resource', resource, qs],
    queryFn: () => api<{ items: AnyRec[] }>(`/resources/${resource}${qs ? `?${qs}` : ''}`),
    enabled,
  });
}
export function useDashboard(from = '', to = '') {
  const qs = new URLSearchParams(Object.entries({ from, to }).filter(([, v]) => v)).toString();
  return useQuery({ queryKey: ['dashboard', qs], queryFn: () => api<any>(`/dashboard${qs ? `?${qs}` : ''}`) });
}

/** paise -> ₹ Indian format */
export function fmt(minor: any, privacy = false, currency = 'INR'): string {
  if (privacy) return '₹ ••••••';
  const n = Number(minor || 0) / 100;
  try {
    return new Intl.NumberFormat('en-IN', { style: 'currency', currency, maximumFractionDigits: n % 1 === 0 ? 0 : 2 }).format(n);
  } catch { return `₹${n.toLocaleString('en-IN')}`; }
}
export const fmtNum = (n: any) => Number(n || 0).toLocaleString('en-IN');
export const toMinor = (rupees: any) => Math.round(Number(rupees || 0) * 100);
export const fromMinor = (minor: any) => (Number(minor || 0) / 100).toString();

export function fmtDate(d: any): string {
  if (!d) return '—';
  const dt = new Date(d);
  if (isNaN(dt.getTime())) return String(d);
  return dt.toLocaleDateString('en-IN', { day: '2-digit', month: '2-digit', year: 'numeric', timeZone: 'Asia/Kolkata' });
}
export const dateInput = (d: any) => {
  if (!d) return '';
  const dt = new Date(d);
  return isNaN(dt.getTime()) ? '' : dt.toISOString().slice(0, 10);
};
export const todayISO = () => new Date().toISOString();
export const titleOf = (it: AnyRec) => it.title || it.name || it.employer || it.contactName || it.merchant || it.itemName || it.category || 'Untitled';
export const amountOf = (it: AnyRec) =>
  it.amountMinor ?? it.balanceMinor ?? it.outstandingMinor ?? it.currentValueMinor ?? it.targetMinor ?? it.netMinor ?? it.salePriceMinor ?? it.valueMinor ?? 0;
export const dateOf = (it: AnyRec) => it.date || it.dueDate || it.expectedDate || it.receivedDate || it.purchaseDate || it.targetDate || it.createdAt;

export const PAYMENT_METHODS = ['UPI', 'Cash', 'Debit card', 'Credit card', 'Net banking', 'Bank transfer', 'Wallet', 'Cheque', 'Other'];
export const CATEGORIES = ['Food','Groceries','Rent','Electricity','Water','Internet','Mobile recharge','Fuel','Transportation','Shopping','Clothing','Electronics','Medical','Education','Entertainment','Travel','Family','Pets','Insurance','EMI','Subscriptions','Personal care','Maintenance','Donations','Business','Salary','Interest','Other'];
export const TX_TYPES = ['income','expense','transfer','lending','borrowing','repayment_received','repayment_paid','investment_buy','investment_sell','credit_card_purchase','credit_card_payment','refund','opening','goal_contribution','goal_withdrawal','interest_income','interest_expense','fee'];

export function download(name: string, content: string, type = 'application/json') {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([content], { type }));
  a.download = name; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}
export const uid = () => Math.random().toString(36).slice(2) + Date.now().toString(36);

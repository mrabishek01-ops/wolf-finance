import React, { useMemo, useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Plus, Search, Pencil, Trash2, Copy, MessageCircle, Download, Upload, Send, Sparkles,
  Calculator, FileText, Printer, RotateCcw, HandCoins, TrendingUp, TrendingDown,
} from 'lucide-react';
import { api, post, put, del, useResource, useDashboard, fmt, fmtDate, fmtNum, toMinor, fromMinor, dateInput, titleOf, amountOf, dateOf, PAYMENT_METHODS, CATEGORIES, TX_TYPES, download, uid, AnyRec } from './lib';
import { Button, Card, Input, Badge, Field, Dialog, Confirm, Skeleton, Empty, PageHead, useToast } from './ui';

/* ================= config-driven CRUD ================= */
type F = { key: string; label: string; kind?: 'text'|'money'|'number'|'date'|'select'|'textarea'|'checkbox'|'account'|'contact'|'category'|'payment'; options?: string[]; required?: boolean };
const money = (key: string, label: string, required = false): F => ({ key, label: `${label} (₹)`, kind: 'money', required });
const sel = (key: string, label: string, options: string[]): F => ({ key, label, kind: 'select', options });
const dateF = (key = 'date', label = 'Date'): F => ({ key, label, kind: 'date' });
const STATUS = ['active','pending','confirmed','paid','partially_paid','overdue','settled','completed','cancelled','archived'];

export type ModuleDef = {
  title: string; sub: string; resource: string; fields: F[];
  preset?: AnyRec; filter?: (it: AnyRec) => boolean; accent?: string;
  stats?: (items: AnyRec[], privacy: boolean) => { label: string; value: string; color?: string }[];
  progress?: (it: AnyRec) => number | null;
};
const txFields: F[] = [
  { key: 'title', label: 'Title', required: true }, sel('type', 'Type', TX_TYPES), money('amountMinor', 'Amount', true),
  { key: 'category', label: 'Category', kind: 'category' }, { key: 'subcategory', label: 'Subcategory' },
  { key: 'merchant', label: 'Merchant / shop' }, { key: 'itemName', label: 'Item name' },
  { key: 'quantity', label: 'Quantity', kind: 'number' }, money('unitPriceMinor', 'Unit price'),
  money('discountMinor', 'Discount'), money('taxMinor', 'Tax'),
  { key: 'paymentMethod', label: 'Payment method', kind: 'payment' },
  { key: 'accountId', label: 'Account', kind: 'account' }, { key: 'toAccountId', label: 'To account (transfer)', kind: 'account' },
  { key: 'contactId', label: 'Contact', kind: 'contact' }, dateF(),
  sel('status', 'Status', ['confirmed','pending','cancelled']),
  { key: 'essential', label: 'Essential', kind: 'checkbox' }, { key: 'reimbursable', label: 'Reimbursable', kind: 'checkbox' },
  { key: 'recurring', label: 'Recurring', kind: 'checkbox' }, { key: 'tags', label: 'Tags (comma separated)' },
  { key: 'notes', label: 'Notes', kind: 'textarea' },
];
const sum = (items: AnyRec[], k: string) => items.reduce((a, i) => a + Number(i[k] || 0), 0);

export const MODULES: Record<string, ModuleDef> = {
  transactions: { title: 'Transactions', sub: 'Every income, expense, transfer and ledger movement.', resource: 'transactions', fields: txFields, accent: '#10b981',
    stats: (i, p) => [{ label: 'Income', value: fmt(sum(i.filter(x => x.type === 'income'), 'amountMinor'), p), color: '#10b981' }, { label: 'Expenses', value: fmt(sum(i.filter(x => x.type === 'expense'), 'amountMinor'), p), color: '#fb7185' }, { label: 'Records', value: fmtNum(i.length) }] },
  expenses: { title: 'Expenses', sub: 'Track spending by category, merchant and payment method.', resource: 'transactions', fields: txFields, preset: { type: 'expense' }, filter: i => i.type === 'expense' || i.type === 'credit_card_purchase', accent: '#fb7185',
    stats: (i, p) => [{ label: 'Total spent', value: fmt(sum(i, 'amountMinor'), p), color: '#fb7185' }, { label: 'This month', value: fmt(sum(i.filter(x => new Date(dateOf(x)).getMonth() === new Date().getMonth()), 'amountMinor'), p) }, { label: 'Records', value: fmtNum(i.length) }] },
  transfers: { title: 'Transfers', sub: 'Move money between your own accounts — never counted as income or expense.', resource: 'transactions', fields: txFields, preset: { type: 'transfer' }, filter: i => i.type === 'transfer' },
  accounts: { title: 'Accounts & Wallets', sub: 'Bank accounts, cash, wallets, cards, FD/RD and investment accounts. Never enter banking passwords, PINs, OTPs or full card numbers.', resource: 'accounts', accent: '#38bdf8',
    fields: [{ key: 'name', label: 'Account nickname', required: true }, { key: 'bankName', label: 'Bank name' },
      sel('type', 'Type', ['bank','savings','current','cash','wallet','credit_card','fixed_deposit','recurring_deposit','investment','other']),
      money('openingBalanceMinor', 'Opening balance'), money('balanceMinor', 'Current balance'), { key: 'last4', label: 'Last 4 digits' },
      money('creditLimitMinor', 'Credit limit (cards)'), dateF('statementDate', 'Statement date'), dateF('dueDate', 'Due date'),
      { key: 'color', label: 'Colour (hex)' }, { key: 'currency', label: 'Currency' }, { key: 'archived', label: 'Archived', kind: 'checkbox' }, { key: 'notes', label: 'Notes', kind: 'textarea' }],
    stats: (i, p) => [{ label: 'Total balance', value: fmt(sum(i.filter(x => !x.archived), 'balanceMinor'), p), color: '#10b981' }, { label: 'Accounts', value: fmtNum(i.length) }] },
  budgets: { title: 'Budgets', sub: 'Daily, weekly, monthly and category budgets with overspend alerts.', resource: 'budgets', accent: '#fb923c',
    fields: [{ key: 'name', label: 'Budget name', required: true }, money('amountMinor', 'Budget amount', true),
      sel('period', 'Period', ['daily','weekly','monthly','yearly','custom']), { key: 'category', label: 'Category', kind: 'category' },
      dateF('date', 'Start date'), dateF('dueDate', 'End date'), { key: 'rollover', label: 'Rollover unused', kind: 'checkbox' }, { key: 'notes', label: 'Notes', kind: 'textarea' }],
    stats: (i, p) => [{ label: 'Total budgeted', value: fmt(sum(i, 'amountMinor'), p) }, { label: 'Budgets', value: fmtNum(i.length) }] },
  goals: { title: 'Savings & Goals', sub: 'Goal-based savings without double-counting transfers between your accounts.', resource: 'goals', accent: '#10b981',
    fields: [{ key: 'name', label: 'Goal name', required: true }, money('targetMinor', 'Target amount', true), money('currentMinor', 'Saved so far'),
      dateF('targetDate', 'Target date'), sel('priority', 'Priority', ['high','medium','low']), money('monthlyContributionMinor', 'Monthly contribution'),
      { key: 'accountId', label: 'Linked account', kind: 'account' }, { key: 'notes', label: 'Notes', kind: 'textarea' }],
    progress: i => i.targetMinor ? Math.min(100, (Number(i.currentMinor || 0) / Number(i.targetMinor)) * 100) : null,
    stats: (i, p) => [{ label: 'Saved', value: fmt(sum(i, 'currentMinor'), p), color: '#10b981' }, { label: 'Target', value: fmt(sum(i, 'targetMinor'), p) }, { label: 'Goals', value: fmtNum(i.length) }] },
  investments: { title: 'Investments', sub: 'Manual valuation tracking — no fake live prices. Update values yourself or via a configured provider.', resource: 'investments', accent: '#a78bfa',
    fields: [{ key: 'name', label: 'Investment name', required: true },
      sel('assetType', 'Asset type', ['stocks','mutual_fund','sip','fixed_deposit','recurring_deposit','gold','silver','crypto','real_estate','epf','ppf','nps','bonds','other']),
      { key: 'quantity', label: 'Quantity / units', kind: 'number' }, money('investedMinor', 'Invested amount', true), money('currentValueMinor', 'Current value'),
      dateF('purchaseDate', 'Purchase date'), dateF('maturityDate', 'Maturity date'), { key: 'accountId', label: 'Account', kind: 'account' }, { key: 'notes', label: 'Notes', kind: 'textarea' }],
    stats: (i, p) => { const inv = sum(i, 'investedMinor'), cur = sum(i, 'currentValueMinor'); return [
      { label: 'Invested', value: fmt(inv, p), color: '#a78bfa' }, { label: 'Current value', value: fmt(cur, p) },
      { label: 'Gain / loss', value: fmt(cur - inv, p), color: cur >= inv ? '#10b981' : '#fb7185' },
      { label: 'Return', value: inv ? `${(((cur - inv) / inv) * 100).toFixed(1)}%` : '—' }]; } },
  contacts: { title: 'Contacts', sub: 'People you lend to, borrow from or split expenses with.', resource: 'contacts',
    fields: [{ key: 'name', label: 'Name', required: true }, { key: 'phone', label: 'Phone (with country code)' }, { key: 'email', label: 'Email' },
      { key: 'relationship', label: 'Relationship' }, { key: 'notes', label: 'Notes', kind: 'textarea' }] },
  'money-lent': { title: 'Money Lent', sub: 'Principal lent is a receivable, not an expense. Only interest received counts as income.', resource: 'person-loans', preset: { direction: 'lent' }, filter: i => i.direction === 'lent', accent: '#10b981', fields: loanFields('lent'),
    stats: (i, p) => [{ label: 'Outstanding to receive', value: fmt(sum(i, 'outstandingMinor'), p), color: '#10b981' }, { label: 'Total lent', value: fmt(sum(i, 'amountMinor'), p) }, { label: 'Active', value: fmtNum(i.filter(x => Number(x.outstandingMinor) > 0).length) }] },
  'money-borrowed': { title: 'Money Borrowed', sub: 'Borrowed principal is a liability, not income. Only interest/fees are expenses.', resource: 'person-loans', preset: { direction: 'borrowed' }, filter: i => i.direction === 'borrowed', accent: '#fb7185', fields: loanFields('borrowed'),
    stats: (i, p) => [{ label: 'Outstanding to pay', value: fmt(sum(i, 'outstandingMinor'), p), color: '#fb7185' }, { label: 'Total borrowed', value: fmt(sum(i, 'amountMinor'), p) }, { label: 'Active', value: fmtNum(i.filter(x => Number(x.outstandingMinor) > 0).length) }] },
  debts: { title: 'Loans & EMI', sub: 'Personal, home, vehicle, education and gold loans with EMI tracking.', resource: 'debts', filter: i => i.debtType !== 'credit_card', accent: '#fb923c', fields: debtFields(),
    stats: (i, p) => [{ label: 'Outstanding', value: fmt(sum(i, 'outstandingMinor'), p), color: '#fb923c' }, { label: 'Monthly EMI', value: fmt(sum(i, 'emiMinor'), p) }] },
  'credit-cards': { title: 'Credit Cards', sub: 'Purchases count as expenses when recorded; bill payments reduce liability without duplicating them.', resource: 'debts', preset: { debtType: 'credit_card' }, filter: i => i.debtType === 'credit_card', accent: '#a78bfa', fields: debtFields(),
    progress: i => i.creditLimitMinor ? Math.min(100, (Number(i.outstandingMinor || 0) / Number(i.creditLimitMinor)) * 100) : null,
    stats: (i, p) => [{ label: 'Outstanding', value: fmt(sum(i, 'outstandingMinor'), p), color: '#fb7185' }, { label: 'Total limit', value: fmt(sum(i, 'creditLimitMinor'), p) }] },
  purchases: { title: 'Purchases', sub: 'Products, warranty and return deadlines, inventory purchases.', resource: 'purchases',
    fields: [{ key: 'name', label: 'Product name', required: true }, money('amountMinor', 'Purchase price', true), { key: 'quantity', label: 'Quantity', kind: 'number' },
      dateF(), { key: 'sellerName', label: 'Seller' }, { key: 'paymentMethod', label: 'Payment method', kind: 'payment' },
      { key: 'accountId', label: 'Account', kind: 'account' }, dateF('warrantyExpiry', 'Warranty expiry'), dateF('returnDeadline', 'Return deadline'),
      money('valueMinor', 'Current estimated value'), { key: 'serialNumber', label: 'Serial number' },
      { key: 'inventory', label: 'Business inventory', kind: 'checkbox' }, sel('status', 'Status', ['active','available','sold','returned','archived']), { key: 'notes', label: 'Notes', kind: 'textarea' }],
    stats: (i, p) => [{ label: 'Total purchases', value: fmt(sum(i, 'amountMinor'), p) }, { label: 'Items', value: fmtNum(i.length) }] },
  sales: { title: 'Sales', sub: 'Net profit = selling price − purchase cost − selling expenses. Full sale value is not profit.', resource: 'sales', accent: '#10b981',
    fields: [{ key: 'name', label: 'Product name', required: true }, money('costMinor', 'Original purchase cost'), money('salePriceMinor', 'Selling price', true),
      money('expensesMinor', 'Selling expenses (delivery/commission)'), money('amountMinor', 'Payment received'), { key: 'quantity', label: 'Quantity', kind: 'number' },
      dateF(), { key: 'buyerName', label: 'Buyer name' }, { key: 'buyerContact', label: 'Buyer contact' }, { key: 'platform', label: 'Platform' },
      { key: 'accountId', label: 'Account', kind: 'account' }, { key: 'inventory', label: 'Business inventory sale', kind: 'checkbox' },
      sel('status', 'Payment status', ['paid','pending','partially_paid','cancelled']), { key: 'notes', label: 'Notes', kind: 'textarea' }],
    stats: (i, p) => { const rev = sum(i, 'salePriceMinor'), profit = i.reduce((a, x) => a + Number(x.salePriceMinor || 0) - Number(x.costMinor || 0) - Number(x.expensesMinor || 0), 0);
      return [{ label: 'Revenue', value: fmt(rev, p) }, { label: 'Net profit', value: fmt(profit, p), color: profit >= 0 ? '#10b981' : '#fb7185' }, { label: 'Margin', value: rev ? `${((profit / rev) * 100).toFixed(1)}%` : '—' }]; } },
  inventory: { title: 'Inventory', sub: 'Available stock from business purchases.', resource: 'purchases', preset: { inventory: true }, filter: i => i.inventory && i.status !== 'sold',
    fields: [{ key: 'name', label: 'Product name', required: true }, money('amountMinor', 'Cost price', true), { key: 'quantity', label: 'Stock quantity', kind: 'number' },
      dateF(), { key: 'sellerName', label: 'Supplier' }, sel('status', 'Status', ['available','sold','archived']), { key: 'notes', label: 'Notes', kind: 'textarea' }],
    stats: (i, p) => [{ label: 'Stock value', value: fmt(i.reduce((a, x) => a + Number(x.amountMinor || 0) * Number(x.quantity || 1), 0), p) }, { label: 'Products', value: fmtNum(i.length) }] },
  bills: { title: 'Bills', sub: 'Rent, utilities, EMI and recurring bills with due dates.', resource: 'bills', accent: '#fb923c',
    fields: [{ key: 'title', label: 'Bill title', required: true }, money('amountMinor', 'Amount', true), { key: 'category', label: 'Category', kind: 'category' },
      dateF('dueDate', 'Due date'), sel('recurrence', 'Recurrence', ['once','daily','weekly','monthly','yearly']),
      { key: 'accountId', label: 'Pay from account', kind: 'account' }, sel('status', 'Status', ['pending','paid','overdue','cancelled']), { key: 'notes', label: 'Notes', kind: 'textarea' }],
    stats: (i, p) => [{ label: 'Pending', value: fmt(sum(i.filter(x => x.status !== 'paid'), 'amountMinor'), p), color: '#fb923c' }, { label: 'Bills', value: fmtNum(i.length) }] },
  subscriptions: { title: 'Subscriptions', sub: 'Renewals, free trials and monthly-equivalent cost.', resource: 'subscriptions',
    fields: [{ key: 'name', label: 'Subscription name', required: true }, money('amountMinor', 'Amount', true),
      sel('billingFrequency', 'Billing frequency', ['weekly','monthly','quarterly','yearly']), dateF('dueDate', 'Next renewal date'),
      dateF('trialExpiry', 'Free trial expiry'), { key: 'accountId', label: 'Payment account', kind: 'account' },
      { key: 'autoRenew', label: 'Auto-renewal', kind: 'checkbox' }, { key: 'cancellationLink', label: 'Cancellation link' },
      sel('status', 'Status', ['active','paused','cancelled']), { key: 'notes', label: 'Notes', kind: 'textarea' }],
    stats: (i, p) => { const monthly = i.filter(x => x.status !== 'cancelled').reduce((a, x) => a + Number(x.amountMinor || 0) / ({ weekly: 0.23, monthly: 1, quarterly: 3, yearly: 12 } as any)[x.billingFrequency || 'monthly'], 0);
      return [{ label: 'Monthly equivalent', value: fmt(monthly, p), color: '#fb923c' }, { label: 'Yearly equivalent', value: fmt(monthly * 12, p) }, { label: 'Active', value: fmtNum(i.filter(x => x.status === 'active' || !x.status).length) }]; } },
  reminders: { title: 'Reminders', sub: 'Salary, bills, repayments, renewals and custom reminders.', resource: 'reminders', accent: '#fb923c',
    fields: [{ key: 'title', label: 'Title', required: true }, money('amountMinor', 'Amount'), dateF('date', 'Date'), { key: 'time', label: 'Time (HH:MM)' },
      { key: 'category', label: 'Category', kind: 'category' }, sel('priority', 'Priority', ['high','medium','low']),
      sel('recurrence', 'Recurrence', ['once','daily','weekly','monthly','yearly']),
      { key: 'contactName', label: 'Linked person' }, sel('status', 'Status', ['pending','completed','snoozed','cancelled']), { key: 'notes', label: 'Description', kind: 'textarea' }],
    stats: (i) => [{ label: 'Pending', value: fmtNum(i.filter(x => x.status !== 'completed').length), color: '#fb923c' },
      { label: 'Overdue', value: fmtNum(i.filter(x => x.status !== 'completed' && new Date(dateOf(x)) < new Date()).length), color: '#fb7185' }] },
  wishlist: { title: 'Wishlist', sub: 'Planned purchases with affordability in mind.', resource: 'wishlist',
    fields: [{ key: 'name', label: 'Item name', required: true }, money('amountMinor', 'Expected price', true), sel('priority', 'Priority', ['high','medium','low']),
      dateF('dueDate', 'Wanted by'), { key: 'notes', label: 'Notes / link', kind: 'textarea' }, sel('status', 'Status', ['active','purchased','cancelled'])] },
  salaries: { title: 'Salary', sub: 'Expected salary does not increase balances until confirmed as received.', resource: 'salaries', accent: '#10b981',
    fields: [{ key: 'employer', label: 'Employer', required: true }, money('grossMinor', 'Gross salary'), money('basicMinor', 'Basic'), money('hraMinor', 'HRA'),
      money('allowancesMinor', 'Allowances'), money('bonusMinor', 'Bonus / incentives'), money('deductionsMinor', 'Deductions (PF, tax, PT)'),
      money('netMinor', 'Net salary', true), dateF('expectedDate', 'Expected date'), dateF('receivedDate', 'Received date'),
      { key: 'accountId', label: 'Credited account', kind: 'account' }, sel('status', 'Status', ['expected','received','pending']), { key: 'notes', label: 'Notes', kind: 'textarea' }],
    stats: (i, p) => [{ label: 'Received', value: fmt(sum(i.filter(x => x.status === 'received'), 'netMinor'), p), color: '#10b981' }, { label: 'Expected', value: fmt(sum(i.filter(x => x.status !== 'received'), 'netMinor'), p), color: '#fb923c' }] },
  'income-sources': { title: 'Income Sources', sub: 'Freelance, business, rental, interest, dividend and other income.', resource: 'income-sources', accent: '#10b981',
    fields: [{ key: 'name', label: 'Source name', required: true }, sel('type', 'Type', ['freelance','business','rental','interest','dividend','cashback','gift','other']),
      money('amountMinor', 'Amount', true), dateF(), { key: 'accountId', label: 'Account', kind: 'account' },
      { key: 'recurring', label: 'Recurring', kind: 'checkbox' }, sel('status', 'Status', ['received','expected','pending']), { key: 'notes', label: 'Notes', kind: 'textarea' }],
    stats: (i, p) => [{ label: 'Total income', value: fmt(sum(i, 'amountMinor'), p), color: '#10b981' }] },
  categories: { title: 'Categories', sub: 'Custom categories with colours for transactions and budgets.', resource: 'categories',
    fields: [{ key: 'name', label: 'Category name', required: true }, sel('type', 'Type', ['expense','income','both']), { key: 'color', label: 'Colour (hex)' }, { key: 'icon', label: 'Icon name' }] },
  groups: { title: 'Split Expenses & Groups', sub: 'Group expenses and settlements with friends or family.', resource: 'groups',
    fields: [{ key: 'name', label: 'Group / expense name', required: true }, money('amountMinor', 'Total amount'), dateF(),
      { key: 'members', label: 'Members (comma separated)' }, sel('status', 'Status', ['active','settled','pending']), { key: 'notes', label: 'Notes', kind: 'textarea' }] },
  diary: { title: 'Financial Diary', sub: 'Daily notes, no-spend days and money reflections.', resource: 'diary',
    fields: [{ key: 'title', label: 'Title', required: true }, dateF(), { key: 'noSpend', label: 'No-spend day', kind: 'checkbox' }, { key: 'notes', label: 'Entry', kind: 'textarea' }] },
  templates: { title: 'Transaction Templates', sub: 'Favourite and recurring transaction templates.', resource: 'templates',
    fields: [{ key: 'name', label: 'Template name', required: true }, sel('type', 'Type', TX_TYPES), money('amountMinor', 'Amount'),
      { key: 'category', label: 'Category', kind: 'category' }, { key: 'paymentMethod', label: 'Payment method', kind: 'payment' }, { key: 'notes', label: 'Notes', kind: 'textarea' }] },
  notifications: { title: 'Notifications', sub: 'In-app notification history.', resource: 'notifications',
    fields: [{ key: 'title', label: 'Title', required: true }, sel('status', 'Status', ['unread','read']), { key: 'notes', label: 'Message', kind: 'textarea' }] },
};
function loanFields(dir: string): F[] {
  return [
    { key: 'contactName', label: dir === 'lent' ? 'Person you lent to' : 'Person you borrowed from', required: true },
    { key: 'contactId', label: 'Linked contact', kind: 'contact' },
    money('amountMinor', 'Principal amount', true), money('outstandingMinor', 'Outstanding remaining'),
    { key: 'interestRate', label: 'Interest rate % p.a.', kind: 'number' },
    sel('interestMethod', 'Interest method', ['none','simple','compound','flat']),
    dateF('date', 'Transaction date'), dateF('dueDate', 'Due date'), { key: 'purpose', label: 'Purpose' },
    { key: 'paymentMethod', label: 'Payment method', kind: 'payment' }, { key: 'accountId', label: 'Linked account', kind: 'account' },
    sel('status', 'Status', ['pending','partially_paid','overdue','settled','written_off']), { key: 'notes', label: 'Notes / dispute notes', kind: 'textarea' },
  ];
}
function debtFields(): F[] {
  return [
    { key: 'name', label: 'Name (bank / card)', required: true },
    sel('debtType', 'Type', ['personal','home','vehicle','education','gold','credit_card','bnpl','other']),
    money('principalMinor', 'Principal / total due'), money('outstandingMinor', 'Outstanding', true),
    { key: 'interestRate', label: 'Interest rate % p.a.', kind: 'number' }, money('emiMinor', 'EMI / minimum due'),
    { key: 'tenureMonths', label: 'Tenure (months)', kind: 'number' }, money('creditLimitMinor', 'Credit limit (cards)'),
    money('minimumDueMinor', 'Minimum amount due'), dateF('dueDate', 'EMI / payment due date'),
    dateF('statementDate', 'Statement date'), { key: 'accountId', label: 'Pay from account', kind: 'account' },
    sel('status', 'Status', ['active','paid','closed','overdue']), { key: 'notes', label: 'Notes', kind: 'textarea' },
  ];
}

/* ---------- generic CRUD page ---------- */
export function CrudPage({ def, privacy, navigate }: { def: ModuleDef; privacy: boolean; navigate: (p: string) => void }) {
  const toast = useToast(); const qc = useQueryClient();
  const [search, setSearch] = useState(''); const [status, setStatus] = useState('');
  const [editing, setEditing] = useState<AnyRec | null>(null); const [open, setOpen] = useState(false);
  const [confirmDel, setConfirmDel] = useState<AnyRec | null>(null);
  const [sortDesc, setSortDesc] = useState(true);
  const q = useResource(def.resource, { search, status, limit: '500' });
  const accounts = useResource('accounts'); const contacts = useResource('contacts');
  const items = useMemo(() => {
    let list = (q.data?.items || []).filter(i => !def.filter || def.filter(i));
    list = [...list].sort((a, b) => (new Date(dateOf(a)).getTime() - new Date(dateOf(b)).getTime()) * (sortDesc ? -1 : 1));
    return list;
  }, [q.data, def, sortDesc]);
  const invalidate = () => { qc.invalidateQueries({ queryKey: ['resource'] }); qc.invalidateQueries({ queryKey: ['dashboard'] }); };
  const save = useMutation({
    mutationFn: (body: AnyRec) => editing?._id ? put(`/resources/${def.resource}/${editing._id}`, body) : post(`/resources/${def.resource}`, { ...body, idempotencyKey: uid() }),
    onSuccess: () => { toast(editing ? 'Updated successfully' : 'Added successfully'); setOpen(false); setEditing(null); invalidate(); },
    onError: (e: any) => toast(e.message, false),
  });
  const remove = useMutation({
    mutationFn: (id: string) => del(`/resources/${def.resource}/${id}`),
    onSuccess: () => { toast('Deleted — balances reconciled'); setConfirmDel(null); invalidate(); },
    onError: (e: any) => toast(e.message, false),
  });
  const duplicate = async (it: AnyRec) => {
    const { _id, id, createdAt, updatedAt, deletedAt, userId, ...rest } = it;
    try { await post(`/resources/${def.resource}`, { ...rest, title: rest.title ? `${rest.title} (copy)` : rest.title, idempotencyKey: uid() }); toast('Duplicated'); invalidate(); }
    catch (e: any) { toast(e.message, false); }
  };
  const isLoan = def.resource === 'person-loans';
  return (
    <div>
      <PageHead title={def.title} sub={def.sub}>
        <Button onClick={() => { setEditing(null); setOpen(true); }}><Plus size={17} /> Add</Button>
      </PageHead>
      {def.stats && (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 mb-5">
          {def.stats(items, privacy).map(s => (
            <Card key={s.label} className="p-4 fade-up"><div className="muted text-xs font-bold uppercase tracking-wide">{s.label}</div>
              <div className="text-xl sm:text-2xl font-black mt-1" style={s.color ? { color: s.color } : undefined}>{s.value}</div></Card>
          ))}
        </div>
      )}
      <Card className="p-3 mb-4 flex flex-wrap gap-2 items-center">
        <div className="relative flex-1 min-w-[180px]"><Search size={17} className="absolute left-3 top-3 muted" />
          <input className="input pl-9" placeholder={`Search ${def.title.toLowerCase()}…`} value={search} onChange={e => setSearch(e.target.value)} aria-label="Search" /></div>
        <select className="input w-auto" value={status} onChange={e => setStatus(e.target.value)} aria-label="Filter by status">
          <option value="">All statuses</option>{STATUS.map(s => <option key={s} value={s}>{s.replace('_', ' ')}</option>)}
        </select>
        <Button variant="ghost" size="sm" onClick={() => setSortDesc(s => !s)}>{sortDesc ? 'Newest first' : 'Oldest first'}</Button>
      </Card>
      {q.isLoading ? <div className="grid sm:grid-cols-2 gap-3">{[1,2,3,4].map(i => <Skeleton key={i} />)}</div>
        : q.isError ? <Empty title="Could not load data" body={(q.error as any)?.message} action={<Button onClick={() => q.refetch()}>Retry</Button>} />
        : items.length === 0 ? <Empty title={`No ${def.title.toLowerCase()} yet`} body="Your real records will appear here once you add them."
            action={<Button onClick={() => { setEditing(null); setOpen(true); }}><Plus size={16} /> Add first record</Button>} />
        : (
          <div className="grid md:grid-cols-2 xl:grid-cols-3 gap-3">
            {items.map(it => {
              const prog = def.progress?.(it);
              const overdue = it.dueDate && new Date(it.dueDate) < new Date() && !['settled','paid','completed','closed'].includes(it.status);
              return (
                <Card key={it._id || it.id} className="p-4 fade-up">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="font-extrabold truncate">{titleOf(it)}</div>
                      <div className="muted text-xs mt-0.5">{[it.category, it.type, it.assetType, it.debtType, it.bankName, it.purpose].filter(Boolean).join(' · ') || def.title}</div>
                    </div>
                    <div className="text-right shrink-0">
                      <div className="font-black" style={def.accent ? { color: def.accent } : undefined}>
                        {isLoan ? fmt(it.outstandingMinor ?? it.amountMinor, privacy) : fmt(amountOf(it), privacy)}</div>
                      {isLoan && <div className="muted text-[11px]">remaining of {fmt(it.amountMinor, privacy)}</div>}
                      {def.resource === 'sales' && <div className="text-[11px] font-bold" style={{ color: (Number(it.salePriceMinor||0)-Number(it.costMinor||0)-Number(it.expensesMinor||0)) >= 0 ? '#10b981' : '#fb7185' }}>
                        profit {fmt(Number(it.salePriceMinor||0)-Number(it.costMinor||0)-Number(it.expensesMinor||0), privacy)}</div>}
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-1.5 mt-3">
                    <Badge>{fmtDate(dateOf(it))}</Badge>
                    {it.dueDate && <Badge color={overdue ? '#fb7185' : '#fb923c'}>{overdue ? 'Overdue · ' : 'Due '}{fmtDate(it.dueDate)}</Badge>}
                    {it.status && <Badge color={['settled','paid','received','completed'].includes(it.status) ? '#10b981' : undefined}>{String(it.status).replace('_', ' ')}</Badge>}
                    {it.paymentMethod && <Badge>{it.paymentMethod}</Badge>}
                    {it.merchant && <Badge>{it.merchant}</Badge>}
                    {it.last4 && <Badge>••{it.last4}</Badge>}
                  </div>
                  {prog != null && <div className="mt-3"><div className="h-2.5 rounded-full bg-white/10 overflow-hidden">
                    <div className="h-full rounded-full" style={{ width: `${prog}%`, background: 'linear-gradient(90deg,#059669,#a78bfa)' }} /></div>
                    <div className="muted text-xs mt-1">{prog.toFixed(0)}% {def.resource === 'goals' ? `· ${fmt(it.currentMinor, privacy)} of ${fmt(it.targetMinor, privacy)}` : 'utilised'}</div></div>}
                  {it.notes && <p className="muted text-sm mt-2 line-clamp-2">{it.notes}</p>}
                  <div className="flex flex-wrap gap-1.5 mt-4">
                    <Button variant="ghost" size="sm" onClick={() => { setEditing(it); setOpen(true); }}><Pencil size={14} /> Edit</Button>
                    <Button variant="ghost" size="sm" onClick={() => duplicate(it)}><Copy size={14} /> Duplicate</Button>
                    {isLoan && Number(it.outstandingMinor) > 0 && <LoanActions loan={it} privacy={privacy} contacts={contacts.data?.items || []} onDone={invalidate} />}
                    <Button variant="ghost" size="sm" className="!text-rose-400" onClick={() => setConfirmDel(it)}><Trash2 size={14} /> Delete</Button>
                  </div>
                </Card>
              );
            })}
          </div>
        )}
      <RecordForm open={open} def={def} editing={editing} accounts={accounts.data?.items || []} contacts={contacts.data?.items || []}
        busy={save.isPending} onClose={() => setOpen(false)} onSubmit={(b: AnyRec) => save.mutate(b)} />
      <Confirm open={!!confirmDel} title="Delete this record?" body={`"${confirmDel ? titleOf(confirmDel) : ''}" will be soft-deleted and related balances reconciled.`}
        busy={remove.isPending} onCancel={() => setConfirmDel(null)} onConfirm={() => remove.mutate(confirmDel._id || confirmDel.id)} />
    </div>
  );
}

function RecordForm({ open, def, editing, accounts, contacts, onClose, onSubmit, busy }: any) {
  const schema = z.record(z.any());
  const defaults = useMemo(() => {
    const d: AnyRec = { ...(def.preset || {}) };
    def.fields.forEach((f: F) => {
      const v = editing ? editing[f.key] : d[f.key];
      if (f.kind === 'money') d[f.key] = v != null ? fromMinor(v) : '';
      else if (f.kind === 'date') d[f.key] = dateInput(v || (f.key === 'date' ? new Date() : ''));
      else if (f.kind === 'checkbox') d[f.key] = !!v;
      else d[f.key] = v ?? (f.options ? f.options[0] : '');
    });
    return d;
  }, [editing, def, open]);
  const { register, handleSubmit, formState } = useForm({ resolver: zodResolver(schema), values: defaults });
  const submit = (vals: AnyRec) => {
    const body: AnyRec = { ...(def.preset || {}) };
    def.fields.forEach((f: F) => {
      let v = vals[f.key];
      if (v === '' || v == null) return;
      if (f.kind === 'money') v = toMinor(v);
      else if (f.kind === 'number') v = Number(v);
      else if (f.kind === 'date') v = new Date(v).toISOString();
      else if (f.key === 'tags' || f.key === 'members') v = String(v).split(',').map(s => s.trim()).filter(Boolean);
      body[f.key] = v;
    });
    if (def.resource === 'person-loans' && body.outstandingMinor == null && !editing) body.outstandingMinor = body.amountMinor;
    onSubmit(body);
  };
  return (
    <Dialog open={open} onClose={onClose} title={`${editing ? 'Edit' : 'Add'} — ${def.title}`} wide>
      <form onSubmit={handleSubmit(submit)} className="grid sm:grid-cols-2 gap-3">
        {def.fields.map((f: F) => (
          <div key={f.key} className={f.kind === 'textarea' ? 'sm:col-span-2' : ''}>
            <Field label={f.label + (f.required ? ' *' : '')}>
              {f.kind === 'textarea' ? <textarea className="input" rows={3} {...register(f.key)} />
                : f.kind === 'checkbox' ? <label className="flex items-center gap-2 py-2 text-sm font-semibold"><input type="checkbox" className="w-4 h-4 accent-emerald-500" {...register(f.key)} /> Yes</label>
                : f.kind === 'select' ? <select className="input" {...register(f.key)}>{f.options!.map(o => <option key={o} value={o}>{o.replace(/_/g, ' ')}</option>)}</select>
                : f.kind === 'category' ? <><input className="input" list="wf-cats" {...register(f.key)} /><datalist id="wf-cats">{CATEGORIES.map(c => <option key={c} value={c} />)}</datalist></>
                : f.kind === 'payment' ? <select className="input" {...register(f.key)}>{PAYMENT_METHODS.map(o => <option key={o}>{o}</option>)}</select>
                : f.kind === 'account' ? <select className="input" {...register(f.key)}><option value="">No account</option>{accounts.map((a: AnyRec) => <option key={a._id} value={a._id}>{a.name}</option>)}</select>
                : f.kind === 'contact' ? <select className="input" {...register(f.key)}><option value="">No contact</option>{contacts.map((a: AnyRec) => <option key={a._id} value={a._id}>{a.name}</option>)}</select>
                : <input className="input" type={f.kind === 'money' || f.kind === 'number' ? 'number' : f.kind === 'date' ? 'date' : 'text'}
                    step={f.kind === 'money' ? '0.01' : 'any'} min={f.kind === 'money' ? '0' : undefined} required={f.required} {...register(f.key)} />}
            </Field>
          </div>
        ))}
        <div className="sm:col-span-2 flex gap-2 justify-end pt-2">
          <Button type="button" variant="ghost" onClick={onClose}>Cancel</Button>
          <Button type="submit" disabled={busy}>{busy ? 'Saving…' : editing ? 'Save changes' : 'Add record'}</Button>
        </div>
      </form>
    </Dialog>
  );
}

/* ---------- lending actions: partial repayment + WhatsApp ---------- */
function LoanActions({ loan, privacy, contacts, onDone }: any) {
  const toast = useToast();
  const [open, setOpen] = useState(false); const [waOpen, setWaOpen] = useState(false);
  const [amt, setAmt] = useState(''); const [busy, setBusy] = useState(false);
  const contact = contacts.find((c: AnyRec) => c._id === loan.contactId || c.name === loan.contactName);
  const remaining = Number(loan.outstandingMinor || 0);
  const defaultMsg = loan.direction === 'lent'
    ? `Hi ${loan.contactName || ''}, just a friendly reminder that ${fmt(remaining)} is pending for the amount I lent you. Please let me know when you can repay it. Thank you.`
    : `Hi ${loan.contactName || ''}, regarding the ${fmt(remaining)} I borrowed from you — I will repay it soon. Thank you for your patience.`;
  const [msg, setMsg] = useState(defaultMsg);
  const repay = async () => {
    if (!amt || Number(amt) <= 0) return toast('Enter a repayment amount', false);
    setBusy(true);
    try {
      await post('/resources/transactions', {
        title: loan.direction === 'lent' ? `Repayment received from ${loan.contactName}` : `Repayment paid to ${loan.contactName}`,
        type: loan.direction === 'lent' ? 'repayment_received' : 'repayment_paid',
        amountMinor: toMinor(amt), personLoanId: loan._id, contactId: loan.contactId, accountId: loan.accountId,
        date: new Date().toISOString(), status: 'confirmed', category: 'Lending', idempotencyKey: uid(),
      });
      toast('Repayment recorded'); setOpen(false); setAmt(''); onDone();
    } catch (e: any) { toast(e.message, false); } finally { setBusy(false); }
  };
  const phone = String(contact?.phone || '').replace(/[^\d]/g, '');
  return (<>
    <Button variant="primary" size="sm" onClick={() => setOpen(true)}><HandCoins size={14} /> Record repayment</Button>
    <Button variant="ghost" size="sm" className="!text-emerald-400" onClick={() => { setMsg(defaultMsg); setWaOpen(true); }}><MessageCircle size={14} /> WhatsApp reminder</Button>
    <Dialog open={open} onClose={() => setOpen(false)} title="Record repayment">
      <p className="muted text-sm mb-3">Original {fmt(loan.amountMinor, privacy)} · Remaining <b>{fmt(remaining, privacy)}</b>. After this repayment the remaining will update automatically.</p>
      <Field label="Repayment amount (₹)"><Input type="number" min="0" step="0.01" value={amt} onChange={(e: any) => setAmt(e.target.value)} autoFocus /></Field>
      {amt && <p className="text-sm mt-2">New remaining: <b>{fmt(Math.max(0, remaining - toMinor(amt)), privacy)}</b></p>}
      <div className="flex gap-2 justify-end mt-4"><Button variant="ghost" onClick={() => setOpen(false)}>Cancel</Button>
        <Button disabled={busy} onClick={repay}>{busy ? 'Saving…' : 'Save repayment'}</Button></div>
    </Dialog>
    <Dialog open={waOpen} onClose={() => setWaOpen(false)} title="WhatsApp reminder">
      <p className="muted text-sm mb-3">Edit the message, then open WhatsApp to send it yourself. Nothing is sent automatically.</p>
      <textarea className="input" rows={4} value={msg} onChange={e => setMsg(e.target.value)} />
      {!phone && <p className="text-amber-400 text-sm mt-2">No phone number saved for this contact — add one in Contacts, or WhatsApp will ask you to choose a chat.</p>}
      <div className="flex gap-2 justify-end mt-4"><Button variant="ghost" onClick={() => setWaOpen(false)}>Cancel</Button>
        <a className="btn btn-primary" target="_blank" rel="noreferrer" href={`https://wa.me/${phone}?text=${encodeURIComponent(msg)}`}><Send size={15} /> Open WhatsApp</a></div>
    </Dialog>
  </>);
}

/* ================= salary & income (tabs) ================= */
export function SalaryIncome({ privacy, navigate }: any) {
  const [tab, setTab] = useState<'salaries'|'income-sources'|'allocation'>('salaries');
  const dash = useDashboard();
  const s = dash.data?.summary || {};
  return (
    <div>
      <div className="flex gap-2 mb-5 flex-wrap no-print">
        {([['salaries','Salary'],['income-sources','Other income'],['allocation','Allocation 50/30/20']] as const).map(([k, l]) => (
          <Button key={k} variant={tab === k ? 'primary' : 'ghost'} size="sm" onClick={() => setTab(k)}>{l}</Button>))}
      </div>
      {tab === 'allocation' ? (
        <Card className="p-5 fade-up"><h2 className="font-extrabold text-lg mb-2">Salary allocation</h2>
          <p className="muted text-sm mb-4">Based on this month’s income of {fmt(s.monthlyIncomeMinor, privacy)}. Customise percentages in Settings.</p>
          {[['Needs', 50, '#38bdf8'], ['Wants', 30, '#a78bfa'], ['Savings', 20, '#10b981']].map(([l, pct, c]: any) => (
            <div key={l} className="mb-4"><div className="flex justify-between text-sm font-bold"><span>{l} · {pct}%</span><span>{fmt(Number(s.monthlyIncomeMinor || 0) * pct / 100, privacy)}</span></div>
              <div className="h-3 rounded-full bg-white/10 mt-1 overflow-hidden"><div className="h-full" style={{ width: `${pct}%`, background: c }} /></div></div>
          ))}
        </Card>
      ) : <CrudPage def={MODULES[tab]} privacy={privacy} navigate={navigate} />}
    </div>
  );
}

/* ================= net worth / P&L / calendar / analytics ================= */
export function NetWorth({ privacy, navigate }: any) {
  const dash = useDashboard(); const inv = useResource('investments'); const acc = useResource('accounts'); const debts = useResource('debts');
  const s = dash.data?.summary || {};
  if (dash.isLoading) return <Skeleton h={220} />;
  const rows = [
    ['Liquid balance', s.liquidBalanceMinor, '#10b981'], ['Investments', s.investmentsMinor, '#a78bfa'],
    ['Receivables (lent)', s.receivablesMinor, '#38bdf8'], ['Total assets', s.assetsMinor, '#10b981'],
    ['Liabilities', s.liabilitiesMinor, '#fb7185'], ['Payables (borrowed)', s.payablesMinor, '#fb923c'],
    ['Credit card outstanding', s.creditCardOutstandingMinor, '#fb7185'], ['Net worth', s.netWorthMinor, '#a78bfa'],
  ];
  return (<div><PageHead title="Assets & Net Worth" sub="Net worth = total assets − total liabilities." />
    <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3 mb-5">{rows.map(([l, v, c]: any) => (
      <Card key={l} className="p-4"><div className="muted text-xs font-bold uppercase">{l}</div><div className="text-2xl font-black mt-1" style={{ color: c }}>{fmt(v, privacy)}</div></Card>))}</div>
    <div className="grid lg:grid-cols-3 gap-4">
      {[['Accounts', acc.data?.items || [], 'accounts'], ['Investments', inv.data?.items || [], 'investments'], ['Debts', debts.data?.items || [], 'debts']].map(([t, list, page]: any) => (
        <Card key={t} className="p-4"><div className="flex justify-between items-center mb-3"><h3 className="font-extrabold">{t}</h3>
          <Button variant="ghost" size="sm" onClick={() => navigate(page)}>Manage</Button></div>
          {list.length === 0 ? <p className="muted text-sm">No records yet.</p> : list.slice(0, 8).map((i: AnyRec) => (
            <div key={i._id} className="flex justify-between py-2 border-b border-white/5 text-sm"><span className="truncate">{titleOf(i)}</span><b>{fmt(amountOf(i), privacy)}</b></div>))}
        </Card>))}
    </div></div>);
}
export function ProfitLoss({ privacy, navigate }: any) {
  const sales = useResource('sales'); const purchases = useResource('purchases');
  const s = sales.data?.items || [];
  const revenue = sum(s, 'salePriceMinor'), cogs = sum(s, 'costMinor'), exp = sum(s, 'expensesMinor'), profit = revenue - cogs - exp;
  return (<div><PageHead title="Profit & Loss" sub="Business revenue, cost of goods sold and net profit.">
      <Button variant="ghost" onClick={() => navigate('sales')}>Sales</Button><Button variant="ghost" onClick={() => navigate('purchases')}>Purchases</Button></PageHead>
    <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3 mb-5">
      {[['Revenue', revenue, '#10b981'], ['Cost of goods sold', cogs, '#fb7185'], ['Selling expenses', exp, '#fb923c'], ['Net profit', profit, profit >= 0 ? '#10b981' : '#fb7185']].map(([l, v, c]: any) => (
        <Card key={l} className="p-4"><div className="muted text-xs font-bold uppercase">{l}</div><div className="text-2xl font-black mt-1" style={{ color: c }}>{fmt(v, privacy)}</div></Card>))}
    </div>
    <Card className="p-4 overflow-x-auto"><h3 className="font-extrabold mb-3">Product-wise profitability</h3>
      {s.length === 0 ? <p className="muted text-sm">No sales recorded yet.</p> : (
      <table><thead><tr><th>Product</th><th>Sale price</th><th>Cost</th><th>Expenses</th><th>Profit</th><th>Status</th></tr></thead>
        <tbody>{s.map((i: AnyRec) => { const p = Number(i.salePriceMinor||0)-Number(i.costMinor||0)-Number(i.expensesMinor||0); return (
          <tr key={i._id}><td>{i.name}</td><td>{fmt(i.salePriceMinor, privacy)}</td><td>{fmt(i.costMinor, privacy)}</td><td>{fmt(i.expensesMinor, privacy)}</td>
          <td style={{ color: p >= 0 ? '#10b981' : '#fb7185' }} className="font-bold">{fmt(p, privacy)}</td><td><Badge>{i.status || '—'}</Badge></td></tr>); })}</tbody></table>)}
      <p className="muted text-sm mt-3">Purchases recorded: {fmtNum((purchases.data?.items || []).length)} · Margin: {revenue ? `${((profit / revenue) * 100).toFixed(1)}%` : '—'}</p>
    </Card></div>);
}
export function CalendarPage({ privacy, navigate }: any) {
  const rem = useResource('reminders', { limit: '500' }); const bills = useResource('bills', { limit: '500' }); const tx = useResource('transactions', { limit: '500' });
  const [month, setMonth] = useState(() => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`; });
  const events = useMemo(() => {
    const all = [
      ...(rem.data?.items || []).map(i => ({ ...i, kind: 'Reminder', page: 'reminders' })),
      ...(bills.data?.items || []).map(i => ({ ...i, kind: 'Bill', page: 'bills' })),
      ...(tx.data?.items || []).map(i => ({ ...i, kind: i.type || 'Transaction', page: 'transactions' })),
    ].filter(i => String(dateOf(i) || '').slice(0, 7) === month);
    return all.sort((a, b) => new Date(dateOf(a)).getTime() - new Date(dateOf(b)).getTime());
  }, [rem.data, bills.data, tx.data, month]);
  const byDay = useMemo(() => { const m: Record<string, any[]> = {}; events.forEach(e => { const d = String(dateOf(e)).slice(0, 10); (m[d] = m[d] || []).push(e); }); return m; }, [events]);
  return (<div><PageHead title="Financial Calendar" sub="Bills, reminders and transactions by date.">
      <input type="month" className="input w-auto" value={month} onChange={e => setMonth(e.target.value)} aria-label="Month" /></PageHead>
    {events.length === 0 ? <Empty title="No events this month" body="Bills, reminders and transactions for the selected month will appear here." /> :
    <div className="space-y-4">{Object.entries(byDay).map(([day, list]) => (
      <Card key={day} className="p-4"><div className="font-extrabold mb-2">{fmtDate(day)}</div>
        {list.map((e: any) => <button key={e._id} onClick={() => navigate(e.page)} className="w-full flex justify-between gap-3 py-2 border-b border-white/5 text-left text-sm hover:opacity-80">
          <span><Badge>{e.kind}</Badge> <span className="ml-2 font-semibold">{titleOf(e)}</span></span><b>{fmt(amountOf(e), privacy)}</b></button>)}
      </Card>))}</div>}
  </div>);
}

/* ================= assistant ================= */
export function Assistant({ privacy }: any) {
  const toast = useToast(); const qc = useQueryClient();
  const [q, setQ] = useState(''); const [chat, setChat] = useState<any[]>([]);
  const [quick, setQuick] = useState(''); const [draft, setDraft] = useState<any>(null); const [busy, setBusy] = useState(false);
  const accounts = useResource('accounts'); const [accountId, setAccountId] = useState('');
  const ask = async (question: string) => {
    if (!question.trim()) return; setBusy(true);
    try { const r = await post('/assistant/ask', { question }); setChat(c => [...c, { q: question, a: r.answer, calc: r.calculation }]); setQ(''); }
    catch (e: any) { toast(e.message, false); } finally { setBusy(false); }
  };
  const parse = async () => {
    if (!quick.trim()) return; setBusy(true);
    try { const r = await post('/quick-entry/parse', { text: quick }); setDraft(r); }
    catch (e: any) { toast(e.message, false); } finally { setBusy(false); }
  };
  const confirmDraft = async () => {
    const d = draft?.draft; if (!d) return; setBusy(true);
    try {
      await post('/resources/transactions', { ...d, accountId: accountId || undefined, status: 'confirmed', idempotencyKey: uid() });
      toast('Transaction saved'); setDraft(null); setQuick('');
      qc.invalidateQueries({ queryKey: ['resource'] }); qc.invalidateQueries({ queryKey: ['dashboard'] });
    } catch (e: any) { toast(e.message, false); } finally { setBusy(false); }
  };
  const suggestions = ['How much did I spend on food this month?', 'Who owes me money?', 'How much money do I need to repay?', 'How much did I save this year?', 'Where is most of my salary going?', 'What are my upcoming bills?', 'What is my current net worth?'];
  return (<div><PageHead title="Smart Assistant" sub="Deterministic answers from your real data — no financial data is sent to third-party AI by default." />
    <div className="grid lg:grid-cols-2 gap-4">
      <Card className="p-5"><h3 className="font-extrabold flex gap-2 items-center"><Sparkles size={18} className="text-violet-400" /> Ask about your money</h3>
        <div className="flex flex-wrap gap-1.5 my-3">{suggestions.map(s => <button key={s} className="badge hover:opacity-80" onClick={() => ask(s)}>{s}</button>)}</div>
        <form className="flex gap-2" onSubmit={e => { e.preventDefault(); ask(q); }}>
          <Input placeholder="e.g. Can my budget accommodate a ₹20,000 purchase?" value={q} onChange={(e: any) => setQ(e.target.value)} aria-label="Question" />
          <Button disabled={busy}><Send size={16} /></Button></form>
        <div className="space-y-3 mt-4">{chat.map((c, i) => (
          <div key={i} className="fade-up"><div className="text-sm font-bold">{c.q}</div>
            <div className="text-sm mt-1 whitespace-pre-wrap">{c.a}</div>
            {c.calc && <div className="text-xs muted mt-1 bg-white/5 rounded-lg p-2 whitespace-pre-wrap">{typeof c.calc === 'string' ? c.calc : JSON.stringify(c.calc, null, 2)}</div>}</div>))}
          {chat.length === 0 && <p className="muted text-sm">Answers include the calculation behind them. Projections are estimates, never guaranteed returns.</p>}
        </div></Card>
      <Card className="p-5"><h3 className="font-extrabold">Natural-language quick entry</h3>
        <p className="muted text-sm my-2">Try “Spent 250 on lunch today using UPI”, “Received salary 50000”, “Lent Rahul 2000 yesterday”, “Saved 5000 for laptop”.</p>
        <form className="flex gap-2" onSubmit={e => { e.preventDefault(); parse(); }}>
          <Input placeholder="Describe the transaction…" value={quick} onChange={(e: any) => setQuick(e.target.value)} aria-label="Quick entry" />
          <Button variant="purple" disabled={busy}>Parse</Button></form>
        {draft && <div className="mt-4 bg-white/5 rounded-2xl p-4 fade-up">
          <div className="font-bold mb-2">Confirm before saving {draft.confidence != null && <Badge>{Math.round(Number(draft.confidence) * (Number(draft.confidence) <= 1 ? 100 : 1))}% confidence</Badge>}</div>
          <div className="grid grid-cols-2 gap-2 text-sm">
            <span className="muted">Type</span><b className="capitalize">{draft.draft?.type}</b>
            <span className="muted">Amount</span><b>{fmt(draft.draft?.amountMinor, privacy)}</b>
            <span className="muted">Title</span><b>{draft.draft?.title}</b>
            <span className="muted">Category</span><b>{draft.draft?.category || '—'}</b>
            <span className="muted">Date</span><b>{fmtDate(draft.draft?.date)}</b>
            <span className="muted">Payment</span><b>{draft.draft?.paymentMethod || '—'}</b>
            {draft.draft?.contactName && <><span className="muted">Person</span><b>{draft.draft.contactName}</b></>}
          </div>
          <Field label="Account"><select className="input mt-2" value={accountId} onChange={e => setAccountId(e.target.value)}>
            <option value="">No account</option>{(accounts.data?.items || []).map((a: AnyRec) => <option key={a._id} value={a._id}>{a.name}</option>)}</select></Field>
          <div className="flex gap-2 justify-end mt-3"><Button variant="ghost" onClick={() => setDraft(null)}>Discard</Button>
            <Button disabled={busy} onClick={confirmDraft}>Save transaction</Button></div>
        </div>}
      </Card>
    </div></div>);
}

/* ================= reports / import-export / calculators / settings ================= */
const REPORT_TYPES = ['transactions','income','expenses','cashflow','lending','borrowing','networth','category','merchant','account'];
export function Reports({ privacy }: any) {
  const toast = useToast();
  const [type, setType] = useState('transactions'); const [from, setFrom] = useState(''); const [to, setTo] = useState('');
  const qs = new URLSearchParams(Object.entries({ from, to, format: 'json' }).filter(([, v]) => v)).toString();
  const q = useQuery({ queryKey: ['report', type, qs], queryFn: () => api<any>(`/reports/${type}?${qs}`) });
  const rows: AnyRec[] = q.data?.rows || q.data?.items || q.data?.data || (Array.isArray(q.data) ? q.data : []);
  const downloadCsv = async () => {
    try {
      const res = await fetch(`/api/reports/${type}?${new URLSearchParams(Object.entries({ from, to, format: 'csv' }).filter(([, v]) => v)).toString()}`, { credentials: 'include' });
      if (!res.ok) throw new Error(`Download failed (${res.status})`);
      download(`wolf-finance-${type}.csv`, await res.text(), 'text/csv'); toast('CSV downloaded');
    } catch (e: any) { toast(e.message, false); }
  };
  return (<div><PageHead title="Reports & Analytics" sub="Monthly statements, cash flow, category, merchant and account reports.">
      <Button variant="ghost" onClick={downloadCsv}><Download size={16} /> CSV</Button>
      <Button variant="ghost" onClick={() => download(`wolf-finance-${type}.json`, JSON.stringify(q.data ?? {}, null, 2))}><FileText size={16} /> JSON</Button>
      <Button variant="ghost" onClick={() => window.print()}><Printer size={16} /> Print / PDF</Button></PageHead>
    <Card className="p-3 mb-4 flex flex-wrap gap-2 no-print">
      <select className="input w-auto capitalize" value={type} onChange={e => setType(e.target.value)} aria-label="Report type">
        {REPORT_TYPES.map(t => <option key={t} value={t}>{t}</option>)}</select>
      <input type="date" className="input w-auto" value={from} onChange={e => setFrom(e.target.value)} aria-label="From date" />
      <input type="date" className="input w-auto" value={to} onChange={e => setTo(e.target.value)} aria-label="To date" />
    </Card>
    {q.isLoading ? <Skeleton h={200} /> : q.isError ? <Empty title="Report unavailable" body={(q.error as any)?.message} /> : (
      <Card className="p-4 overflow-x-auto"><h3 className="font-extrabold capitalize mb-3">{type} report {from && `· ${fmtDate(from)}`} {to && `→ ${fmtDate(to)}`}</h3>
        {q.data?.summary && <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 mb-4">{Object.entries(q.data.summary).map(([k, v]: any) => (
          <div key={k} className="bg-white/5 rounded-xl p-3"><div className="muted text-xs font-bold capitalize">{k.replace(/([A-Z])/g, ' $1')}</div>
            <div className="font-black">{typeof v === 'number' && /minor|amount|total|balance/i.test(k) ? fmt(v, privacy) : String(v)}</div></div>))}</div>}
        {rows.length === 0 ? <p className="muted text-sm">No rows in this period. Summary data above (if any) is from your stored records.</p> : (
          <table><thead><tr>{Object.keys(rows[0]).filter(k => !['_id','userId','__v'].includes(k)).slice(0, 7).map(k => <th key={k}>{k.replace(/Minor$/i, '').replace(/_/g, ' ').replace(/([a-z])([A-Z])/g, '$1 $2')}</th>)}</tr></thead>
            <tbody>{rows.slice(0, 200).map((r, i) => <tr key={i}>{Object.keys(rows[0]).filter(k => !['_id','userId','__v'].includes(k)).slice(0, 7).map(k => (
              <td key={k}>{/minor$/i.test(k) ? fmt(r[k], privacy) : /date|at$/i.test(k) ? fmtDate(r[k]) : String(r[k] ?? '—')}</td>))}</tr>)}</tbody></table>)}
      </Card>)}
  </div>);
}
export function ImportExport() {
  const toast = useToast(); const qc = useQueryClient();
  const [csv, setCsv] = useState(''); const [busy, setBusy] = useState(false); const [result, setResult] = useState<any>(null);
  const readFile = (f: File | undefined, cb: (t: string) => void) => { if (f) f.text().then(cb); };
  const importCsv = async () => { setBusy(true); try { const r = await post('/import/transactions', { csv }); setResult(r); toast(`Imported ${r.imported ?? 0} transactions`); qc.invalidateQueries(); }
    catch (e: any) { toast(e.message, false); } finally { setBusy(false); } };
  const backup = async () => { try { const r = await api('/export/backup'); download('wolf-finance-backup.json', JSON.stringify(r, null, 2)); toast('Backup downloaded'); } catch (e: any) { toast(e.message, false); } };
  const restore = async (text: string) => { setBusy(true); try { const r = await post('/import/backup', { backup: JSON.parse(text) }); setResult(r); toast('Backup restored'); qc.invalidateQueries(); }
    catch (e: any) { toast(e.message, false); } finally { setBusy(false); } };
  return (<div><PageHead title="Import & Export" sub="CSV transaction import with validation, and full JSON backup/restore." />
    <div className="grid lg:grid-cols-2 gap-4">
      <Card className="p-5"><h3 className="font-extrabold flex gap-2"><Upload size={18} /> Import transactions (CSV)</h3>
        <p className="muted text-sm my-2">Columns such as date, title, amount, type, category, paymentMethod. Amounts in rupees are converted to paise by the server importer.</p>
        <input type="file" accept=".csv,text/csv" className="input mb-2" onChange={e => readFile(e.target.files?.[0], setCsv)} aria-label="CSV file" />
        <textarea className="input" rows={8} placeholder={'date,title,amount,type,category\n2027-01-01,Lunch,250,expense,Food'} value={csv} onChange={e => setCsv(e.target.value)} />
        <Button className="mt-3" disabled={busy || !csv.trim()} onClick={importCsv}>Import CSV</Button></Card>
      <Card className="p-5"><h3 className="font-extrabold flex gap-2"><Download size={18} /> Backup & restore</h3>
        <p className="muted text-sm my-2">Download a full JSON backup of your data, or restore one. Restoring merges into your account — preview counts are shown after import.</p>
        <Button onClick={backup}><Download size={16} /> Download backup</Button>
        <div className="mt-4"><Field label="Restore from backup file"><input type="file" accept=".json,application/json" className="input"
          onChange={e => readFile(e.target.files?.[0], restore)} /></Field></div>
        <Button variant="ghost" className="mt-3" onClick={() => download('wolf-finance-transactions-template.csv', 'date,title,amount,type,category,paymentMethod\n', 'text/csv')}>Download CSV template</Button>
      </Card>
    </div>
    {result && <Card className="p-4 mt-4"><h3 className="font-bold mb-2">Result</h3><pre className="text-xs overflow-x-auto whitespace-pre-wrap">{JSON.stringify(result, null, 2)}</pre></Card>}
  </div>);
}
export function Calculators({ privacy }: any) {
  const [emi, setEmi] = useState({ p: 500000, r: 10, n: 60 });
  const [aff, setAff] = useState({ price: 20000, balance: 50000, obligations: 15000, months: 3 });
  const [emg, setEmg] = useState({ monthly: 30000, months: 6, saved: 20000 });
  const [ret, setRet] = useState({ monthly: 10000, years: 25, ret: 10, current: 100000 });
  const [goal, setGoal] = useState({ target: 100000, saved: 10000, months: 12 });
  const dash = useDashboard(); const s = dash.data?.summary || {};
  const mr = emi.r / 1200; const emiAmt = mr ? emi.p * mr * Math.pow(1 + mr, emi.n) / (Math.pow(1 + mr, emi.n) - 1) : emi.p / emi.n;
  const affordMonthly = Math.max(0, (aff.balance - aff.obligations)) / Math.max(1, aff.months);
  const fv = ret.current * Math.pow(1 + ret.ret / 100, ret.years) + ret.monthly * 12 * ((Math.pow(1 + ret.ret / 100, ret.years) - 1) / (ret.ret / 100));
  const num = (label: string, v: number, set: (n: number) => void) => (
    <Field label={label}><Input type="number" value={v} onChange={(e: any) => set(Number(e.target.value))} /></Field>);
  const moneyFmt = (rupees: number) => fmt(rupees * 100, privacy);
  return (<div><PageHead title="Calculators" sub="Estimates with transparent assumptions — future returns are never guaranteed." />
    <div className="grid md:grid-cols-2 xl:grid-cols-3 gap-4">
      <Card className="p-5"><h3 className="font-extrabold flex gap-2"><Calculator size={18} /> EMI calculator</h3><div className="space-y-3 mt-3">
        {num('Loan amount (₹)', emi.p, v => setEmi({ ...emi, p: v }))}{num('Interest rate % p.a.', emi.r, v => setEmi({ ...emi, r: v }))}{num('Tenure (months)', emi.n, v => setEmi({ ...emi, n: v }))}
        <div className="bg-white/5 rounded-xl p-3 text-sm">Monthly EMI <b className="float-right">{moneyFmt(emiAmt)}</b><br />Total interest <b className="float-right">{moneyFmt(emiAmt * emi.n - emi.p)}</b></div></div></Card>
      <Card className="p-5"><h3 className="font-extrabold">Purchase affordability</h3><div className="space-y-3 mt-3">
        {num('Purchase price (₹)', aff.price, v => setAff({ ...aff, price: v }))}{num('Available balance (₹)', aff.balance, v => setAff({ ...aff, balance: v }))}
        {num('Upcoming obligations (₹)', aff.obligations, v => setAff({ ...aff, obligations: v }))}{num('Save over (months)', aff.months, v => setAff({ ...aff, months: v }))}
        <div className="bg-white/5 rounded-xl p-3 text-sm">{aff.price <= aff.balance - aff.obligations
          ? <span className="text-emerald-400 font-bold">Affordable now</span> : <span className="text-amber-400 font-bold">Save {moneyFmt(aff.price / Math.max(1, aff.months))}/month</span>}
          <br /><span className="muted">Safe monthly amount after obligations: {moneyFmt(affordMonthly)}. Your live safe-to-spend today: {fmt(s.safeToSpendTodayMinor, privacy)}.</span></div></div></Card>
      <Card className="p-5"><h3 className="font-extrabold">Emergency fund</h3><div className="space-y-3 mt-3">
        {num('Monthly essential expenses (₹)', emg.monthly, v => setEmg({ ...emg, monthly: v }))}{num('Months of cover', emg.months, v => setEmg({ ...emg, months: v }))}{num('Already saved (₹)', emg.saved, v => setEmg({ ...emg, saved: v }))}
        <div className="bg-white/5 rounded-xl p-3 text-sm">Target <b className="float-right">{moneyFmt(emg.monthly * emg.months)}</b><br />Still needed <b className="float-right">{moneyFmt(Math.max(0, emg.monthly * emg.months - emg.saved))}</b></div></div></Card>
      <Card className="p-5"><h3 className="font-extrabold">Retirement projection</h3><div className="space-y-3 mt-3">
        {num('Monthly investment (₹)', ret.monthly, v => setRet({ ...ret, monthly: v }))}{num('Years', ret.years, v => setRet({ ...ret, years: v }))}
        {num('Assumed return % p.a.', ret.ret, v => setRet({ ...ret, ret: v }))}{num('Current corpus (₹)', ret.current, v => setRet({ ...ret, current: v }))}
        <div className="bg-white/5 rounded-xl p-3 text-sm">Projected corpus <b className="float-right">{moneyFmt(fv)}</b><br /><span className="muted">Assumes steady returns; markets vary.</span></div></div></Card>
      <Card className="p-5"><h3 className="font-extrabold">Goal savings</h3><div className="space-y-3 mt-3">
        {num('Target (₹)', goal.target, v => setGoal({ ...goal, target: v }))}{num('Already saved (₹)', goal.saved, v => setGoal({ ...goal, saved: v }))}{num('Months left', goal.months, v => setGoal({ ...goal, months: v }))}
        <div className="bg-white/5 rounded-xl p-3 text-sm">Save monthly <b className="float-right">{moneyFmt(Math.max(0, goal.target - goal.saved) / Math.max(1, goal.months))}</b><br />
          Save daily <b className="float-right">{moneyFmt(Math.max(0, goal.target - goal.saved) / Math.max(1, goal.months * 30))}</b></div></div></Card>
    </div></div>);
}
export function SettingsPage({ user, theme, setTheme, privacy, setPrivacy, onLogout }: any) {
  const toast = useToast(); const qc = useQueryClient();
  const q = useQuery({ queryKey: ['settings'], queryFn: () => api<any>('/settings') });
  const st = q.data?.settings || user?.settings || {};
  const [form, setForm] = useState<any>(null);
  const val = form || { currency: st.currency || 'INR', timezone: st.timezone || 'Asia/Kolkata', theme, privacyMode: privacy,
    allocation: st.allocation || { needs: 50, wants: 30, savings: 20 }, quietHours: st.quietHours || { start: '22:00', end: '07:00' } };
  const set = (patch: any) => setForm({ ...val, ...patch });
  const save = async () => {
    try { await put('/settings', { settings: val }); setTheme(val.theme); setPrivacy(!!val.privacyMode); toast('Settings saved'); qc.invalidateQueries({ queryKey: ['settings'] }); qc.invalidateQueries({ queryKey: ['me'] }); }
    catch (e: any) { toast(e.message, false); }
  };
  const [pw, setPw] = useState(''); const [confirmDel, setConfirmDel] = useState(false);
  return (<div><PageHead title="Settings" sub="Currency, timezone, theme, privacy and salary allocation." />
    <div className="grid lg:grid-cols-2 gap-4">
      <Card className="p-5 space-y-3"><h3 className="font-extrabold">Preferences</h3>
        <Field label="Currency"><select className="input" value={val.currency} onChange={e => set({ currency: e.target.value })}>
          {['INR','USD','EUR','GBP','AED','SGD'].map(c => <option key={c}>{c}</option>)}</select></Field>
        <Field label="Timezone"><select className="input" value={val.timezone} onChange={e => set({ timezone: e.target.value })}>
          {['Asia/Kolkata','Asia/Dubai','Asia/Singapore','Europe/London','America/New_York','UTC'].map(c => <option key={c}>{c}</option>)}</select></Field>
        <Field label="Theme"><select className="input" value={val.theme} onChange={e => { set({ theme: e.target.value }); setTheme(e.target.value); }}>
          <option value="dark">Dark</option><option value="light">Light</option></select></Field>
        <label className="flex items-center gap-2 font-semibold text-sm"><input type="checkbox" className="w-4 h-4 accent-emerald-500"
          checked={!!val.privacyMode} onChange={e => { set({ privacyMode: e.target.checked }); setPrivacy(e.target.checked); }} /> Privacy mode (hide amounts)</label>
        <div className="grid grid-cols-3 gap-2">
          {(['needs','wants','savings'] as const).map(k => <Field key={k} label={`${k} %`}><Input type="number" value={val.allocation?.[k] ?? 0}
            onChange={(e: any) => set({ allocation: { ...val.allocation, [k]: Number(e.target.value) } })} /></Field>)}
        </div>
        <div className="grid grid-cols-2 gap-2">
          <Field label="Quiet hours start"><Input type="time" value={val.quietHours?.start || ''} onChange={(e: any) => set({ quietHours: { ...val.quietHours, start: e.target.value } })} /></Field>
          <Field label="Quiet hours end"><Input type="time" value={val.quietHours?.end || ''} onChange={(e: any) => set({ quietHours: { ...val.quietHours, end: e.target.value } })} /></Field>
        </div>
        <Button onClick={save}>Save settings</Button></Card>
      <Card className="p-5 space-y-3"><h3 className="font-extrabold">Account & security</h3>
        <p className="muted text-sm">{user?.name} · {user?.email}</p>
        <p className="muted text-sm">Sessions use secure HTTP-only cookies. Wolf Finance never asks for banking passwords, PINs, OTPs, CVVs or full card numbers.</p>
        <div className="flex flex-wrap gap-2">
          <Button variant="ghost" onClick={async () => { try { await post('/auth/logout-all'); toast('Logged out everywhere'); onLogout(); } catch (e: any) { toast(e.message, false); } }}>Logout all devices</Button>
          <Button variant="ghost" onClick={async () => { const r = await api('/export/backup'); download('wolf-finance-backup.json', JSON.stringify(r, null, 2)); }}>Export my data</Button>
          <Button variant="ghost" onClick={async () => {
            if (!('Notification' in window)) return toast('Push not supported in this browser', false);
            const p = await Notification.requestPermission(); toast(p === 'granted' ? 'Browser notifications enabled' : 'Notification permission not granted', p === 'granted');
          }}>Enable browser notifications</Button>
        </div>
        <div className="border-t border-white/10 pt-4">
          <h4 className="font-bold text-rose-400 mb-2">Delete account</h4>
          <Field label="Confirm password"><Input type="password" value={pw} onChange={(e: any) => setPw(e.target.value)} /></Field>
          <Button variant="danger" className="mt-3" disabled={!pw} onClick={() => setConfirmDel(true)}>Delete my account</Button>
        </div></Card>
    </div>
    <Confirm open={confirmDel} title="Delete account permanently?" body="This deletes your Wolf Finance account. Export a backup first if you may need your data."
      onCancel={() => setConfirmDel(false)} onConfirm={async () => {
        try { await api('/auth/account', { method: 'DELETE', body: JSON.stringify({ password: pw }) }); toast('Account deleted'); onLogout(); }
        catch (e: any) { toast(e.message, false); } setConfirmDel(false);
      }} />
  </div>);
}
export { RotateCcw, TrendingUp, TrendingDown };

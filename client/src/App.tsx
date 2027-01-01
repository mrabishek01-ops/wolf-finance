import React, { useEffect, useMemo, useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  LayoutDashboard, CalendarDays, BarChart3, ArrowLeftRight, Wallet, Receipt, Landmark, Repeat, PieChart,
  PiggyBank, Target, TrendingUp, Gem, Scale, HandCoins, Handshake, Users, FileSpreadsheet, CreditCard,
  ShoppingBag, Store, Boxes, LineChart, BellRing, RefreshCcw, AlarmClock, Heart, Sparkles, FileText,
  Calculator, Import, Settings, Search, Bell, Eye, EyeOff, Sun, Moon, Plus, Menu, ChevronLeft, ChevronRight,
  LogOut, X, ArrowUpCircle, ArrowDownCircle, AlertTriangle, Lightbulb, Trophy, Clock, Home, MoreHorizontal, Tags, NotebookPen, LayoutTemplate,
} from 'lucide-react';
import {
  ResponsiveContainer, BarChart, Bar, LineChart as RLineChart, Line, AreaChart, Area, PieChart as RPieChart, Pie, Cell,
  XAxis, YAxis, CartesianGrid, Tooltip, Legend,
} from 'recharts';
import { api, post, put, useResource, useDashboard, fmt, fmtDate, fmtNum, toMinor, titleOf, amountOf, dateOf, PAYMENT_METHODS, CATEGORIES, uid, AnyRec } from './lib';
import { Button, Card, Input, Badge, Field, Dialog, Skeleton, Empty, PageHead, WolfLogo, useToast } from './ui';
import { MODULES, CrudPage, SalaryIncome, NetWorth, ProfitLoss, CalendarPage, Assistant, Reports, ImportExport, Calculators, SettingsPage } from './pages';

const NAV: { group: string; items: [string, string, any][] }[] = [
  { group: 'Overview', items: [['dashboard','Dashboard',LayoutDashboard],['calendar','Financial Calendar',CalendarDays],['analytics','Analytics',BarChart3]] },
  { group: 'Money Management', items: [['transactions','Transactions',ArrowLeftRight],['salary-income','Salary & Income',Wallet],['expenses','Expenses',Receipt],['accounts','Accounts',Landmark],['transfers','Transfers',Repeat],['budgets','Budgets',PieChart],['categories','Categories',Tags]] },
  { group: 'Wealth', items: [['goals','Savings & Goals',PiggyBank],['investments','Investments',TrendingUp],['networth','Assets & Net Worth',Scale]] },
  { group: 'Lending & Debt', items: [['money-lent','Money Lent',HandCoins],['money-borrowed','Money Borrowed',Handshake],['contacts','Contacts',Users],['debts','Loans & EMI',FileSpreadsheet],['credit-cards','Credit Cards',CreditCard]] },
  { group: 'Business', items: [['purchases','Purchases',ShoppingBag],['sales','Sales',Store],['inventory','Inventory',Boxes],['profit-loss','Profit & Loss',LineChart]] },
  { group: 'Planning', items: [['bills','Bills',BellRing],['subscriptions','Subscriptions',RefreshCcw],['reminders','Reminders',AlarmClock],['wishlist','Wishlist',Heart],['groups','Split & Groups',Users]] },
  { group: 'Tools', items: [['assistant','Smart Assistant',Sparkles],['reports','Reports',FileText],['calculators','Calculators',Calculator],['import-export','Import & Export',Import],['diary','Financial Diary',NotebookPen],['templates','Templates',LayoutTemplate],['notifications','Notifications',Bell],['settings','Settings',Settings]] },
];
const ALL_PAGES = NAV.flatMap(g => g.items.map(i => i[0]));

export default function App() {
  const qc = useQueryClient(); const toast = useToast();
  const me = useQuery({ queryKey: ['me'], queryFn: () => api<any>('/auth/me'), retry: false });
  const user = me.data?.user;
  const [page, setPage] = useState(() => { const h = location.hash.replace('#/', ''); return ALL_PAGES.includes(h) ? h : 'dashboard'; });
  const [collapsed, setCollapsed] = useState(false);
  const [mobileNav, setMobileNav] = useState(false);
  const [theme, setTheme] = useState(() => localStorage.getItem('wf-theme') || 'dark');
  const [privacy, setPrivacy] = useState(() => localStorage.getItem('wf-privacy') === '1');
  const [quickOpen, setQuickOpen] = useState(false);
  useEffect(() => { document.documentElement.classList.toggle('dark', theme === 'dark'); localStorage.setItem('wf-theme', theme); }, [theme]);
  useEffect(() => { localStorage.setItem('wf-privacy', privacy ? '1' : '0'); }, [privacy]);
  useEffect(() => { if (user?.settings?.theme) setTheme(user.settings.theme); if (user?.settings?.privacyMode != null) setPrivacy(!!user.settings.privacyMode); }, [user?.id]);
  const navigate = (p: string) => { setPage(p); location.hash = `/${p}`; setMobileNav(false); window.scrollTo({ top: 0 }); };
  useEffect(() => {
    const onHash = () => { const h = location.hash.replace('#/', ''); if (ALL_PAGES.includes(h)) setPage(h); };
    window.addEventListener('hashchange', onHash); return () => window.removeEventListener('hashchange', onHash);
  }, []);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); document.getElementById('global-search')?.focus(); }
      if (e.key === 'n' && !/input|textarea|select/i.test((e.target as any)?.tagName || '')) setQuickOpen(true);
    };
    window.addEventListener('keydown', onKey); return () => window.removeEventListener('keydown', onKey);
  }, []);
  if (me.isLoading) return <div className="min-h-screen grid place-items-center"><div className="text-center"><WolfLogo size={72} /><p className="muted mt-3 font-semibold">Loading Wolf Finance…</p></div></div>;
  if (!user) return <AuthPage onDone={() => qc.invalidateQueries({ queryKey: ['me'] })} theme={theme} setTheme={setTheme} />;
  const logout = async () => { try { await post('/auth/logout'); } catch {} qc.clear(); qc.invalidateQueries({ queryKey: ['me'] }); };
  return (
    <div className="min-h-screen">
      {/* sidebar */}
      <aside className={`no-print fixed inset-y-0 left-0 z-40 hidden lg:flex flex-col transition-all ${collapsed ? 'w-[76px]' : 'w-[264px]'}`}
        style={{ background: 'linear-gradient(180deg,#0a1424,#0d1b31)', borderRight: '1px solid #1e2b42' }}>
        <div className="flex items-center gap-3 p-4">
          <WolfLogo size={42} />
          {!collapsed && <div><div className="font-black text-white leading-tight">Wolf Finance</div><div className="text-xs" style={{ color: '#94a3b8' }}>Your money, hunted down</div></div>}
          <button className="ml-auto text-slate-400 hover:text-white" onClick={() => setCollapsed(c => !c)} aria-label="Collapse sidebar">
            {collapsed ? <ChevronRight size={18} /> : <ChevronLeft size={18} />}</button>
        </div>
        <nav className="flex-1 overflow-y-auto scroll-thin px-3 pb-4" aria-label="Main">
          {NAV.map(g => <div key={g.group} className="mt-4">
            {!collapsed && <div className="px-2 mb-1 text-[11px] font-black uppercase tracking-widest" style={{ color: '#64748b' }}>{g.group}</div>}
            {g.items.map(([id, label, Icon]) => (
              <button key={id} onClick={() => navigate(id)} title={label} className={`navitem ${page === id ? 'active' : ''} ${collapsed ? 'justify-center' : ''}`}>
                <Icon size={19} className="shrink-0" />{!collapsed && label}</button>))}
          </div>)}
        </nav>
        <div className="p-3 border-t border-white/10">
          {!collapsed && <div className="text-sm font-bold text-white truncate">{user.name}</div>}
          {!collapsed && <div className="text-xs truncate" style={{ color: '#94a3b8' }}>{user.email}</div>}
          <button onClick={logout} className="navitem mt-2"><LogOut size={18} />{!collapsed && 'Log out'}</button>
        </div>
      </aside>
      {/* mobile drawer */}
      {mobileNav && <div className="fixed inset-0 z-50 lg:hidden">
        <div className="absolute inset-0 bg-black/60" onClick={() => setMobileNav(false)} />
        <aside className="absolute inset-y-0 left-0 w-[280px] overflow-y-auto scroll-thin p-3" style={{ background: '#0a1424' }}>
          <div className="flex items-center gap-3 p-2"><WolfLogo size={40} /><span className="font-black text-white">Wolf Finance</span>
            <button className="ml-auto text-slate-300" onClick={() => setMobileNav(false)} aria-label="Close menu"><X /></button></div>
          {NAV.map(g => <div key={g.group} className="mt-4"><div className="px-2 mb-1 text-[11px] font-black uppercase tracking-widest" style={{ color: '#64748b' }}>{g.group}</div>
            {g.items.map(([id, label, Icon]) => <button key={id} onClick={() => navigate(id)} className={`navitem ${page === id ? 'active' : ''}`}><Icon size={19} />{label}</button>)}</div>)}
          <button onClick={logout} className="navitem mt-5"><LogOut size={18} />Log out</button>
        </aside></div>}
      <div className={`transition-all ${collapsed ? 'lg:pl-[76px]' : 'lg:pl-[264px]'}`}>
        {/* header */}
        <header className="no-print sticky top-0 z-30 backdrop-blur-xl" style={{ background: 'color-mix(in srgb, var(--bg) 82%, transparent)', borderBottom: '1px solid var(--border)' }}>
          <div className="flex items-center gap-2 px-3 sm:px-6 py-3 max-w-[1500px] mx-auto">
            <button className="lg:hidden p-2" onClick={() => setMobileNav(true)} aria-label="Open menu"><Menu /></button>
            <div className="lg:hidden"><WolfLogo size={34} /></div>
            <GlobalSearch navigate={navigate} privacy={privacy} />
            <div className="ml-auto flex items-center gap-1">
              <button className="p-2.5 rounded-xl hover:bg-white/10" onClick={() => setPrivacy(p => !p)} aria-label="Toggle privacy mode" title="Privacy mode">
                {privacy ? <EyeOff size={20} /> : <Eye size={20} />}</button>
              <button className="p-2.5 rounded-xl hover:bg-white/10" onClick={() => setTheme(t => t === 'dark' ? 'light' : 'dark')} aria-label="Toggle theme">
                {theme === 'dark' ? <Sun size={20} /> : <Moon size={20} />}</button>
              <NotificationCentre navigate={navigate} privacy={privacy} />
              <Button className="hidden sm:inline-flex" onClick={() => setQuickOpen(true)}><Plus size={17} /> Quick add</Button>
            </div>
          </div>
        </header>
        <main className="px-3 sm:px-6 py-5 pb-28 lg:pb-10 max-w-[1500px] mx-auto">
          <PageRouter page={page} privacy={privacy} navigate={navigate} user={user} theme={theme} setTheme={setTheme}
            setPrivacy={setPrivacy} onLogout={logout} openQuick={() => setQuickOpen(true)} />
        </main>
      </div>
      {/* floating quick add + mobile bottom nav */}
      <button onClick={() => setQuickOpen(true)} aria-label="Quick add transaction"
        className="no-print fixed bottom-24 lg:bottom-8 right-5 z-40 w-14 h-14 rounded-full text-white shadow-2xl grid place-items-center hover:scale-105 transition"
        style={{ background: 'linear-gradient(135deg,#059669,#7c3aed)' }}><Plus size={26} /></button>
      <nav className="no-print lg:hidden fixed bottom-0 inset-x-0 z-40 grid grid-cols-5 backdrop-blur-xl"
        style={{ background: 'color-mix(in srgb, var(--card) 92%, transparent)', borderTop: '1px solid var(--border)' }} aria-label="Mobile">
        {([['dashboard','Home',Home],['transactions','Transactions',ArrowLeftRight],['quick','Add',Plus],['reminders','Reminders',AlarmClock],['more','More',MoreHorizontal]] as const).map(([id, label, Icon]) => (
          <button key={id} onClick={() => id === 'quick' ? setQuickOpen(true) : id === 'more' ? setMobileNav(true) : navigate(id)}
            className="py-2.5 flex flex-col items-center gap-0.5 text-[11px] font-bold"
            style={{ color: page === id ? '#10b981' : 'var(--muted)' }}><Icon size={21} />{label}</button>))}
      </nav>
      <QuickAdd open={quickOpen} onClose={() => setQuickOpen(false)} />
    </div>
  );
}

function PageRouter({ page, privacy, navigate, user, theme, setTheme, setPrivacy, onLogout, openQuick }: any) {
  if (page === 'dashboard') return <Dashboard privacy={privacy} navigate={navigate} openQuick={openQuick} user={user} />;
  if (page === 'analytics') return <Dashboard privacy={privacy} navigate={navigate} openQuick={openQuick} user={user} analytics />;
  if (page === 'calendar') return <CalendarPage privacy={privacy} navigate={navigate} />;
  if (page === 'salary-income') return <SalaryIncome privacy={privacy} navigate={navigate} />;
  if (page === 'networth') return <NetWorth privacy={privacy} navigate={navigate} />;
  if (page === 'profit-loss') return <ProfitLoss privacy={privacy} navigate={navigate} />;
  if (page === 'assistant') return <Assistant privacy={privacy} />;
  if (page === 'reports') return <Reports privacy={privacy} />;
  if (page === 'calculators') return <Calculators privacy={privacy} />;
  if (page === 'import-export') return <ImportExport />;
  if (page === 'settings') return <SettingsPage user={user} theme={theme} setTheme={setTheme} privacy={privacy} setPrivacy={setPrivacy} onLogout={onLogout} />;
  const def = MODULES[page];
  if (def) return <CrudPage def={def} privacy={privacy} navigate={navigate} />;
  return <Dashboard privacy={privacy} navigate={navigate} openQuick={openQuick} user={user} />;
}

/* ================= auth ================= */
const authSchema = z.object({
  name: z.string().optional(), email: z.string().email('Enter a valid email'),
  password: z.string().min(6, 'Password must be at least 6 characters').optional(), token: z.string().optional(),
});
function AuthPage({ onDone, theme, setTheme }: any) {
  const toast = useToast();
  const [mode, setMode] = useState<'login'|'register'|'forgot'|'reset'>(() => location.search.includes('reset') ? 'reset' : 'login');
  const [devToken, setDevToken] = useState('');
  const { register, handleSubmit, formState: { errors, isSubmitting } } = useForm({ resolver: zodResolver(authSchema) });
  const submit = async (v: any) => {
    try {
      if (mode === 'login') { await post('/auth/login', { email: v.email, password: v.password }); toast('Welcome back'); onDone(); }
      else if (mode === 'register') { await post('/auth/register', { name: v.name, email: v.email, password: v.password }); toast('Account created'); onDone(); }
      else if (mode === 'forgot') { const r = await post('/auth/forgot-password', { email: v.email }); toast(r.message || 'If that email exists, a reset link was sent');
        if (r.devResetToken) { setDevToken(r.devResetToken); setMode('reset'); } }
      else { await post('/auth/reset-password', { token: v.token || devToken, password: v.password }); toast('Password reset — please log in'); setMode('login'); }
    } catch (e: any) { toast(e.message, false); }
  };
  return (
    <div className="min-h-screen grid lg:grid-cols-2">
      <div className="hidden lg:flex flex-col justify-center p-14 text-white" style={{ background: 'linear-gradient(150deg,#071224,#10233f 55%,#123524)' }}>
        <WolfLogo size={84} />
        <h1 className="text-5xl font-black mt-6 leading-tight">Wolf Finance</h1>
        <p className="text-slate-300 text-lg mt-3 max-w-md">Salary, expenses, savings, lending, investments and net worth — one premium personal financial assistant.</p>
        <div className="grid grid-cols-3 gap-3 mt-10 max-w-lg">
          {[['₹','Indian formats'],['Asia/Kolkata','Timezone ready'],['Apr–Mar','Financial year']].map(([a, b]) => (
            <div key={b} className="rounded-2xl p-4 bg-white/5 border border-white/10"><div className="font-black">{a}</div><div className="text-slate-400 text-sm">{b}</div></div>))}
        </div>
      </div>
      <div className="flex items-center justify-center p-5">
        <div className="w-full max-w-md fade-up">
          <div className="flex items-center justify-between mb-6">
            <div className="flex items-center gap-3"><WolfLogo size={48} /><div><div className="font-black text-xl">Wolf Finance</div>
              <div className="muted text-sm">{mode === 'login' ? 'Welcome back' : mode === 'register' ? 'Create your account' : mode === 'forgot' ? 'Reset your password' : 'Set a new password'}</div></div></div>
            <button className="p-2.5 rounded-xl hover:bg-white/10" onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')} aria-label="Toggle theme">
              {theme === 'dark' ? <Sun size={20} /> : <Moon size={20} />}</button>
          </div>
          <Card className="p-6">
            <form onSubmit={handleSubmit(submit)} className="space-y-3">
              {mode === 'register' && <Field label="Full name"><Input placeholder="Your name" autoComplete="name" {...register('name')} /></Field>}
              {mode !== 'reset' && <Field label="Email" error={errors.email?.message}><Input type="email" placeholder="you@example.com" autoComplete="email" {...register('email')} /></Field>}
              {mode === 'reset' && <Field label="Reset token"><Input placeholder="Token from email" defaultValue={devToken} {...register('token')} /></Field>}
              {mode !== 'forgot' && <Field label="Password" error={errors.password?.message}>
                <Input type="password" placeholder="••••••••" autoComplete={mode === 'register' ? 'new-password' : 'current-password'} {...register('password')} /></Field>}
              <Button type="submit" disabled={isSubmitting} className="w-full !py-3">
                {isSubmitting ? 'Please wait…' : mode === 'login' ? 'Log in' : mode === 'register' ? 'Create account' : mode === 'forgot' ? 'Send reset link' : 'Reset password'}</Button>
            </form>
            <div className="flex justify-between mt-4 text-sm font-semibold">
              {mode !== 'login' ? <button className="text-emerald-400" onClick={() => setMode('login')}>Log in</button>
                : <button className="text-emerald-400" onClick={() => setMode('register')}>Create account</button>}
              {mode === 'login' && <button className="muted" onClick={() => setMode('forgot')}>Forgot password?</button>}
            </div>
          </Card>
          <p className="muted text-xs text-center mt-4">Secure HTTP-only cookie sessions. Never enter banking passwords, PINs or OTPs here.</p>
        </div>
      </div>
    </div>
  );
}

/* ================= search & notifications ================= */
function GlobalSearch({ navigate, privacy }: any) {
  const [q, setQ] = useState(''); const [open, setOpen] = useState(false);
  const tx = useResource('transactions', { search: q, limit: '6' }, q.length > 1);
  const acc = useResource('accounts', { search: q, limit: '4' }, q.length > 1);
  const con = useResource('contacts', { search: q, limit: '4' }, q.length > 1);
  const results = [
    ...(tx.data?.items || []).map(i => ({ ...i, page: 'transactions', kind: 'Transaction' })),
    ...(acc.data?.items || []).map(i => ({ ...i, page: 'accounts', kind: 'Account' })),
    ...(con.data?.items || []).map(i => ({ ...i, page: 'contacts', kind: 'Contact' })),
  ];
  return (
    <div className="relative flex-1 max-w-xl">
      <Search size={17} className="absolute left-3 top-3 muted" />
      <input id="global-search" className="input pl-9" placeholder="Search transactions, accounts, people…  (Ctrl+K)"
        value={q} onChange={e => { setQ(e.target.value); setOpen(true); }} onFocus={() => setOpen(true)}
        onBlur={() => setTimeout(() => setOpen(false), 180)} aria-label="Global search" />
      {open && q.length > 1 && <div className="card absolute top-12 left-0 right-0 z-50 p-2 max-h-80 overflow-y-auto scroll-thin shadow-2xl">
        {results.length === 0 ? <p className="muted text-sm p-3">No matches for “{q}”.</p> : results.map((r: any) => (
          <button key={r.kind + r._id} onMouseDown={() => { navigate(r.page); setQ(''); }}
            className="w-full flex justify-between gap-3 text-left px-3 py-2.5 rounded-xl hover:bg-white/5 text-sm">
            <span className="truncate"><Badge>{r.kind}</Badge> <b className="ml-1">{titleOf(r)}</b></span>
            <span className="muted shrink-0">{r.kind !== 'Contact' ? fmt(amountOf(r), privacy) : fmtDate(dateOf(r))}</span></button>))}
      </div>}
    </div>
  );
}
function NotificationCentre({ navigate, privacy }: any) {
  const [open, setOpen] = useState(false); const qc = useQueryClient(); const toast = useToast();
  const notif = useResource('notifications', { limit: '30' });
  const rem = useResource('reminders', { limit: '50' });
  const unread = (notif.data?.items || []).filter(i => i.status !== 'read');
  const due = (rem.data?.items || []).filter(i => i.status !== 'completed' && new Date(dateOf(i)) <= new Date(Date.now() + 3 * 864e5));
  const count = unread.length + due.length;
  const markRead = async (id: string) => { try { await put(`/resources/notifications/${id}`, { status: 'read' }); qc.invalidateQueries({ queryKey: ['resource', 'notifications'] }); } catch (e: any) { toast(e.message, false); } };
  return (
    <div className="relative">
      <button className="p-2.5 rounded-xl hover:bg-white/10 relative" onClick={() => setOpen(o => !o)} aria-label="Notifications">
        <Bell size={20} />{count > 0 && <span className="absolute -top-0.5 -right-0.5 bg-rose-500 text-white text-[10px] font-black rounded-full min-w-[18px] h-[18px] grid place-items-center px-1">{count}</span>}
      </button>
      {open && <div className="card absolute right-0 top-12 z-50 w-[340px] max-w-[90vw] p-3 shadow-2xl max-h-[70vh] overflow-y-auto scroll-thin">
        <div className="font-extrabold mb-2">Notification centre</div>
        {count === 0 && <p className="muted text-sm">You’re all caught up. Upcoming reminders will appear here.</p>}
        {unread.map((n: AnyRec) => <div key={n._id} className="py-2.5 border-b border-white/5 text-sm">
          <div className="font-bold">{titleOf(n)}</div>{n.notes && <div className="muted">{n.notes}</div>}
          <button className="text-emerald-400 font-bold text-xs mt-1" onClick={() => markRead(n._id)}>Mark as read</button></div>)}
        {due.map((r: AnyRec) => <button key={r._id} onClick={() => { navigate('reminders'); setOpen(false); }}
          className="w-full text-left py-2.5 border-b border-white/5 text-sm hover:opacity-80">
          <Badge color={new Date(dateOf(r)) < new Date() ? '#fb7185' : '#fb923c'}>{new Date(dateOf(r)) < new Date() ? 'Overdue' : 'Upcoming'}</Badge>
          <span className="font-bold ml-2">{titleOf(r)}</span>
          <span className="muted block mt-0.5">{fmtDate(dateOf(r))}{r.amountMinor ? ` · ${fmt(r.amountMinor, privacy)}` : ''}</span></button>)}
        <button className="text-emerald-400 font-bold text-sm mt-3" onClick={() => { navigate('notifications'); setOpen(false); }}>View all notifications</button>
      </div>}
    </div>
  );
}

/* ================= quick add ================= */
function QuickAdd({ open, onClose }: any) {
  const toast = useToast(); const qc = useQueryClient();
  const accounts = useResource('accounts', {}, open); const contacts = useResource('contacts', {}, open);
  const schema = z.object({ title: z.string().min(1, 'Title required'), amount: z.coerce.number().positive('Amount must be positive') }).passthrough();
  const { register, handleSubmit, reset, formState: { errors, isSubmitting } } = useForm({ resolver: zodResolver(schema),
    defaultValues: { type: 'expense', category: 'Food', paymentMethod: 'UPI', date: new Date().toISOString().slice(0, 10), status: 'confirmed' } as any });
  const submit = async (v: any) => {
    try {
      await post('/resources/transactions', { title: v.title, type: v.type, amountMinor: toMinor(v.amount), category: v.category,
        paymentMethod: v.paymentMethod, accountId: v.accountId || undefined, toAccountId: v.toAccountId || undefined,
        contactId: v.contactId || undefined, date: new Date(v.date).toISOString(), status: 'confirmed', notes: v.notes, idempotencyKey: uid() });
      toast('Transaction added'); reset(); onClose();
      qc.invalidateQueries({ queryKey: ['resource'] }); qc.invalidateQueries({ queryKey: ['dashboard'] });
    } catch (e: any) { toast(e.message, false); }
  };
  return (
    <Dialog open={open} onClose={onClose} title="Quick add transaction">
      <form onSubmit={handleSubmit(submit)} className="grid sm:grid-cols-2 gap-3">
        <Field label="Type"><select className="input" {...register('type')}>
          {['expense','income','transfer','lending','borrowing','repayment_received','repayment_paid','investment_buy','investment_sell','refund','goal_contribution'].map(t =>
            <option key={t} value={t}>{t.replace(/_/g, ' ')}</option>)}</select></Field>
        <Field label="Amount (₹)" error={errors.amount?.message as string}><Input type="number" step="0.01" min="0" autoFocus {...register('amount')} /></Field>
        <div className="sm:col-span-2"><Field label="Title" error={errors.title?.message as string}><Input placeholder="e.g. Lunch, Salary, Rent" {...register('title')} /></Field></div>
        <Field label="Category"><input className="input" list="qa-cats" {...register('category')} /><datalist id="qa-cats">{CATEGORIES.map(c => <option key={c} value={c} />)}</datalist></Field>
        <Field label="Payment method"><select className="input" {...register('paymentMethod')}>{PAYMENT_METHODS.map(p => <option key={p}>{p}</option>)}</select></Field>
        <Field label="Account"><select className="input" {...register('accountId')}><option value="">No account</option>
          {(accounts.data?.items || []).map((a: AnyRec) => <option key={a._id} value={a._id}>{a.name}</option>)}</select></Field>
        <Field label="To account (transfer)"><select className="input" {...register('toAccountId')}><option value="">—</option>
          {(accounts.data?.items || []).map((a: AnyRec) => <option key={a._id} value={a._id}>{a.name}</option>)}</select></Field>
        <Field label="Contact (lending)"><select className="input" {...register('contactId')}><option value="">—</option>
          {(contacts.data?.items || []).map((a: AnyRec) => <option key={a._id} value={a._id}>{a.name}</option>)}</select></Field>
        <Field label="Date"><Input type="date" {...register('date')} /></Field>
        <div className="sm:col-span-2"><Field label="Notes"><Input {...register('notes')} /></Field></div>
        <div className="sm:col-span-2 flex gap-2 justify-end"><Button type="button" variant="ghost" onClick={onClose}>Cancel</Button>
          <Button type="submit" disabled={isSubmitting}>{isSubmitting ? 'Saving…' : 'Save transaction'}</Button></div>
      </form>
    </Dialog>
  );
}

/* ================= dashboard ================= */
const PRESETS = ['Today','Yesterday','This week','This month','Last month','Last 3 months','Last 6 months','This year','Financial year','All time','Custom'];
function presetRange(p: string, custom: { from: string; to: string }) {
  const now = new Date(); const iso = (d: Date) => d.toISOString();
  const start = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate());
  // Stable end-of-today: using iso(now) here changed the query key on every
  // render, so the dashboard refetched forever and stayed on skeletons.
  const endToday = iso(new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1));
  switch (p) {
    case 'Today': return { from: iso(start(now)), to: endToday };
    case 'Yesterday': { const y = new Date(now); y.setDate(y.getDate() - 1); return { from: iso(start(y)), to: iso(start(now)) }; }
    case 'This week': { const d = start(now); d.setDate(d.getDate() - ((d.getDay() + 6) % 7)); return { from: iso(d), to: endToday }; }
    case 'This month': return { from: iso(new Date(now.getFullYear(), now.getMonth(), 1)), to: endToday };
    case 'Last month': return { from: iso(new Date(now.getFullYear(), now.getMonth() - 1, 1)), to: iso(new Date(now.getFullYear(), now.getMonth(), 1)) };
    case 'Last 3 months': return { from: iso(new Date(now.getFullYear(), now.getMonth() - 2, 1)), to: endToday };
    case 'Last 6 months': return { from: iso(new Date(now.getFullYear(), now.getMonth() - 5, 1)), to: endToday };
    case 'This year': return { from: iso(new Date(now.getFullYear(), 0, 1)), to: endToday };
    case 'Financial year': { const y = now.getMonth() >= 3 ? now.getFullYear() : now.getFullYear() - 1; return { from: iso(new Date(y, 3, 1)), to: endToday }; }
    case 'Custom': return { from: custom.from ? new Date(custom.from).toISOString() : '', to: custom.to ? new Date(custom.to).toISOString() : '' };
    default: return { from: '', to: '' };
  }
}
const num = (row: AnyRec, keys: string[]) => { for (const k of keys) if (row?.[k] != null) return Number(row[k]) / (/minor/i.test(k) ? 100 : 1); return 0; };
const label = (row: AnyRec) => row.label || row.name || row.month || row.date || row.category || '';
const series = (rows: any[] = []) => rows.map(r => ({
  name: String(label(r)).slice(0, 14),
  income: num(r, ['incomeMinor','income']), expense: num(r, ['expenseMinor','expensesMinor','expense','expenses']),
  savings: num(r, ['savingsMinor','savings']), netWorth: num(r, ['netWorthMinor','netWorth','valueMinor','value']),
  budget: num(r, ['budgetMinor','budget']), actual: num(r, ['actualMinor','actual','spentMinor','spent']),
  lent: num(r, ['lentMinor','lent','receivablesMinor','receivables']), borrowed: num(r, ['borrowedMinor','borrowed','payablesMinor','payables']),
  forecast: num(r, ['forecastMinor','forecast','balanceMinor','balance']), value: num(r, ['valueMinor','amountMinor','value','amount']),
}));
const PIE_COLORS = ['#10b981','#fb7185','#a78bfa','#fb923c','#38bdf8','#facc15','#34d399','#f472b6','#818cf8','#94a3b8'];
const chartTip = { contentStyle: { background: '#0d1626', border: '1px solid #1e2b42', borderRadius: 12, color: '#f1f5f9' },
  formatter: (v: any) => [`₹${Number(v).toLocaleString('en-IN')}`, undefined] as any };

function ChartCard({ title, children, empty }: any) {
  return <Card className="p-4 fade-up"><h3 className="font-extrabold mb-3">{title}</h3>
    {empty ? <p className="muted text-sm py-10 text-center">No data in this period yet.</p> : children}</Card>;
}
function Dashboard({ privacy, navigate, openQuick, user, analytics }: any) {
  const [preset, setPreset] = useState('This month');
  const [custom, setCustom] = useState({ from: '', to: '' });
  const range = presetRange(preset, custom);
  const q = useDashboard(range.from, range.to);
  const d = q.data || {}; const s = d.summary || {}; const ch = d.charts || {};
  const [hidden, setHidden] = useState<string[]>(() => JSON.parse(localStorage.getItem('wf-hidden-widgets') || '[]'));
  const [order, setOrder] = useState<string[]>(() => JSON.parse(localStorage.getItem('wf-widget-order') || '["charts","widgets","insights"]'));
  const toggleWidget = (w: string) => { const next = hidden.includes(w) ? hidden.filter(x => x !== w) : [...hidden, w]; setHidden(next); localStorage.setItem('wf-hidden-widgets', JSON.stringify(next)); };
  const move = (w: string, dir: number) => { const next = [...order]; const i = next.indexOf(w); const j = i + dir; if (j < 0 || j >= next.length) return;
    [next[i], next[j]] = [next[j], next[i]]; setOrder(next); localStorage.setItem('wf-widget-order', JSON.stringify(next)); };
  const cards: [string, any, string, string?][] = [
    ['Total available balance', s.liquidBalanceMinor, '#10b981', 'accounts'], ['Monthly salary / income', s.monthlyIncomeMinor, '#10b981', 'salary-income'],
    ['Total monthly income', s.monthlyIncomeMinor, '#34d399', 'salary-income'], ['Total monthly expenses', s.monthlyExpenseMinor, '#fb7185', 'expenses'],
    ['Monthly savings', s.monthlySavingsMinor, '#10b981', 'goals'], ['Savings rate', null, '#10b981'],
    ['Total investments', s.investmentsMinor, '#a78bfa', 'investments'], ['Total assets', s.assetsMinor, '#38bdf8', 'networth'],
    ['Total liabilities', s.liabilitiesMinor, '#fb7185', 'debts'], ['Net worth', s.netWorthMinor, '#a78bfa', 'networth'],
    ['Money lent (receivable)', s.receivablesMinor, '#10b981', 'money-lent'], ['Money borrowed (payable)', s.payablesMinor, '#fb923c', 'money-borrowed'],
    ['Pending receivables', s.receivablesMinor, '#38bdf8', 'money-lent'], ['Upcoming payments', s.upcomingPaymentsMinor, '#fb923c', 'bills'],
    ['Credit card outstanding', s.creditCardOutstandingMinor, '#fb7185', 'credit-cards'], ['Remaining budget', s.remainingBudgetMinor, '#fb923c', 'budgets'],
    ['Safe to spend today', s.safeToSpendTodayMinor, '#10b981', 'budgets'], ['Expected month-end balance', s.expectedMonthEndMinor, '#a78bfa', 'reports'],
  ];
  const isEmpty = !q.isLoading && Number(s.liquidBalanceMinor || 0) === 0 && (d.recentTransactions || []).length === 0;
  const health = Number(s.healthScore || 0);
  const sections: Record<string, React.ReactNode> = {
    charts: (
      <div className="grid lg:grid-cols-2 gap-4" key="charts">
        <ChartCard title="Income vs expenses" empty={!ch.incomeExpense?.length}>
          <ResponsiveContainer width="100%" height={260}><BarChart data={series(ch.incomeExpense)}>
            <CartesianGrid strokeDasharray="3 3" stroke="#ffffff14" /><XAxis dataKey="name" tick={{ fill: '#94a3b8', fontSize: 12 }} />
            <YAxis tick={{ fill: '#94a3b8', fontSize: 12 }} tickFormatter={(v: any) => `₹${Number(v).toLocaleString('en-IN')}`} />
            <Tooltip {...chartTip} /><Legend /><Bar dataKey="income" fill="#10b981" radius={[6,6,0,0]} /><Bar dataKey="expense" fill="#fb7185" radius={[6,6,0,0]} />
          </BarChart></ResponsiveContainer></ChartCard>
        <ChartCard title="Daily expense trend" empty={!ch.dailyExpenses?.length}>
          <ResponsiveContainer width="100%" height={260}><AreaChart data={series(ch.dailyExpenses)}>
            <CartesianGrid strokeDasharray="3 3" stroke="#ffffff14" /><XAxis dataKey="name" tick={{ fill: '#94a3b8', fontSize: 12 }} />
            <YAxis tick={{ fill: '#94a3b8', fontSize: 12 }} /><Tooltip {...chartTip} />
            <Area dataKey="expense" stroke="#fb7185" fill="#fb718533" strokeWidth={2.5} /></AreaChart></ResponsiveContainer></ChartCard>
        <ChartCard title="Category-wise spending" empty={!ch.categorySpending?.length}>
          <ResponsiveContainer width="100%" height={260}><RPieChart>
            <Pie data={series(ch.categorySpending)} dataKey="value" nameKey="name" innerRadius={62} outerRadius={98} paddingAngle={2}>
              {series(ch.categorySpending).map((_: any, i: number) => <Cell key={i} fill={PIE_COLORS[i % PIE_COLORS.length]} />)}</Pie>
            <Tooltip {...chartTip} /><Legend /></RPieChart></ResponsiveContainer></ChartCard>
        <ChartCard title="Savings & net worth trend" empty={!ch.savingsTrend?.length && !ch.netWorthTrend?.length}>
          <ResponsiveContainer width="100%" height={260}><RLineChart data={series(ch.savingsTrend?.length ? ch.savingsTrend : ch.netWorthTrend)}>
            <CartesianGrid strokeDasharray="3 3" stroke="#ffffff14" /><XAxis dataKey="name" tick={{ fill: '#94a3b8', fontSize: 12 }} />
            <YAxis tick={{ fill: '#94a3b8', fontSize: 12 }} /><Tooltip {...chartTip} /><Legend />
            <Line dataKey="savings" stroke="#10b981" strokeWidth={2.5} dot={false} /><Line dataKey="netWorth" stroke="#a78bfa" strokeWidth={2.5} dot={false} />
          </RLineChart></ResponsiveContainer></ChartCard>
        <ChartCard title="Budget vs actual" empty={!ch.budgetVsActual?.length}>
          <ResponsiveContainer width="100%" height={240}><BarChart data={series(ch.budgetVsActual)}>
            <CartesianGrid strokeDasharray="3 3" stroke="#ffffff14" /><XAxis dataKey="name" tick={{ fill: '#94a3b8', fontSize: 12 }} />
            <YAxis tick={{ fill: '#94a3b8', fontSize: 12 }} /><Tooltip {...chartTip} /><Legend />
            <Bar dataKey="budget" fill="#fb923c" radius={[6,6,0,0]} /><Bar dataKey="actual" fill="#fb7185" radius={[6,6,0,0]} /></BarChart></ResponsiveContainer></ChartCard>
        <ChartCard title="Lending, borrowing & cash-flow forecast" empty={!ch.lendingBorrowing?.length && !ch.cashFlowForecast?.length}>
          <ResponsiveContainer width="100%" height={240}><BarChart data={series(ch.lendingBorrowing?.length ? ch.lendingBorrowing : ch.cashFlowForecast)}>
            <CartesianGrid strokeDasharray="3 3" stroke="#ffffff14" /><XAxis dataKey="name" tick={{ fill: '#94a3b8', fontSize: 12 }} />
            <YAxis tick={{ fill: '#94a3b8', fontSize: 12 }} /><Tooltip {...chartTip} /><Legend />
            <Bar dataKey="lent" fill="#10b981" radius={[6,6,0,0]} /><Bar dataKey="borrowed" fill="#fb923c" radius={[6,6,0,0]} /><Bar dataKey="forecast" fill="#a78bfa" radius={[6,6,0,0]} />
          </BarChart></ResponsiveContainer></ChartCard>
        <Card className="p-4 lg:col-span-2 fade-up"><h3 className="font-extrabold mb-3">Spending calendar heatmap</h3>
          {(ch.heatmap || []).length === 0 ? <p className="muted text-sm">No spending recorded in this period.</p> : (
            <div className="flex flex-wrap gap-1.5">{(ch.heatmap || []).map((h: AnyRec, i: number) => {
              const v = num(h, ['amountMinor','valueMinor','amount','value','expenseMinor','expense']);
              const max = Math.max(...(ch.heatmap || []).map((x: AnyRec) => num(x, ['amountMinor','valueMinor','amount','value','expenseMinor','expense'])), 1);
              return <div key={i} title={`${fmtDate(h.date || h.label)} · ₹${v.toLocaleString('en-IN')}`}
                className="w-8 h-8 rounded-lg grid place-items-center text-[10px] font-bold"
                style={{ background: `rgba(251,113,133,${0.12 + 0.75 * (v / max)})`, color: v / max > 0.55 ? '#fff' : 'var(--muted)' }}>
                {String(h.date || h.label || '').slice(8, 10) || i + 1}</div>;
            })}</div>)}
        </Card>
      </div>
    ),
    widgets: (
      <div className="grid md:grid-cols-2 xl:grid-cols-3 gap-4" key="widgets">
        <ListWidget title="Recent transactions" icon={<ArrowLeftRight size={17} />} items={d.recentTransactions} privacy={privacy}
          empty="No transactions yet." onClick={() => navigate('transactions')} />
        <ListWidget title="Upcoming bills" icon={<Clock size={17} />} items={d.upcomingBills} privacy={privacy} empty="No upcoming bills." onClick={() => navigate('bills')} />
        <ListWidget title="Pending repayments" icon={<HandCoins size={17} />} items={d.pendingRepayments} privacy={privacy} empty="Nobody owes you right now." onClick={() => navigate('money-lent')} />
        <ListWidget title="Overdue payments" icon={<AlertTriangle size={17} className="text-rose-400" />} items={d.overdue} privacy={privacy} empty="Nothing overdue. 🎉" onClick={() => navigate('reminders')} />
        <Card className="p-4 fade-up"><h3 className="font-extrabold flex gap-2 items-center mb-3"><Target size={17} className="text-emerald-400" /> Goal progress</h3>
          {(d.goals || []).length === 0 ? <p className="muted text-sm">No goals yet — create your first savings goal.</p> :
            (d.goals || []).slice(0, 5).map((g: AnyRec) => { const pct = g.targetMinor ? Math.min(100, Number(g.currentMinor || 0) / Number(g.targetMinor) * 100) : 0; return (
              <button key={g._id} onClick={() => navigate('goals')} className="w-full text-left mb-3">
                <div className="flex justify-between text-sm font-bold"><span>{titleOf(g)}</span><span>{pct.toFixed(0)}%</span></div>
                <div className="h-2.5 rounded-full bg-white/10 mt-1 overflow-hidden"><div className="h-full" style={{ width: `${pct}%`, background: 'linear-gradient(90deg,#059669,#a78bfa)' }} /></div>
                <div className="muted text-xs mt-1">{fmt(g.currentMinor, privacy)} of {fmt(g.targetMinor, privacy)}</div></button>); })}
        </Card>
        <Card className="p-4 fade-up"><h3 className="font-extrabold flex gap-2 items-center mb-3"><PieChart size={17} className="text-orange-400" /> Top spending categories</h3>
          {(d.topCategories || []).length === 0 ? <p className="muted text-sm">Add expenses to see where money goes.</p> :
            (d.topCategories || []).slice(0, 6).map((c: AnyRec, i: number) => (
              <div key={i} className="flex justify-between py-2 border-b border-white/5 text-sm"><span className="font-semibold">{label(c) || c.category}</span>
                <b>{fmt(c.amountMinor ?? c.valueMinor ?? c.amount, privacy)}</b></div>))}
        </Card>
      </div>
    ),
    insights: (
      <div className="grid lg:grid-cols-3 gap-4" key="insights">
        <Card className="p-5 fade-up"><h3 className="font-extrabold flex gap-2 items-center"><Trophy size={18} className="text-amber-400" /> Financial health score</h3>
          <div className="flex items-center gap-4 mt-4">
            <div className="relative w-24 h-24 shrink-0">
              <svg viewBox="0 0 100 100" className="w-24 h-24 -rotate-90"><circle cx="50" cy="50" r="42" fill="none" stroke="#ffffff14" strokeWidth="10" />
                <circle cx="50" cy="50" r="42" fill="none" stroke={health >= 70 ? '#10b981' : health >= 40 ? '#fb923c' : '#fb7185'} strokeWidth="10"
                  strokeDasharray={`${Math.min(100, health) * 2.64} 264`} strokeLinecap="round" /></svg>
              <div className="absolute inset-0 grid place-items-center font-black text-2xl">{Math.round(health)}</div></div>
            <div className="text-sm muted">Transparent score from savings rate, budget adherence, debt load and emergency cover.
              {s.healthBreakdown && <div className="mt-2 space-y-1">{Object.entries(s.healthBreakdown).map(([k, v]: any) => (
                <div key={k} className="flex justify-between gap-4"><span className="capitalize">{k.replace(/([A-Z])/g, ' $1')}</span><b style={{ color: 'var(--text)' }}>{String(v)}</b></div>))}</div>}
            </div></div></Card>
        <Card className="p-5 lg:col-span-2 fade-up"><h3 className="font-extrabold flex gap-2 items-center"><Lightbulb size={18} className="text-amber-400" /> Smart insights</h3>
          {(d.insights || []).length === 0 ? <p className="muted text-sm mt-3">Insights appear once you have income, expenses, budgets or loans recorded.</p> :
            <ul className="mt-3 space-y-2.5">{(d.insights || []).map((ins: any, i: number) => (
              <li key={i} className="flex gap-2.5 text-sm bg-white/5 rounded-xl p-3"><Sparkles size={16} className="text-violet-400 shrink-0 mt-0.5" />
                <span>{typeof ins === 'string' ? ins : ins.message || ins.title || JSON.stringify(ins)}</span></li>))}</ul>}
        </Card>
      </div>
    ),
  };
  return (
    <div>
      <PageHead title={analytics ? 'Analytics' : `Namaste, ${String(user?.name || '').split(' ')[0] || 'there'} 👋`}
        sub="Your complete financial overview — salary, spending, savings, lending and wealth.">
        <Button onClick={openQuick}><Plus size={17} /> Add transaction</Button>
      </PageHead>
      <div className="flex flex-wrap gap-1.5 mb-5 no-print" role="tablist" aria-label="Date range">
        {PRESETS.map(p => <button key={p} onClick={() => setPreset(p)}
          className={`badge !py-1.5 !px-3 ${preset === p ? '!bg-emerald-500 !text-white' : 'hover:opacity-80'}`}>{p}</button>)}
        {preset === 'Custom' && <span className="flex gap-1.5 items-center">
          <input type="date" className="input w-auto !py-1.5" value={custom.from} onChange={e => setCustom({ ...custom, from: e.target.value })} aria-label="From" />
          <input type="date" className="input w-auto !py-1.5" value={custom.to} onChange={e => setCustom({ ...custom, to: e.target.value })} aria-label="To" /></span>}
        <span className="ml-auto flex gap-1.5">
          {['charts','widgets','insights'].map(w => <button key={w} className="badge !py-1.5 capitalize" onClick={() => toggleWidget(w)}>
            {hidden.includes(w) ? 'Show' : 'Hide'} {w}</button>)}
        </span>
      </div>
      {q.isLoading ? <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3">{Array.from({ length: 8 }).map((_, i) => <Skeleton key={i} />)}</div>
      : q.isError ? <Empty title="Dashboard unavailable" body={(q.error as any)?.message} action={<Button onClick={() => q.refetch()}>Retry</Button>} />
      : <>
        {isEmpty && <Card className="p-6 mb-5 fade-up" >
          <h2 className="font-black text-xl">Welcome to Wolf Finance 🐺</h2>
          <p className="muted text-sm mt-1 mb-4">Your profile starts empty — no demo data. Set up in three steps:</p>
          <div className="flex flex-wrap gap-2">
            <Button onClick={() => navigate('accounts')}>1 · Add an account</Button>
            <Button variant="purple" onClick={() => navigate('salary-income')}>2 · Add salary / income</Button>
            <Button variant="ghost" onClick={openQuick}>3 · Record first transaction</Button>
          </div></Card>}
        <div className="grid grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-3 mb-5">
          {cards.map(([labelText, value, color, pageId]) => (
            <button key={labelText} onClick={() => pageId && navigate(pageId)} className="card p-4 text-left fade-up hover:scale-[1.02] transition">
              <div className="muted text-[11px] font-black uppercase tracking-wide leading-tight">{labelText}</div>
              <div className="text-lg sm:text-[22px] font-black mt-1.5 truncate" style={{ color }}>
                {labelText === 'Savings rate' ? `${Number(s.savingsRate || 0).toFixed(1)}%` : fmt(value, privacy)}</div>
            </button>))}
        </div>
        <div className="space-y-4">
          {order.filter(w => !hidden.includes(w)).map(w => (
            <section key={w}>
              <div className="flex justify-end gap-1 mb-1.5 no-print">
                <button className="badge" onClick={() => move(w, -1)} aria-label={`Move ${w} up`}>↑ Move up</button>
                <button className="badge" onClick={() => move(w, 1)} aria-label={`Move ${w} down`}>↓ Move down</button>
              </div>
              {sections[w]}
            </section>))}
        </div>
      </>}
    </div>
  );
}
function ListWidget({ title, icon, items, privacy, empty, onClick }: any) {
  return <Card className="p-4 fade-up"><h3 className="font-extrabold flex gap-2 items-center mb-2">{icon} {title}</h3>
    {(!items || items.length === 0) ? <p className="muted text-sm">{empty}</p> : items.slice(0, 6).map((i: AnyRec) => (
      <button key={i._id || i.id} onClick={onClick} className="w-full flex justify-between gap-3 py-2 border-b border-white/5 text-left text-sm hover:opacity-80">
        <span className="min-w-0"><span className="font-semibold truncate block">{titleOf(i)}</span>
          <span className="muted text-xs">{fmtDate(dateOf(i))}{i.category ? ` · ${i.category}` : ''}{i.status ? ` · ${String(i.status).replace('_', ' ')}` : ''}</span></span>
        <b className="shrink-0" style={{ color: i.type === 'income' ? '#10b981' : i.type === 'expense' ? '#fb7185' : undefined }}>
          {i.type === 'income' ? '+' : i.type === 'expense' ? '−' : ''}{fmt(i.outstandingMinor ?? amountOf(i), privacy)}</b>
      </button>))}
  </Card>;
}
export { ArrowUpCircle, ArrowDownCircle, Gem, fmtNum };

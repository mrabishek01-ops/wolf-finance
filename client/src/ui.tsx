import React, { createContext, forwardRef, useCallback, useContext, useState } from 'react';
import { X, CheckCircle2, AlertCircle, Inbox } from 'lucide-react';

/* ---------- shadcn-style primitives (local) ---------- */
export const Button = ({ variant = 'primary', size, className = '', ...p }: any) => (
  <button className={`btn btn-${variant} ${size === 'sm' ? 'btn-sm' : ''} ${className}`} {...p} />
);
export const Card = ({ className = '', children }: any) => <div className={`card ${className}`}>{children}</div>;
// forwardRef is required: react-hook-form reads field values through the ref.
// Without it, filled fields submit as undefined ("Required" on a filled email).
export const Input = forwardRef<HTMLInputElement, any>((p, ref) => <input ref={ref} className="input" {...p} />);
export const Badge = ({ children, color }: any) => (
  <span className="badge" style={color ? { background: color + '26', color } : undefined}>{children}</span>
);
export function Field({ label, children, error }: any) {
  return <label className="block"><span className="label">{label}</span>{children}{error && <span className="text-rose-400 text-xs">{error}</span>}</label>;
}
export function Dialog({ open, onClose, title, children, wide }: any) {
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-[70] flex items-end sm:items-center justify-center p-3" role="dialog" aria-modal="true" aria-label={title}>
      <div className="absolute inset-0 bg-black/60 backdrop-blur-sm" onClick={onClose} />
      <div className={`card relative w-full ${wide ? 'max-w-3xl' : 'max-w-lg'} max-h-[92vh] overflow-y-auto scroll-thin p-5 fade-up`}>
        <div className="flex items-center justify-between mb-4">
          <h3 className="font-extrabold text-lg">{title}</h3>
          <button onClick={onClose} aria-label="Close" className="p-1.5 rounded-lg hover:bg-white/10"><X size={20} /></button>
        </div>
        {children}
      </div>
    </div>
  );
}
export function Confirm({ open, title, body, onCancel, onConfirm, busy }: any) {
  return (
    <Dialog open={open} onClose={onCancel} title={title}>
      <p className="muted text-sm mb-5">{body}</p>
      <div className="flex gap-2 justify-end">
        <Button variant="ghost" onClick={onCancel}>Cancel</Button>
        <Button variant="danger" disabled={busy} onClick={onConfirm}>{busy ? 'Working…' : 'Confirm'}</Button>
      </div>
    </Dialog>
  );
}
export const Skeleton = ({ h = 110 }: any) => <div className="skeleton" style={{ height: h }} aria-hidden />;
export function Empty({ title = 'Nothing here yet', body = 'Add your first record to get started.', action }: any) {
  return (
    <div className="card p-8 text-center fade-up">
      <Inbox className="mx-auto mb-3 muted" size={36} />
      <div className="font-bold">{title}</div><p className="muted text-sm mt-1">{body}</p>
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}
export function PageHead({ title, sub, children }: any) {
  return (
    <div className="flex flex-wrap items-start justify-between gap-3 mb-5 fade-up">
      <div><h1 className="text-2xl sm:text-3xl font-black tracking-tight">{title}</h1>{sub && <p className="muted text-sm mt-1">{sub}</p>}</div>
      <div className="flex gap-2 flex-wrap">{children}</div>
    </div>
  );
}

/* ---------- toast ---------- */
const ToastCtx = createContext<(msg: string, ok?: boolean) => void>(() => {});
export const useToast = () => useContext(ToastCtx);
export function ToastProvider({ children }: any) {
  const [toasts, setToasts] = useState<any[]>([]);
  const push = useCallback((msg: string, ok = true) => {
    const id = Date.now() + Math.random();
    setToasts(t => [...t, { id, msg, ok }]);
    setTimeout(() => setToasts(t => t.filter(x => x.id !== id)), 3800);
  }, []);
  return (
    <ToastCtx.Provider value={push}>{children}
      <div className="fixed bottom-24 sm:bottom-6 right-4 z-[90] space-y-2" aria-live="polite">
        {toasts.map(t => (
          <div key={t.id} className="card px-4 py-3 flex items-center gap-2 text-sm font-semibold fade-up shadow-xl">
            {t.ok ? <CheckCircle2 size={18} className="text-emerald-400" /> : <AlertCircle size={18} className="text-rose-400" />}{t.msg}
          </div>
        ))}
      </div>
    </ToastCtx.Provider>
  );
}

/* ---------- wolf logo ---------- */
export function WolfLogo({ size = 40 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 100 100" role="img" aria-label="Wolf Finance logo">
      <defs><linearGradient id="wg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#10b981" /><stop offset="1" stopColor="#7c3aed" /></linearGradient></defs>
      <rect width="100" height="100" rx="22" fill="#0b1220" />
      <path d="M22 18 L40 34 L50 26 L60 34 L78 18 L72 52 L50 82 L28 52 Z" fill="url(#wg)" />
      <circle cx="40" cy="48" r="4" fill="#0b1220" /><circle cx="60" cy="48" r="4" fill="#0b1220" />
      <path d="M44 64 L50 70 L56 64" stroke="#0b1220" strokeWidth="4" fill="none" strokeLinecap="round" />
    </svg>
  );
}

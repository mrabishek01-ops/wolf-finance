import crypto from 'crypto';
import type { Request, Response, NextFunction } from 'express';
export const sha256 = (s: string) => crypto.createHash('sha256').update(s).digest('hex');
export const randomToken = () => crypto.randomBytes(32).toString('hex');
export const asyncH = (fn: any) => (req: Request, res: Response, next: NextFunction) => Promise.resolve(fn(req, res, next)).catch(next);
export class HttpError extends Error { constructor(public status: number, message: string) { super(message); } }
export const bad = (m: string) => new HttpError(400, m);
export const notFound = (m = 'Not found') => new HttpError(404, m);
export function cleanBody(body: any): any {
  if (!body || typeof body !== 'object' || Array.isArray(body)) return {};
  const out: any = {};
  for (const [k, v] of Object.entries(body)) {
    if (['userId', 'passwordHash', '__proto__', 'constructor', 'prototype'].includes(k) || k.startsWith('$') || k.includes('.')) continue;
    out[k] = v;
  }
  // Integer paise enforcement for *Minor fields
  for (const k of Object.keys(out)) if (/Minor$/.test(k) && out[k] != null) {
    const n = Number(out[k]); if (!Number.isFinite(n)) throw bad(`${k} must be a number`);
    out[k] = Math.trunc(n);
  }
  return out;
}
export const toPlain = (d: any) => d?.toObject ? d.toObject() : d;
export function istMonthRange(now = new Date()) {
  // Asia/Kolkata is UTC+5:30 year-round.
  const ist = new Date(now.getTime() + 5.5 * 3600e3);
  const start = new Date(Date.UTC(ist.getUTCFullYear(), ist.getUTCMonth(), 1) - 5.5 * 3600e3);
  const end = new Date(Date.UTC(ist.getUTCFullYear(), ist.getUTCMonth() + 1, 1) - 5.5 * 3600e3);
  const daysInMonth = new Date(Date.UTC(ist.getUTCFullYear(), ist.getUTCMonth() + 1, 0)).getUTCDate();
  return { start, end, day: ist.getUTCDate(), daysInMonth, daysRemaining: Math.max(1, daysInMonth - ist.getUTCDate() + 1) };
}
export function parseCsv(text: string): Record<string, string>[] {
  const rows: string[][] = []; let row: string[] = [], cell = '', quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) { if (c === '"' && text[i + 1] === '"') { cell += '"'; i++; } else if (c === '"') quoted = false; else cell += c; }
    else if (c === '"') quoted = true;
    else if (c === ',') { row.push(cell); cell = ''; }
    else if (c === '\n') { row.push(cell); rows.push(row); row = []; cell = ''; }
    else if (c !== '\r') cell += c;
  }
  if (cell || row.length) { row.push(cell); rows.push(row); }
  const [head, ...data] = rows.filter(r => r.some(c => c.trim()));
  if (!head) return [];
  const keys = head.map(h => h.trim());
  return data.map(r => Object.fromEntries(keys.map((k, i) => [k, (r[i] ?? '').trim()])));
}
export const csvEscape = (v: any) => {
  const s = v == null ? '' : String(v);
  return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
};
export function toCsv(items: any[], fields: string[]): string {
  return [fields.join(','), ...items.map(it => fields.map(f => csvEscape(it[f])).join(','))].join('\n');
}

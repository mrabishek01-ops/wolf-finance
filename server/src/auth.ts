import bcrypt from 'bcryptjs';
import type { Request, Response, NextFunction } from 'express';
import { Session, User } from './models';
import { randomToken, sha256, HttpError } from './utils';
import { config } from './config';
export const COOKIE = 'wolf_session';
export const hashPassword = (p: string) => bcrypt.hash(p, 12);
export const verifyPassword = (p: string, h: string) => bcrypt.compare(p, h);
export async function createSession(res: Response, userId: any, req: Request) {
  const token = randomToken();
  await Session.create({ userId, tokenHash: sha256(token), expiresAt: new Date(Date.now() + 30 * 864e5), userAgent: req.headers['user-agent'] });
  res.cookie(COOKIE, token, { httpOnly: true, sameSite: 'lax', secure: config.isProd, maxAge: 30 * 864e5, path: '/' });
}
export async function requireAuth(req: any, _res: Response, next: NextFunction) {
  try {
    const token = req.cookies?.[COOKIE] || (req.headers.authorization || '').replace(/^Bearer\s+/i, '');
    if (!token) throw new HttpError(401, 'Not authenticated');
    const session = await Session.findOne({ tokenHash: sha256(token), expiresAt: { $gt: new Date() } });
    if (!session) throw new HttpError(401, 'Session expired');
    const user = await User.findOne({ _id: session.userId, deletedAt: null });
    if (!user) throw new HttpError(401, 'User not found');
    req.user = user; req.session = session; next();
  } catch (e) { next(e); }
}

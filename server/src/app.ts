import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import cookieParser from 'cookie-parser';
import rateLimit from 'express-rate-limit';
import path from 'path';
import fs from 'fs';
import { ZodError } from 'zod';
import { router } from './routes';
import { config } from './config';
import { dbState } from './db';

export function createApp() {
  const app = express();
  app.set('trust proxy', 1);
  app.use(helmet({ contentSecurityPolicy: false }));
  // Same-origin requests (the deployed site calling itself) are always allowed,
  // even if APP_URL/CORS_ORIGINS still point at an old hostname. Without this,
  // module scripts send an Origin header and get a 500, leaving a loading screen.
  const isAllowedOrigin = (req: any, origin?: string) => {
    if (!origin) return true;
    if (config.corsOrigins.includes(origin)) return true;
    if (!config.isProd && /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin)) return true;
    try { return new URL(origin).host === req.headers.host; } catch { return false; }
  };
  app.use((req, res, next) => cors({
    credentials: true,
    origin: (origin, cb) => cb(null, isAllowedOrigin(req, origin)),
  })(req, res, next));
  // CSRF mitigation: mutating requests with a foreign Origin are rejected.
  app.use((req, res, next) => {
    const origin = req.headers.origin;
    if (origin && !['GET', 'HEAD', 'OPTIONS'].includes(req.method) && !isAllowedOrigin(req, origin)) {
      return res.status(403).json({ error: 'Foreign origin rejected' });
    }
    next();
  });
  app.use(express.json({ limit: '5mb' }));
  app.use(express.urlencoded({ extended: true, limit: '1mb' }));
  app.use(cookieParser());
  app.use('/api', rateLimit({ windowMs: 60e3, max: 600, standardHeaders: true, legacyHeaders: false }));
  app.get('/health', (_req, res) => res.json({ ok: true, service: 'wolf-finance', db: dbState(), time: new Date().toISOString() }));
  app.use('/api', router);
  app.use('/api', (_req, res) => res.status(404).json({ error: 'API route not found' }));
  const clientDist = path.resolve(__dirname, '../../client/dist');
  if (fs.existsSync(path.join(clientDist, 'index.html'))) {
    app.use(express.static(clientDist, {
      setHeaders: (res, filePath) => {
        if (filePath.endsWith('.html')) res.setHeader('Cache-Control', 'no-cache');
        else if (filePath.includes(`${path.sep}assets${path.sep}`)) res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
        else res.setHeader('Cache-Control', 'public, max-age=3600');
      },
    }));
    app.get('*', (_req, res) => { res.setHeader('Cache-Control', 'no-cache'); res.sendFile(path.join(clientDist, 'index.html')); });
  } else {
    app.get('/', (_req, res) => res.json({ ok: true, service: 'wolf-finance-api', note: 'Client build not present; API at /api, health at /health' }));
  }
  app.use((err: any, _req: any, res: any, _next: any) => {
    if (err instanceof ZodError) return res.status(400).json({ error: 'Validation failed', details: err.issues.map(i => ({ path: i.path.join('.'), message: i.message })) });
    if (err?.code === 11000) return res.status(409).json({ error: 'Duplicate record' });
    const status = err?.status || 500;
    if (status >= 500) console.error('[error]', err);
    res.status(status).json({ error: status >= 500 ? 'Internal server error' : err.message });
  });
  return app;
}

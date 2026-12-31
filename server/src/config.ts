import dotenv from 'dotenv';
dotenv.config();
export const config = {
  env: process.env.NODE_ENV || 'development',
  isProd: process.env.NODE_ENV === 'production',
  port: Number(process.env.PORT || 5000),
  mongoUri: process.env.MONGODB_URI || '',
  sessionSecret: process.env.SESSION_SECRET || 'dev-only-change-me',
  appUrl: process.env.APP_URL || 'http://localhost:5173',
  corsOrigins: (process.env.CORS_ORIGINS || process.env.APP_URL || 'http://localhost:5173,http://localhost:5000')
    .split(',').map(s => s.trim()).filter(Boolean),
  cronSecret: process.env.CRON_SECRET || '',
  smtp: { host: process.env.SMTP_HOST || '', port: Number(process.env.SMTP_PORT || 587), user: process.env.SMTP_USER || '', pass: process.env.SMTP_PASS || '' },
  emailFrom: process.env.EMAIL_FROM || 'Wolf Finance <no-reply@example.com>',
  vapid: { publicKey: process.env.VAPID_PUBLIC_KEY || '', privateKey: process.env.VAPID_PRIVATE_KEY || '', subject: process.env.VAPID_SUBJECT || 'mailto:you@example.com' },
};
export const emailConfigured = () => Boolean(config.smtp.host && config.smtp.user && config.smtp.pass);
export const pushConfigured = () => Boolean(config.vapid.publicKey && config.vapid.privateKey);

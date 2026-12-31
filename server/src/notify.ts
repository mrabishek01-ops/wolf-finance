import nodemailer from 'nodemailer';
import webpush from 'web-push';
import { config, emailConfigured, pushConfigured } from './config';
let transporter: any = null;
export async function sendEmail(to: string, subject: string, text: string): Promise<boolean> {
  if (!emailConfigured()) { console.log(`[email unconfigured] would send to ${to}: ${subject}`); return false; }
  transporter ||= nodemailer.createTransport({ host: config.smtp.host, port: config.smtp.port, secure: config.smtp.port === 465, auth: { user: config.smtp.user, pass: config.smtp.pass } });
  await transporter.sendMail({ from: config.emailFrom, to, subject, text });
  return true;
}
export async function sendPush(subscriptions: any[], payload: { title: string; body: string }): Promise<number> {
  if (!pushConfigured() || !subscriptions?.length) return 0;
  webpush.setVapidDetails(config.vapid.subject, config.vapid.publicKey, config.vapid.privateKey);
  let sent = 0;
  for (const sub of subscriptions) {
    try { await webpush.sendNotification(sub, JSON.stringify(payload)); sent++; }
    catch (e: any) { console.warn('[push] failed', e.statusCode || e.message); }
  }
  return sent;
}

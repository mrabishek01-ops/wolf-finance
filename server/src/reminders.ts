import { RESOURCES, User, NotificationJob } from './models';
import { sendEmail, sendPush } from './notify';
import { formatINR } from './accounting';

function nextDate(d: Date, recurrence: string): Date | null {
  const n = new Date(d);
  switch (String(recurrence || '').toLowerCase()) {
    case 'daily': n.setDate(n.getDate() + 1); return n;
    case 'weekly': n.setDate(n.getDate() + 7); return n;
    case 'monthly': n.setMonth(n.getMonth() + 1); return n;
    case 'yearly': n.setFullYear(n.getFullYear() + 1); return n;
    default: return null;
  }
}
export async function processReminders(now = new Date()) {
  const Reminder = RESOURCES['reminders'];
  const due = await Reminder.find({
    deletedAt: null, status: { $in: ['active', 'pending'] },
    date: { $lte: now }, $or: [{ snoozedUntil: null }, { snoozedUntil: { $exists: false } }, { snoozedUntil: { $lte: now } }],
  }).limit(200);
  let processed = 0, sent = 0, failed = 0;
  for (const r of due) {
    // Skip/cancel when linked item is settled
    if (r.linkedType === 'person-loan' && r.linkedId) {
      const loan = await RESOURCES['person-loans'].findById(r.linkedId).lean() as any;
      if (loan && (loan.outstandingMinor ?? 1) <= 0) { r.status = 'cancelled'; await r.save(); continue; }
    }
    if (r.linkedType === 'bill' && r.linkedId) {
      const bill = await RESOURCES['bills'].findById(r.linkedId).lean() as any;
      if (bill && ['paid', 'settled'].includes(String(bill.status || '').toLowerCase())) { r.status = 'cancelled'; await r.save(); continue; }
    }
    const dedupeKey = `${r._id}:${new Date(r.date).toISOString().slice(0, 10)}`;
    if (r.lastDedupeKey === dedupeKey && r.lastSentAt) continue; // dedupe
    processed++;
    const title = r.title || 'Reminder';
    const body = `${title}${r.amountMinor ? ' — ' + formatINR(r.amountMinor) : ''} is due.`;
    try {
      await RESOURCES['notifications'].create({
        userId: r.userId, title, name: title, notes: body, type: 'reminder', status: 'unread',
        date: now, amountMinor: r.amountMinor || 0, metadata: { reminderId: String(r._id), dedupeKey },
      });
      const user: any = await User.findById(r.userId).lean();
      const methods: string[] = r.notifyMethods || ['in_app'];
      if (user && (methods.includes('email'))) await sendEmail(user.email, `Wolf Finance: ${title}`, body);
      if (user && methods.includes('push')) await sendPush(user.settings?.pushSubscriptions || [], { title, body });
      r.lastSentAt = now; r.lastDedupeKey = dedupeKey; r.attempts = (r.attempts || 0) + 1; r.lastError = undefined;
      const nxt = nextDate(new Date(r.date), r.recurrence);
      if (nxt) { r.date = nxt; r.status = 'active'; } else r.status = 'completed';
      await r.save();
      await NotificationJob.create({ userId: r.userId, title, status: 'sent', date: now, metadata: { dedupeKey, reminderId: String(r._id) } }).catch(() => {});
      sent++;
    } catch (e: any) {
      failed++;
      r.attempts = (r.attempts || 0) + 1; r.lastError = e.message;
      r.snoozedUntil = new Date(now.getTime() + Math.min(24, 2 ** r.attempts) * 3600e3); // exponential retry
      await r.save().catch(() => {});
      await NotificationJob.create({ userId: r.userId, title, status: 'failed', date: now, metadata: { dedupeKey, error: e.message } }).catch(() => {});
    }
  }
  return { processed, sent, failed };
}

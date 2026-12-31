import { connectDB, disconnectDB } from '../db';
import { processReminders } from '../reminders';
async function main() {
  await connectDB();
  const result = await processReminders();
  console.log('[reminders job]', result);
  await disconnectDB();
}
main().then(() => process.exit(0)).catch(async e => { console.error('[reminders job] failed:', e.message); await disconnectDB(); process.exit(1); });

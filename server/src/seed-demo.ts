// Optional demo seed: creates demo@wolffinance.local / demo12345 with sample data.
// Run explicitly with `npm run seed:demo`. Never runs automatically.
import { connectDB, disconnectDB } from './db';
import { User, RESOURCES, seedCategories } from './models';
import { hashPassword } from './auth';
import { createLedgerTx } from './ledger';
async function main() {
  await connectDB();
  const email = 'demo@wolffinance.local';
  let user = await User.findOne({ email });
  if (!user) user = await User.create({ name: 'Demo User', email, passwordHash: await hashPassword('demo12345') });
  await seedCategories(user._id);
  let account = await RESOURCES['accounts'].findOne({ userId: user._id, name: 'Demo Bank' });
  if (!account) account = await RESOURCES['accounts'].create({ userId: user._id, name: 'Demo Bank', type: 'bank', openingBalanceMinor: 0, balanceMinor: 0, currency: 'INR', status: 'active' });
  await createLedgerTx(user._id, { type: 'income', amountMinor: 5000000, accountId: String(account._id), title: 'Demo salary', category: 'Salary', idempotencyKey: 'demo-salary' });
  await createLedgerTx(user._id, { type: 'expense', amountMinor: 1000000, accountId: String(account._id), title: 'Demo rent', category: 'Rent', idempotencyKey: 'demo-rent' });
  console.log('Demo user ready:', email, '/ demo12345');
  await disconnectDB();
}
main().then(() => process.exit(0)).catch(e => { console.error(e); process.exit(1); });

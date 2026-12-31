import mongoose, { Schema, Model } from 'mongoose';

const settingsSchema = new Schema({
  currency: { type: String, default: 'INR' }, timezone: { type: String, default: 'Asia/Kolkata' },
  theme: { type: String, default: 'dark' }, privacyMode: { type: Boolean, default: false },
  allocation: { type: Schema.Types.Mixed, default: { needs: 50, wants: 30, savings: 20 } },
  quietHours: { type: Schema.Types.Mixed, default: { enabled: false, start: '22:00', end: '07:00' } },
  pushSubscriptions: { type: [Schema.Types.Mixed], default: [] },
  notificationPrefs: { type: Schema.Types.Mixed, default: { email: true, push: true, inApp: true } },
}, { _id: false });

export const User: Model<any> = mongoose.models.User || mongoose.model('User', new Schema({
  name: { type: String, required: true, trim: true },
  email: { type: String, required: true, unique: true, lowercase: true, trim: true, index: true },
  passwordHash: { type: String, required: true, select: false },
  emailVerified: { type: Boolean, default: false },
  verifyTokenHash: String, resetTokenHash: String, resetTokenExpires: Date,
  settings: { type: settingsSchema, default: () => ({}) },
  deletedAt: { type: Date, default: null },
}, { timestamps: true }));

export const Session: Model<any> = mongoose.models.Session || mongoose.model('Session', new Schema({
  userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  tokenHash: { type: String, required: true, unique: true, index: true },
  expiresAt: { type: Date, required: true, index: { expires: 0 } },
  userAgent: String,
}, { timestamps: true }));

export const AuditLog: Model<any> = mongoose.models.AuditLog || mongoose.model('AuditLog', new Schema({
  userId: { type: Schema.Types.ObjectId, index: true }, action: String, resource: String,
  resourceId: String, detail: Schema.Types.Mixed,
}, { timestamps: true }));

// Distinct collection per resource via a shared, permissive-but-indexed schema.
// Money fields are integer minor units; extra contract fields are preserved.
function resourceModel(name: string, collection: string): Model<any> {
  if (mongoose.models[name]) return mongoose.models[name];
  const s = new Schema({
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    profileId: String, status: { type: String, default: 'active', index: true },
    deletedAt: { type: Date, default: null, index: true },
    idempotencyKey: { type: String, index: true },
    title: String, name: String, amountMinor: { type: Number, default: 0 },
    date: Date, dueDate: Date, category: String, subcategory: String,
    accountId: String, toAccountId: String, contactId: String, personLoanId: String,
    type: String, paymentMethod: String, notes: String, tags: [String],
    merchant: String, itemName: String, quantity: Number, unitPriceMinor: Number,
    discountMinor: Number, taxMinor: Number, essential: Boolean, reimbursable: Boolean,
    recurring: Schema.Types.Mixed, metadata: { type: Schema.Types.Mixed, default: {} },
    // Explicit money/contract fields so direct assignment persists (integer paise)
    balanceMinor: Number, openingBalanceMinor: Number, outstandingMinor: Number, repaidMinor: Number,
    targetMinor: Number, currentMinor: Number, limitMinor: Number, investedMinor: Number,
    currentValueMinor: Number, principalMinor: Number, emiMinor: Number, grossMinor: Number,
    netMinor: Number, basicMinor: Number, hraMinor: Number, allowancesMinor: Number, bonusMinor: Number,
    deductionsMinor: Number, costMinor: Number, salePriceMinor: Number, expensesMinor: Number,
    profitMinor: Number, creditLimitMinor: Number, minimumDueMinor: Number, monthlyContributionMinor: Number,
    contactName: String, direction: String, employer: String, bankName: String, last4: String,
    color: String, icon: String, currency: String, archived: Boolean, interestRate: Number,
    interestMethod: String, purpose: String, priority: Schema.Types.Mixed, assetType: String,
    debtType: String, tenureMonths: Number, buyerName: String, sellerName: String, inventory: Schema.Types.Mixed,
    warrantyExpiry: Date, returnDeadline: Date, expectedDate: Date, receivedDate: Date,
    maturityDate: Date, purchaseDate: Date, targetDate: Date, nextRenewalDate: Date,
    time: String, recurrence: String, notifyMethods: [String], linkedType: String, linkedId: String,
    snoozedUntil: Date, lastSentAt: Date, lastDedupeKey: String, attempts: Number, lastError: String,
    goalId: String, debtId: String, investmentId: String, salaryId: String,
  }, { timestamps: true, strict: false, collection });
  s.index({ userId: 1, deletedAt: 1, date: -1 });
  s.index({ userId: 1, idempotencyKey: 1 }, { unique: true, partialFilterExpression: { idempotencyKey: { $type: 'string' } } });
  return mongoose.model(name, s);
}

export const RESOURCES: Record<string, Model<any>> = {
  'accounts': resourceModel('Account', 'accounts'),
  'categories': resourceModel('Category', 'categories'),
  'transactions': resourceModel('Transaction', 'transactions'),
  'contacts': resourceModel('Contact', 'contacts'),
  'person-loans': resourceModel('PersonLoan', 'person_loans'),
  'repayments': resourceModel('Repayment', 'repayments'),
  'budgets': resourceModel('Budget', 'budgets'),
  'goals': resourceModel('Goal', 'goals'),
  'investments': resourceModel('Investment', 'investments'),
  'debts': resourceModel('Debt', 'debts'),
  'bills': resourceModel('Bill', 'bills'),
  'subscriptions': resourceModel('Subscription', 'subscriptions'),
  'reminders': resourceModel('Reminder', 'reminders'),
  'purchases': resourceModel('Purchase', 'purchases'),
  'sales': resourceModel('Sale', 'sales'),
  'salaries': resourceModel('Salary', 'salaries'),
  'income-sources': resourceModel('IncomeSource', 'income_sources'),
  'wishlist': resourceModel('Wishlist', 'wishlist'),
  'groups': resourceModel('Group', 'groups'),
  'diary': resourceModel('Diary', 'diary'),
  'templates': resourceModel('Template', 'templates'),
  'notifications': resourceModel('Notification', 'notifications'),
};
// Extra collections named in the spec, available for jobs/attachments/ledger views.
export const LedgerEntry = resourceModel('LedgerEntry', 'ledger_entries');
export const NotificationJob = resourceModel('NotificationJob', 'notification_jobs');
export const Attachment = resourceModel('Attachment', 'attachments');
export const CreditCard = resourceModel('CreditCard', 'credit_cards');
export const Emi = resourceModel('Emi', 'emis');
export const Inventory = resourceModel('Inventory', 'inventory');
export const GoalContribution = resourceModel('GoalContribution', 'goal_contributions');
export const InvestmentTransaction = resourceModel('InvestmentTransaction', 'investment_transactions');
export const Profile = resourceModel('Profile', 'profiles');
export const UserSettings = resourceModel('UserSettings', 'user_settings');
export const SharedGroup = RESOURCES['groups'];

export const DEFAULT_CATEGORIES = [
  'Food', 'Groceries', 'Rent', 'Electricity', 'Water', 'Internet', 'Mobile recharge', 'Fuel',
  'Transportation', 'Shopping', 'Clothing', 'Electronics', 'Medical', 'Education', 'Entertainment',
  'Travel', 'Family', 'Pets', 'Insurance', 'EMI', 'Subscriptions', 'Personal care', 'Maintenance',
  'Donations', 'Business', 'Other',
].map((name, i) => ({
  name, title: name, type: 'expense', status: 'active',
  color: ['#10b981', '#22c55e', '#f97316', '#eab308', '#38bdf8', '#818cf8', '#f472b6', '#fb7185'][i % 8],
  icon: 'tag', isDefault: true,
}));
export async function seedCategories(userId: any) {
  const Category = RESOURCES['categories'];
  const count = await Category.countDocuments({ userId, deletedAt: null });
  if (!count) await Category.insertMany(DEFAULT_CATEGORIES.map(c => ({ ...c, userId })));
}
export const publicUser = (u: any) => ({
  id: String(u._id), name: u.name, email: u.email, emailVerified: Boolean(u.emailVerified),
  settings: u.settings?.toObject ? u.settings.toObject() : (u.settings || {}),
});

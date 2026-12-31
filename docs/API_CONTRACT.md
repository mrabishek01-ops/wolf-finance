# Wolf Finance API contract

Base: `/api`. Auth is an HTTP-only cookie. Money is integer minor units (paise) in `amountMinor`, `balanceMinor`, `openingBalanceMinor`, `targetMinor`, `currentMinor`, `outstandingMinor`, `limitMinor`, `priceMinor`, `valueMinor`. Dates are ISO strings. All user-owned records include `_id`, `userId`, `createdAt`, `updatedAt`, optional `deletedAt`, `status`.

## Auth
- POST `/auth/register` `{name,email,password}` -> `{user}`
- POST `/auth/login` `{email,password}` -> `{user}`
- POST `/auth/logout` -> `{ok:true}`
- GET `/auth/me` -> `{user}` or 401
- POST `/auth/forgot-password` `{email}` -> `{ok:true,message,devResetToken?}` (dev token only outside production when email unconfigured)
- POST `/auth/reset-password` `{token,password}` -> `{ok:true}`
- POST `/auth/logout-all` -> `{ok:true}`
- DELETE `/auth/account` `{password}` -> `{ok:true}`

User: `{id,name,email,settings:{currency,timezone,theme,privacyMode,allocation:{needs,wants,savings},quietHours}}`
- GET `/settings`, PUT `/settings` `{settings}`

## Generic resources
Resources: `accounts,categories,transactions,contacts,person-loans,repayments,budgets,goals,investments,debts,bills,subscriptions,reminders,purchases,sales,salaries,income-sources,wishlist,groups,diary,templates,notifications`
- GET `/resources/:resource?search=&status=&from=&to=&limit=` -> `{items:[...]}`
- POST `/resources/:resource` body fields + optional `idempotencyKey` -> `{item}`
- GET `/resources/:resource/:id` -> `{item}`
- PUT `/resources/:resource/:id` -> `{item}`
- DELETE `/resources/:resource/:id` -> `{ok:true}` (soft delete; transaction delete reconciles balances)
- POST `/resources/:resource/:id/restore` -> `{item}`

Common fields: `title,name,amountMinor,date,dueDate,category,subcategory,accountId,toAccountId,contactId,personLoanId,type,paymentMethod,notes,tags,status,merchant,itemName,quantity,unitPriceMinor,discountMinor,taxMinor,essential,reimbursable,recurring,metadata`.
Accounts: `name,bankName,type,openingBalanceMinor,balanceMinor,last4,color,icon,currency,archived,creditLimitMinor,statementDate,dueDate`.
Transactions types: `income,expense,transfer,lending,borrowing,repayment_received,repayment_paid,investment_buy,investment_sell,credit_card_purchase,credit_card_payment,refund,opening,goal_contribution,goal_withdrawal,interest_income,interest_expense,fee`.
Confirmed transactions update account balances; pending do not. Transfer: accountId -> toAccountId. Lending/borrowing/repayments link to person-loans and update outstanding.
Person loans: `contactId,contactName,direction:'lent'|'borrowed',amountMinor,outstandingMinor,interestRate,interestMethod,date,dueDate,purpose,accountId,status`.
Goals: `name,targetMinor,currentMinor,targetDate,priority,monthlyContributionMinor,accountId`.
Investments: `name,assetType,quantity,investedMinor,currentValueMinor,purchaseDate,maturityDate`.
Debts: `name,debtType,principalMinor,outstandingMinor,interestRate,emiMinor,tenureMonths,dueDate,creditLimitMinor,minimumDueMinor`.
Purchases/sales: `name,amountMinor,costMinor,salePriceMinor,expensesMinor,quantity,date,warrantyExpiry,returnDeadline,buyerName,sellerName,status,inventory`.
Reminders: `title,amountMinor,date,time,category,priority,recurrence,notifyMethods,linkedType,linkedId,contactName,status,snoozedUntil`.
Salaries: `employer,grossMinor,netMinor,basicMinor,hraMinor,allowancesMinor,bonusMinor,deductionsMinor,expectedDate,receivedDate,accountId,status`.

## Dashboard / analytics / assistant
- GET `/dashboard?from=&to=` -> `{summary:{liquidBalanceMinor,monthlyIncomeMinor,monthlyExpenseMinor,monthlySavingsMinor,savingsRate,investmentsMinor,assetsMinor,liabilitiesMinor,netWorthMinor,receivablesMinor,payablesMinor,upcomingPaymentsMinor,creditCardOutstandingMinor,remainingBudgetMinor,safeToSpendTodayMinor,expectedMonthEndMinor,healthScore,healthBreakdown},charts:{incomeExpense:[],dailyExpenses:[],categorySpending:[],savingsTrend:[],netWorthTrend:[],budgetVsActual:[],lendingBorrowing:[],cashFlowForecast:[],heatmap:[]},recentTransactions:[],upcomingBills:[],pendingRepayments:[],overdue:[],goals:[],topCategories:[],insights:[]}`
- POST `/assistant/ask` `{question}` -> `{answer,calculation}`
- POST `/quick-entry/parse` `{text}` -> `{draft:{type,amountMinor,title,category,date,paymentMethod,contactName,notes},confidence}`
- GET `/reports/:type?from=&to=&format=json|csv` types: transactions,income,expenses,cashflow,lending,borrowing,networth,category,merchant,account
- POST `/import/transactions` `{csv}` -> `{imported,errors}`
- GET `/export/backup` -> JSON backup; POST `/import/backup` `{backup}` -> `{ok,counts}`
- POST `/reminders/process` header `x-cron-secret` -> `{processed,sent,failed}`
- GET `/health` -> `{ok:true,...}` (also root `/health`)

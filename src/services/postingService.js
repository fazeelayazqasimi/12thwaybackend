const { Account } = require('../models');
const ApiError = require('../utils/ApiError');
const {
  Decimal,
  toDecimal,
  toDecimal128,
  round2,
  sumDecimals,
} = require('../utils/money');
const accounting = require('./accountingService');

function computeLineAmount(quantity, rate, taxRate = 0) {
  const qty = toDecimal(quantity || 0);
  const r = toDecimal(rate || 0);
  const gross = qty.times(r);
  const tax = gross.times(toDecimal(taxRate || 0)).dividedBy(100);
  return { gross: round2(gross), tax: round2(tax), amount: round2(gross.plus(tax)) };
}

function computeDocumentTotals(items = [], discount = 0) {
  let subtotal = new Decimal(0);
  let taxTotal = new Decimal(0);
  const lines = items.map((item) => {
    const qty = toDecimal(item.quantity || 0);
    const rate = toDecimal(item.rate || 0);
    const gross = round2(qty.times(rate));
    const tax = round2(gross.times(toDecimal(item.taxRate || 0)).dividedBy(100));
    subtotal = subtotal.plus(gross);
    taxTotal = taxTotal.plus(tax);
    return {
      description: item.description,
      headId: item.headId || undefined,
      subHeadId: item.subHeadId || undefined,
      quantity: Number(item.quantity || 0),
      rate: toDecimal128(rate),
      taxRate: Number(item.taxRate || 0),
      amount: toDecimal128(gross.plus(tax)),
    };
  });
  const disc = toDecimal(discount || 0);
  const total = round2(subtotal.plus(taxTotal).minus(disc));
  return {
    lines,
    subtotal: round2(subtotal),
    taxTotal: round2(taxTotal),
    discount: round2(disc),
    total,
  };
}

async function resolveCashAccount(companyId, method = 'cash', accountId) {
  if (accountId) {
    const account = await Account.findOne({ _id: accountId, companyId });
    if (account && account.chartOfAccountId) return account.chartOfAccountId;
  }
  const code = method === 'cash' ? '1000' : '1010';
  const coa = await accounting.getDefaultAccount(companyId, code);
  return coa._id;
}

async function postInvoice(invoice, userId) {
  if (invoice.journalEntryId) return invoice;
  const total = toDecimal(invoice.total);
  if (total.lte(0)) throw ApiError.badRequest('Invoice total must be greater than zero');

  const revenue = await accounting.getDefaultAccount(invoice.companyId, '4100');
  const ar = await accounting.getDefaultAccount(invoice.companyId, '1100');
  const taxPayable = await accounting.getDefaultAccount(invoice.companyId, '2100');

  const netRevenue = toDecimal(invoice.subtotal).minus(toDecimal(invoice.discount));
  const tax = toDecimal(invoice.taxTotal);

  const lines = [
    { accountId: ar._id, description: `Invoice ${invoice.invoiceNumber}`, debit: total, credit: 0 },
  ];
  if (netRevenue.gt(0)) {
    lines.push({ accountId: revenue._id, description: invoice.invoiceNumber, debit: 0, credit: netRevenue });
  }
  if (tax.gt(0)) {
    lines.push({ accountId: taxPayable._id, description: 'Sales tax', debit: 0, credit: tax });
  }

  const entry = await accounting.createJournalEntry({
    companyId: invoice.companyId,
    date: invoice.issueDate,
    description: `Invoice ${invoice.invoiceNumber}`,
    reference: invoice.invoiceNumber,
    source: 'invoice',
    sourceId: invoice._id,
    lines,
    status: 'posted',
    createdBy: userId,
    postedBy: userId,
  });

  invoice.journalEntryId = entry._id;
  invoice.balance = toDecimal128(total.minus(toDecimal(invoice.amountPaid)));
  invoice.status = 'sent';
  await invoice.save();
  return invoice;
}

async function postExpense(expense, userId, { payNow = false } = {}) {
  if (expense.journalEntryId) return expense;
  const total = toDecimal(expense.total || expense.amount);
  if (total.lte(0)) throw ApiError.badRequest('Expense total must be greater than zero');

  const expenseAccount = expense.expenseAccountId
    ? await accounting.getDefaultAccount(expense.companyId, '5900')
    : await accounting.getDefaultAccount(expense.companyId, '5900');
  const debitAccountId = expense.expenseAccountId || expenseAccount._id;

  const payable = expense.isPayable && !payNow;
  const creditAccount = payable
    ? (await accounting.getDefaultAccount(expense.companyId, '2000'))._id
    : await resolveCashAccount(expense.companyId, expense.paymentMethod);

  const entry = await accounting.createJournalEntry({
    companyId: expense.companyId,
    date: expense.date,
    description: `Expense ${expense.expenseNumber} - ${expense.description}`,
    reference: expense.expenseNumber,
    source: 'expense',
    sourceId: expense._id,
    lines: [
      { accountId: debitAccountId, description: expense.description, debit: total, credit: 0 },
      { accountId: creditAccount, description: expense.description, debit: 0, credit: total },
    ],
    status: 'posted',
    createdBy: userId,
    postedBy: userId,
  });

  expense.journalEntryId = entry._id;
  expense.status = payable ? 'approved' : 'paid';
  if (!payable) expense.paidAt = new Date();
  await expense.save();
  return expense;
}

async function postPayment(payment, userId) {
  if (payment.journalEntryId) return payment;
  const amount = toDecimal(payment.amount);
  if (amount.lte(0)) throw ApiError.badRequest('Payment amount must be greater than zero');

  const cashAccount = await resolveCashAccount(payment.companyId, payment.method, payment.accountId);
  let lines;

  if (payment.direction === 'incoming') {
    const ar = await accounting.getDefaultAccount(payment.companyId, '1100');
    lines = [
      { accountId: cashAccount, description: payment.paymentNumber, debit: amount, credit: 0 },
      { accountId: ar._id, description: 'Invoice payment', debit: 0, credit: amount },
    ];
  } else {
    const ap = await accounting.getDefaultAccount(payment.companyId, '2000');
    lines = [
      { accountId: ap._id, description: 'Payment to vendor', debit: amount, credit: 0 },
      { accountId: cashAccount, description: payment.paymentNumber, debit: 0, credit: amount },
    ];
  }

  const entry = await accounting.createJournalEntry({
    companyId: payment.companyId,
    date: payment.date,
    description: `Payment ${payment.paymentNumber} (${payment.direction})`,
    reference: payment.paymentNumber,
    source: 'payment',
    sourceId: payment._id,
    lines,
    status: 'posted',
    createdBy: userId,
    postedBy: userId,
  });

  payment.journalEntryId = entry._id;
  await payment.save();
  return payment;
}

async function postPayroll(payroll, userId) {
  if (payroll.journalEntryId) return payroll;
  const gross = toDecimal(payroll.totalGross);
  if (gross.lte(0)) throw ApiError.badRequest('Payroll total must be greater than zero');

  const salaries = await accounting.getDefaultAccount(payroll.companyId, '5100');
  const accrued = await accounting.getDefaultAccount(payroll.companyId, '2200');
  const tax = await accounting.getDefaultAccount(payroll.companyId, '2100');

  const net = toDecimal(payroll.totalNet);
  const deductions = toDecimal(payroll.totalDeductions);

  const lines = [
    { accountId: salaries._id, description: `Payroll ${payroll.month}/${payroll.year}`, debit: gross, credit: 0 },
    { accountId: accrued._id, description: 'Net payable', debit: 0, credit: net },
  ];
  if (deductions.gt(0)) {
    lines.push({ accountId: tax._id, description: 'Tax and deductions', debit: 0, credit: deductions });
  }

  const entry = await accounting.createJournalEntry({
    companyId: payroll.companyId,
    date: payroll.periodEnd || new Date(),
    description: `Payroll ${payroll.month}/${payroll.year}`,
    reference: payroll.payrollNumber,
    source: 'payroll',
    sourceId: payroll._id,
    lines,
    status: 'posted',
    createdBy: userId,
    postedBy: userId,
  });

  payroll.journalEntryId = entry._id;
  payroll.status = 'approved';
  await payroll.save();
  return payroll;
}

async function payPayroll(payroll, userId) {
  const net = toDecimal(payroll.totalNet);
  const accrued = await accounting.getDefaultAccount(payroll.companyId, '2200');
  const cash = await resolveCashAccount(payroll.companyId, 'bank');

  const entry = await accounting.createJournalEntry({
    companyId: payroll.companyId,
    date: new Date(),
    description: `Payroll disbursement ${payroll.month}/${payroll.year}`,
    reference: payroll.payrollNumber,
    source: 'payroll',
    sourceId: payroll._id,
    lines: [
      { accountId: accrued._id, description: 'Accrued payroll cleared', debit: net, credit: 0 },
      { accountId: cash, description: 'Payroll disbursement', debit: 0, credit: net },
    ],
    status: 'posted',
    createdBy: userId,
    postedBy: userId,
  });

  payroll.status = 'paid';
  payroll.paidAt = new Date();
  await payroll.save();
  return { payroll, entry };
}

async function postCapitalContribution(contribution, userId) {
  const amount = toDecimal(contribution.amount);
  if (amount.lte(0)) throw ApiError.badRequest('Contribution amount must be greater than zero');

  const cash = await resolveCashAccount(contribution.companyId, contribution.method);
  const capital = await accounting.getDefaultAccount(contribution.companyId, '3100');

  const entry = await accounting.createJournalEntry({
    companyId: contribution.companyId,
    date: contribution.date,
    description: 'Partner capital contribution',
    reference: contribution.reference,
    source: 'capital',
    sourceId: contribution._id,
    lines: [
      { accountId: cash, description: 'Capital received', debit: amount, credit: 0 },
      { accountId: capital._id, description: 'Partner capital', debit: 0, credit: amount },
    ],
    status: 'posted',
    createdBy: userId,
    postedBy: userId,
  });

  contribution.journalEntryId = entry._id;
  await contribution.save();
  return contribution;
}

async function postInvestment(investment, userId) {
  const amount = toDecimal(investment.amount);
  if (amount.lte(0)) throw ApiError.badRequest('Investment amount must be greater than zero');

  const cash = await resolveCashAccount(investment.companyId, 'bank');
  const capital = await accounting.getDefaultAccount(investment.companyId, '3100');

  const entry = await accounting.createJournalEntry({
    companyId: investment.companyId,
    date: investment.date,
    description: 'Investor capital injection',
    reference: investment.description,
    source: 'investment',
    sourceId: investment._id,
    lines: [
      { accountId: cash, description: 'Investment received', debit: amount, credit: 0 },
      { accountId: capital._id, description: 'Investor equity', debit: 0, credit: amount },
    ],
    status: 'posted',
    createdBy: userId,
    postedBy: userId,
  });

  investment.journalEntryId = entry._id;
  await investment.save();
  return investment;
}

async function postDistribution(distribution, userId) {
  const netProfit = toDecimal(distribution.totalNetProfit);
  if (netProfit.lte(0)) throw ApiError.badRequest('Net profit must be greater than zero to distribute');

  const retained = await accounting.getDefaultAccount(distribution.companyId, '3200');
  const reserve = await accounting.getDefaultAccount(distribution.companyId, '3300');
  const partnersCapital = await accounting.getDefaultAccount(distribution.companyId, '3100');

  const reserveAmount = toDecimal(distribution.reserveAmount);
  const distributable = toDecimal(distribution.distributableAmount);

  const lines = [
    { accountId: retained._id, description: 'Appropriation of net profit', debit: netProfit, credit: 0 },
  ];
  if (reserveAmount.gt(0)) {
    lines.push({ accountId: reserve._id, description: 'Transfer to company reserve', debit: 0, credit: reserveAmount });
  }
  if (distributable.gt(0)) {
    lines.push({ accountId: partnersCapital._id, description: 'Partner profit distribution', debit: 0, credit: distributable });
  }

  const entry = await accounting.createJournalEntry({
    companyId: distribution.companyId,
    date: new Date(),
    description: `Profit distribution ${distribution.distributionNumber}`,
    reference: distribution.distributionNumber,
    source: 'distribution',
    sourceId: distribution._id,
    lines,
    status: 'posted',
    createdBy: userId,
    postedBy: userId,
  });

  distribution.journalEntryId = entry._id;
  distribution.status = 'approved';
  distribution.approvedBy = userId;
  distribution.approvedAt = new Date();
  distribution.distributions.forEach((d) => {
    if (d.status === 'draft') d.status = 'approved';
  });
  await distribution.save();
  return distribution;
}

async function postPurchaseOrder(purchaseOrder, userId) {
  if (purchaseOrder.journalEntryId) return purchaseOrder;
  const total = toDecimal(purchaseOrder.total);
  if (total.lte(0)) throw ApiError.badRequest('Purchase order total must be greater than zero');

  const inventory = await accounting.getDefaultAccount(purchaseOrder.companyId, '1200');
  const payable = await accounting.getDefaultAccount(purchaseOrder.companyId, '2000');
  const taxPayable = await accounting.getDefaultAccount(purchaseOrder.companyId, '2100');

  const net = toDecimal(purchaseOrder.subtotal).minus(toDecimal(purchaseOrder.discount));
  const tax = toDecimal(purchaseOrder.taxTotal);

  const lines = [];
  if (net.gt(0)) {
    lines.push({ accountId: inventory._id, description: `Purchase ${purchaseOrder.purchaseNumber}`, debit: net, credit: 0 });
  }
  if (tax.gt(0)) {
    lines.push({ accountId: taxPayable._id, description: 'Input tax', debit: tax, credit: 0 });
  }
  lines.push({ accountId: payable._id, description: `Payable ${purchaseOrder.purchaseNumber}`, debit: 0, credit: total });

  const entry = await accounting.createJournalEntry({
    companyId: purchaseOrder.companyId,
    date: purchaseOrder.receivedDate || purchaseOrder.orderDate,
    description: `Purchase order ${purchaseOrder.purchaseNumber}`,
    reference: purchaseOrder.purchaseNumber,
    source: 'purchase',
    sourceId: purchaseOrder._id,
    lines,
    status: 'posted',
    createdBy: userId,
    postedBy: userId,
  });

  purchaseOrder.journalEntryId = entry._id;
  purchaseOrder.status = 'received';
  if (!purchaseOrder.receivedDate) purchaseOrder.receivedDate = new Date();
  await purchaseOrder.save();
  return purchaseOrder;
}

module.exports = {
  computeLineAmount,
  computeDocumentTotals,
  resolveCashAccount,
  postInvoice,
  postPurchaseOrder,
  postExpense,
  postPayment,
  postPayroll,
  payPayroll,
  postCapitalContribution,
  postInvestment,
  postDistribution,
  sumDecimals,
};

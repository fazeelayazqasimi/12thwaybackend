const { JournalEntry, AccountHead } = require('../models');
const defaultHeads = require('../config/accountHeads');
const ApiError = require('../utils/ApiError');
const {
  Decimal,
  toDecimal,
  toDecimal128,
  fromDecimal128,
  sumDecimals,
  round2,
  equals,
} = require('../utils/money');
const { nextNumber } = require('./sequenceService');

const CASH_KEYS = ['cash', 'bank'];

const CODE_TO_KEY = {
  1000: 'cash',
  1010: 'bank',
  1100: 'accountsReceivable',
  1200: 'inventory',
  1500: 'fixedAssets',
  1510: 'accumulatedDepreciation',
  2000: 'accountsPayable',
  2100: 'taxPayable',
  2200: 'accruedPayroll',
  3000: 'ownersCapital',
  3100: 'capital',
  3200: 'retainedEarnings',
  3300: 'companyReserve',
  3400: 'partnerDistributions',
  4000: 'salesRevenue',
  4100: 'serviceRevenue',
  4900: 'otherIncome',
  5000: 'cogs',
  5100: 'salaries',
  5200: 'rent',
  5300: 'utilities',
  5400: 'marketing',
  5500: 'officeSupplies',
  5600: 'depreciation',
  5700: 'professionalFees',
  5800: 'bankCharges',
  5900: 'generalExpense',
};

function nameKey(name) {
  return String(name || '').trim().toLowerCase();
}

function rootNumber(code) {
  const parsed = parseInt(String(code || '').split('.')[0], 10);
  return Number.isFinite(parsed) ? parsed : 0;
}

/**
 * Makes sure every company has the system account heads required for
 * double-entry posting. Existing heads with the same name are adopted instead
 * of duplicated. Safe to run on every boot.
 */
async function ensureSystemHeads(companyId, session = null) {
  if (!companyId) throw ApiError.badRequest('companyId is required');

  const query = AccountHead.find({ companyId });
  if (session) query.session(session);
  const existing = await query;

  const byKey = new Map();
  const byName = new Map();
  let maxRoot = 0;
  for (const head of existing) {
    if (head.systemKey) byKey.set(head.systemKey, head);
    const key = nameKey(head.name);
    if (!byName.has(key)) byName.set(key, head);
    if (!head.parentId) maxRoot = Math.max(maxRoot, rootNumber(head.code));
  }

  for (const def of defaultHeads) {
    let head = byKey.get(def.systemKey);
    if (!head) {
      const candidate = byName.get(nameKey(def.name));
      if (candidate && !candidate.systemKey) head = candidate;
    }

    if (head) {
      head.name = head.name || def.name;
      head.type = def.type;
      head.subtype = def.subtype;
      head.normalBalance = def.normalBalance;
      head.isSystem = true;
      head.systemKey = def.systemKey;
      if (!head.code) {
        maxRoot += 1;
        head.code = String(maxRoot);
      }
      await head.save(session ? { session } : {});
      byKey.set(def.systemKey, head);
      byName.set(nameKey(head.name), head);
    } else {
      maxRoot += 1;
      const created = new AccountHead({
        companyId,
        name: def.name,
        code: String(maxRoot),
        type: def.type,
        subtype: def.subtype,
        normalBalance: def.normalBalance,
        isSystem: true,
        systemKey: def.systemKey,
        isActive: true,
      });
      await created.save(session ? { session } : {});
      byKey.set(def.systemKey, created);
      byName.set(nameKey(created.name), created);
    }
  }

  const resultQuery = AccountHead.find({ companyId });
  if (session) resultQuery.session(session);
  return resultQuery;
}

async function getSystemHead(companyId, key, session = null) {
  const find = async () => {
    const q = AccountHead.findOne({ companyId, systemKey: key });
    if (session) q.session(session);
    return q;
  };

  let head = await find();
  if (!head) {
    await ensureSystemHeads(companyId, session);
    head = await find();
  }
  if (!head) throw ApiError.badRequest(`Required account head (${key}) is missing`);
  return head;
}

async function getAccountsMap(companyId) {
  const heads = await AccountHead.find({ companyId }).lean();
  const map = new Map();
  for (const head of heads) map.set(head._id.toString(), head);
  return map;
}

/**
 * Backwards-compatible resolver for old chart-of-account codes.
 * Prefer `getSystemHead` in new code.
 */
async function getDefaultAccount(companyId, code, session = null) {
  const key = CODE_TO_KEY[String(code)] || (defaultHeads.some((h) => h.systemKey === code) ? code : null);
  if (!key) throw ApiError.badRequest(`Unknown account code (${code})`);
  return getSystemHead(companyId, key, session);
}

const ensureSystemAccounts = ensureSystemHeads;

function normalizeLines(lines) {
  if (!Array.isArray(lines) || lines.length < 2) {
    throw ApiError.badRequest('At least two journal lines are required');
  }
  return lines.map((line) => {
    const debit = toDecimal(line.debit || 0);
    const credit = toDecimal(line.credit || 0);
    if (debit.isNegative() || credit.isNegative()) {
      throw ApiError.badRequest('Debit and credit values cannot be negative');
    }
    if (!debit.isZero() && !credit.isZero()) {
      throw ApiError.badRequest('A line cannot have both a debit and a credit value');
    }
    if (debit.isZero() && credit.isZero()) {
      throw ApiError.badRequest('Each line must have a debit or credit value');
    }
    if (!line.accountId) throw ApiError.badRequest('Each line requires an accountId');
    return {
      accountId: line.accountId,
      description: line.description || '',
      debit,
      credit,
    };
  });
}

/**
 * Creates and optionally posts a balanced double-entry journal entry.
 * Journal lines reference AccountHead records directly.
 */
async function createJournalEntry(
  {
    companyId,
    date = new Date(),
    description,
    reference,
    source = 'manual',
    sourceId,
    lines,
    status = 'posted',
    createdBy,
    postedBy,
    notes,
    entryNumber,
    reversalOf,
  },
  session = null
) {
  if (!companyId) throw ApiError.badRequest('companyId is required');
  if (!description) throw ApiError.badRequest('Journal description is required');

  const normalized = normalizeLines(lines);
  const totalDebit = sumDecimals(normalized.map((l) => l.debit));
  const totalCredit = sumDecimals(normalized.map((l) => l.credit));

  if (!totalDebit.equals(totalCredit)) {
    throw ApiError.badRequest(
      `Journal entry is not balanced. Debit ${totalDebit.toFixed(2)} vs Credit ${totalCredit.toFixed(2)}`
    );
  }
  if (totalDebit.isZero()) {
    throw ApiError.badRequest('Journal entry total cannot be zero');
  }

  const finalNumber = entryNumber || (await nextNumber(companyId, 'journal', 'JE', session));

  const doc = new JournalEntry({
    companyId,
    entryNumber: finalNumber,
    date,
    description,
    reference,
    source,
    sourceId,
    status,
    lines: normalized.map((l) => ({
      accountId: l.accountId,
      description: l.description,
      debit: toDecimal128(l.debit),
      credit: toDecimal128(l.credit),
    })),
    totalDebit: toDecimal128(totalDebit),
    totalCredit: toDecimal128(totalCredit),
    createdBy,
    postedBy: status === 'posted' ? postedBy || createdBy : undefined,
    postedAt: status === 'posted' ? new Date() : undefined,
    reversalOf,
    notes,
  });

  await doc.save(session ? { session } : {});
  return doc;
}

async function postJournalEntry(entryId, companyId, userId, session = null) {
  const entry = await JournalEntry.findOne({ _id: entryId, companyId }).session(session);
  if (!entry) throw ApiError.notFound('Journal entry not found');
  if (entry.status === 'posted') return entry;
  if (entry.status === 'void') throw ApiError.badRequest('Cannot post a voided entry');
  entry.status = 'posted';
  entry.postedBy = userId;
  entry.postedAt = new Date();
  await entry.save(session ? { session } : {});
  return entry;
}

async function voidJournalEntry(entryId, companyId, userId, session = null) {
  const entry = await JournalEntry.findOne({ _id: entryId, companyId }).session(session);
  if (!entry) throw ApiError.notFound('Journal entry not found');
  if (entry.status === 'void') return entry;

  const lines = entry.lines.map((l) => ({
    accountId: l.accountId,
    description: `Reversal of ${entry.entryNumber}`,
    debit: fromDecimal128(l.credit),
    credit: fromDecimal128(l.debit),
  }));

  const reversal = await createJournalEntry(
    {
      companyId,
      description: `Reversal of ${entry.entryNumber}`,
      reference: entry.entryNumber,
      source: entry.source,
      sourceId: entry.sourceId,
      lines,
      status: 'posted',
      createdBy: userId,
      postedBy: userId,
      reversalOf: entry._id,
    },
    session
  );

  entry.status = 'void';
  entry.voidedBy = userId;
  entry.voidedAt = new Date();
  await entry.save(session ? { session } : {});
  return { entry, reversal };
}

async function loadPostedLines(companyId, { startDate, endDate, asOf } = {}) {
  const match = { companyId, status: 'posted' };
  if (startDate || endDate || asOf) {
    match.date = {};
    if (startDate) match.date.$gte = new Date(startDate);
    if (endDate) match.date.$lte = new Date(endDate);
    if (asOf) match.date.$lte = new Date(asOf);
  }
  const entries = await JournalEntry.find(match).lean();
  const rows = [];
  for (const entry of entries) {
    for (const line of entry.lines) {
      if (!line.accountId) continue;
      rows.push({
        entryId: entry._id,
        entryNumber: entry.entryNumber,
        date: entry.date,
        source: entry.source,
        description: entry.description,
        accountId: line.accountId.toString(),
        debit: toDecimal(fromDecimal128(line.debit)),
        credit: toDecimal(fromDecimal128(line.credit)),
      });
    }
  }
  return { entries, rows };
}

function emptyBucket() {
  return { debit: new Decimal(0), credit: new Decimal(0) };
}

async function getAccountBalances(companyId, options = {}) {
  const accounts = await getAccountsMap(companyId);
  const { rows } = await loadPostedLines(companyId, options);
  const buckets = new Map();

  for (const row of rows) {
    if (!buckets.has(row.accountId)) buckets.set(row.accountId, emptyBucket());
    const b = buckets.get(row.accountId);
    b.debit = b.debit.plus(row.debit);
    b.credit = b.credit.plus(row.credit);
  }

  const result = [];
  for (const [accountId, account] of accounts.entries()) {
    const b = buckets.get(accountId) || emptyBucket();
    const net = account.type === 'asset' || account.type === 'expense'
      ? b.debit.minus(b.credit)
      : b.credit.minus(b.debit);
    result.push({
      accountId,
      code: account.code,
      name: account.name,
      type: account.type,
      subtype: account.subtype,
      normalBalance: account.normalBalance,
      debit: round2(b.debit),
      credit: round2(b.credit),
      balance: round2(net),
    });
  }
  return result;
}

async function getTrialBalance(companyId, { startDate, endDate } = {}) {
  const balances = await getAccountBalances(companyId, { startDate, endDate });
  let totalDebit = new Decimal(0);
  let totalCredit = new Decimal(0);

  const rows = balances.map((acc) => {
    const raw = acc.debit.minus(acc.credit);
    const debit = raw.isPositive() ? raw : new Decimal(0);
    const credit = raw.isNegative() ? raw.abs() : new Decimal(0);
    totalDebit = totalDebit.plus(debit);
    totalCredit = totalCredit.plus(credit);
    return {
      accountId: acc.accountId,
      code: acc.code,
      name: acc.name,
      type: acc.type,
      debit,
      credit,
    };
  });

  return {
    rows,
    totalDebit: round2(totalDebit),
    totalCredit: round2(totalCredit),
    balanced: equals(totalDebit, totalCredit),
  };
}

async function getGeneralLedger(companyId, accountId, { startDate, endDate } = {}) {
  const account = await AccountHead.findOne({ _id: accountId, companyId });
  if (!account) throw ApiError.notFound('Account head not found');

  let openingQuery = { companyId, status: 'posted', 'lines.accountId': account._id };
  if (startDate) openingQuery.date = { $lt: new Date(startDate) };
  const openingEntries = await JournalEntry.find(openingQuery).lean();

  let opening = new Decimal(0);
  for (const entry of openingEntries) {
    for (const line of entry.lines) {
      if (!line.accountId || line.accountId.toString() !== account._id.toString()) continue;
      const debit = toDecimal(fromDecimal128(line.debit));
      const credit = toDecimal(fromDecimal128(line.credit));
      opening = account.type === 'asset' || account.type === 'expense'
        ? opening.plus(debit.minus(credit))
        : opening.plus(credit.minus(debit));
    }
  }

  const query = { companyId, status: 'posted', 'lines.accountId': account._id };
  if (startDate || endDate) {
    query.date = {};
    if (startDate) query.date.$gte = new Date(startDate);
    if (endDate) query.date.$lte = new Date(endDate);
  }
  const entries = await JournalEntry.find(query).sort({ date: 1, createdAt: 1 }).lean();

  let running = opening;
  const rows = [];
  for (const entry of entries) {
    for (const line of entry.lines) {
      if (!line.accountId || line.accountId.toString() !== account._id.toString()) continue;
      const debit = toDecimal(fromDecimal128(line.debit));
      const credit = toDecimal(fromDecimal128(line.credit));
      running = account.type === 'asset' || account.type === 'expense'
        ? running.plus(debit.minus(credit))
        : running.plus(credit.minus(debit));
      rows.push({
        date: entry.date,
        entryNumber: entry.entryNumber,
        description: line.description || entry.description,
        reference: entry.reference,
        debit: round2(debit),
        credit: round2(credit),
        balance: round2(running),
      });
    }
  }

  return {
    account: {
      _id: account._id,
      code: account.code,
      name: account.name,
      type: account.type,
      normalBalance: account.normalBalance,
    },
    openingBalance: round2(opening),
    rows,
    closingBalance: round2(running),
  };
}

async function getProfitAndLoss(companyId, { startDate, endDate } = {}) {
  const balances = await getAccountBalances(companyId, { startDate, endDate });
  const revenue = balances.filter((b) => b.type === 'revenue');
  const expenses = balances.filter((b) => b.type === 'expense');

  const totalRevenue = sumDecimals(revenue.map((r) => r.balance));
  const totalExpenses = sumDecimals(expenses.map((e) => e.balance));
  const netProfit = totalRevenue.minus(totalExpenses);

  return {
    period: { startDate: startDate || null, endDate: endDate || null },
    revenue: revenue.map((r) => ({ code: r.code, name: r.name, amount: r.balance })),
    expenses: expenses.map((e) => ({ code: e.code, name: e.name, amount: e.balance })),
    totalRevenue: round2(totalRevenue),
    totalExpenses: round2(totalExpenses),
    netProfit: round2(netProfit),
    grossMargin: totalRevenue.isZero()
      ? new Decimal(0)
      : round2(netProfit.dividedBy(totalRevenue).times(100)),
  };
}

async function getBalanceSheet(companyId, { asOf } = {}) {
  const balances = await getAccountBalances(companyId, { asOf });
  const assets = balances.filter((b) => b.type === 'asset' && !b.balance.isZero());
  const liabilities = balances.filter((b) => b.type === 'liability' && !b.balance.isZero());
  const equityAccounts = balances.filter((b) => b.type === 'equity' && !b.balance.isZero());
  const revenue = balances.filter((b) => b.type === 'revenue');
  const expenses = balances.filter((b) => b.type === 'expense');

  const totalAssets = sumDecimals(assets.map((a) => a.balance));
  const totalLiabilities = sumDecimals(liabilities.map((l) => l.balance));
  const totalEquityAccounts = sumDecimals(equityAccounts.map((e) => e.balance));
  const totalRevenue = sumDecimals(revenue.map((r) => r.balance));
  const totalExpenses = sumDecimals(expenses.map((e) => e.balance));
  const netIncome = totalRevenue.minus(totalExpenses);
  const totalEquity = totalEquityAccounts.plus(netIncome);

  return {
    asOf: asOf || new Date(),
    assets: assets.map((a) => ({ code: a.code, name: a.name, amount: a.balance })),
    liabilities: liabilities.map((l) => ({ code: l.code, name: l.name, amount: l.balance })),
    equity: [
      ...equityAccounts.map((e) => ({ code: e.code, name: e.name, amount: e.balance })),
      { code: '3999', name: 'Current Period Earnings', amount: round2(netIncome) },
    ],
    totalAssets: round2(totalAssets),
    totalLiabilities: round2(totalLiabilities),
    totalEquity: round2(totalEquity),
    netIncome: round2(netIncome),
    balanced: equals(totalAssets, totalLiabilities.plus(totalEquity)),
  };
}

async function getCashFlow(companyId, { startDate, endDate } = {}) {
  const accounts = await getAccountsMap(companyId);
  const cashAccountIds = new Set(
    [...accounts.values()]
      .filter((a) => CASH_KEYS.includes(a.systemKey))
      .map((a) => a._id.toString())
  );

  const all = await JournalEntry.find({ companyId, status: 'posted' }).lean();
  const start = startDate ? new Date(startDate) : null;
  const end = endDate ? new Date(endDate) : null;

  let opening = new Decimal(0);
  const sections = {
    operating: new Decimal(0),
    investing: new Decimal(0),
    financing: new Decimal(0),
    other: new Decimal(0),
  };

  const classify = (source) => {
    if (['asset', 'inventory'].includes(source)) return 'investing';
    if (['investment', 'capital', 'distribution', 'reserve'].includes(source)) return 'financing';
    if (['invoice', 'payment', 'expense', 'payroll', 'manual', 'opening', 'quotation', 'purchase'].includes(source)) {
      return 'operating';
    }
    return 'other';
  };

  for (const entry of all) {
    const entryDate = new Date(entry.date);
    let delta = new Decimal(0);
    for (const line of entry.lines) {
      if (!line.accountId || !cashAccountIds.has(line.accountId.toString())) continue;
      delta = delta
        .plus(toDecimal(fromDecimal128(line.debit)))
        .minus(toDecimal(fromDecimal128(line.credit)));
    }
    if (start && entryDate < start) {
      opening = opening.plus(delta);
      continue;
    }
    if (end && entryDate > end) continue;
    if (start || end) {
      sections[classify(entry.source)] = sections[classify(entry.source)].plus(delta);
    } else {
      opening = opening.plus(delta);
    }
  }

  const netChange = sections.operating
    .plus(sections.investing)
    .plus(sections.financing)
    .plus(sections.other);

  return {
    period: { startDate: startDate || null, endDate: endDate || null },
    openingCash: round2(opening),
    operating: round2(sections.operating),
    investing: round2(sections.investing),
    financing: round2(sections.financing),
    other: round2(sections.other),
    netChange: round2(netChange),
    closingCash: round2((start || end ? opening : new Decimal(0)).plus(netChange)),
  };
}

async function getAccountsReceivable(companyId) {
  const ar = await getSystemHead(companyId, 'accountsReceivable');
  const balances = await getAccountBalances(companyId);
  const row = balances.find((b) => b.accountId === ar._id.toString());
  return row ? row.balance : new Decimal(0);
}

async function getAccountsPayable(companyId) {
  const ap = await getSystemHead(companyId, 'accountsPayable');
  const balances = await getAccountBalances(companyId);
  const row = balances.find((b) => b.accountId === ap._id.toString());
  return row ? row.balance : new Decimal(0);
}

module.exports = {
  ensureSystemHeads,
  ensureSystemAccounts,
  getSystemHead,
  getAccountsMap,
  getDefaultAccount,
  createJournalEntry,
  postJournalEntry,
  voidJournalEntry,
  getAccountBalances,
  getTrialBalance,
  getGeneralLedger,
  getProfitAndLoss,
  getBalanceSheet,
  getCashFlow,
  getAccountsReceivable,
  getAccountsPayable,
  CODE_TO_KEY,
};

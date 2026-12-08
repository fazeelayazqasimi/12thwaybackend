const {
  Company,
  ChartOfAccount,
  AccountHead,
  JournalEntry,
  Account,
  Expense,
  Invoice,
  PurchaseOrder,
  Quotation,
  Setting,
} = require('../models');
const accounting = require('./accountingService');
const { nextAccountHeadCode } = require('./sequenceService');

const MIGRATION_KEY = 'migration:account-head-ledger-v1';

async function migrateCompany(companyId) {
  const marker = await Setting.findOne({ companyId, key: MIGRATION_KEY });
  if (marker) return;

  await accounting.ensureSystemHeads(companyId);

  const heads = await AccountHead.find({ companyId }).lean();
  const headIds = new Set(heads.map((head) => String(head._id)));
  const headByKey = new Map(heads.filter((head) => head.systemKey).map((head) => [head.systemKey, head]));

  const coa = await ChartOfAccount.find({ companyId }).lean();
  const coaToHead = new Map();

  for (const account of coa) {
    let head = headByKey.get(accounting.CODE_TO_KEY[String(account.code)]);
    if (!head) {
      head = heads.find((row) => String(row.name).toLowerCase() === String(account.name).toLowerCase());
    }
    if (!head) {
      const code = await nextAccountHeadCode(companyId, null);
      const created = await AccountHead.create({
        companyId,
        name: account.name,
        code,
        type: account.type,
        subtype: account.subtype,
        normalBalance: account.normalBalance,
        isSystem: false,
        isActive: account.isActive !== false,
      });
      head = created.toObject();
      heads.push(head);
      headIds.add(String(head._id));
    }
    coaToHead.set(String(account._id), head._id);
  }

  const entries = await JournalEntry.find({ companyId }).select('lines').lean();
  for (const entry of entries) {
    let changed = false;
    const lines = (entry.lines || []).map((line) => {
      if (!line.accountId) return line;
      const id = String(line.accountId);
      if (headIds.has(id)) return line;
      const target = coaToHead.get(id);
      if (!target) return line;
      changed = true;
      return { ...line, accountId: target };
    });
    if (changed) {
      await JournalEntry.updateOne({ _id: entry._id, companyId }, { $set: { lines } });
    }
  }

  const accounts = await Account.find({ companyId }).select('type chartOfAccountId headId').lean();
  for (const account of accounts) {
    if (account.headId) continue;
    let target = account.chartOfAccountId ? coaToHead.get(String(account.chartOfAccountId)) : null;
    if (!target) {
      const fallbackKey = account.type === 'cash' ? 'cash' : 'bank';
      target = headByKey.get(fallbackKey)?._id;
    }
    if (target) await Account.updateOne({ _id: account._id, companyId }, { $set: { headId: target } });
  }

  const expenses = await Expense.find({ companyId })
    .select('headId expenseAccountId')
    .lean();
  for (const expense of expenses) {
    if (expense.headId) continue;
    let target = expense.expenseAccountId ? coaToHead.get(String(expense.expenseAccountId)) : null;
    if (!target) target = headByKey.get('generalExpense')?._id;
    if (target) await Expense.updateOne({ _id: expense._id, companyId }, { $set: { headId: target } });
  }

  for (const Model of [Invoice, PurchaseOrder, Quotation]) {
    const docs = await Model.find({ companyId })
      .select('headId items.headId')
      .lean();
    for (const doc of docs) {
      if (doc.headId) continue;
      const line = (doc.items || []).find((row) => row.headId && headIds.has(String(row.headId)));
      if (line) await Model.updateOne({ _id: doc._id, companyId }, { $set: { headId: line.headId } });
    }
  }

  await Setting.findOneAndUpdate(
    { companyId, key: MIGRATION_KEY },
    {
      $setOnInsert: {
        companyId,
        key: MIGRATION_KEY,
        group: 'migration',
        isSystem: true,
        'value.seq': 0,
      },
    },
    { upsert: true, setDefaultsOnInsert: true }
  );
}

async function migrateToHeadLedger() {
  const companies = await Company.find({}).select('_id').lean();
  for (const company of companies) {
    try {
      // eslint-disable-next-line no-await-in-loop
      await migrateCompany(company._id);
    } catch (error) {
      // eslint-disable-next-line no-console
      console.error(`[migration] Account head ledger migration failed for ${company._id}:`, error.message);
    }
  }
}

module.exports = { migrateToHeadLedger, migrateCompany, MIGRATION_KEY };

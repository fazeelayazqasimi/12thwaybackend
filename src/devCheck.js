/* Dev-only verification harness: boots an in-memory MongoDB, runs the seed,
 * then asserts the double-entry accounting reports reconcile. Not used in prod. */
/* eslint-disable no-console */
const { spawn } = require('child_process');
const assert = require('assert');

async function main() {
  const { MongoMemoryServer } = require('mongodb-memory-server');
  const ms = await MongoMemoryServer.create({ instance: { dbName: 'company_erp' } });
  const uri = ms.getUri('company_erp');
  console.log('Memory MongoDB started.');

  await new Promise((resolve, reject) => {
    const child = spawn(process.execPath, ['src/seed.js', '--fresh'], {
      env: { ...process.env, MONGODB_URI: uri },
      stdio: 'inherit',
    });
    child.on('exit', (code) => (code === 0 ? resolve() : reject(new Error(`seed exited ${code}`))));
    child.on('error', reject);
  });

  process.env.MONGODB_URI = uri;
  const mongoose = require('mongoose');
  await mongoose.connect(uri);
  const models = require('./models');
  const accounting = require('./services/accountingService');

  const company = await models.Company.findOne({ slug: '12thway' });
  assert(company, 'company should exist');

  const tb = await accounting.getTrialBalance(company._id);
  const bs = await accounting.getBalanceSheet(company._id);
  const pnl = await accounting.getProfitAndLoss(company._id);
  const cashflow = await accounting.getCashFlow(company._id);
  const journals = await models.JournalEntry.find({ companyId: company._id });

  for (const j of journals) {
    const debit = j.lines.reduce((s, l) => s + Number(l.debit.toString()), 0);
    const credit = j.lines.reduce((s, l) => s + Number(l.credit.toString()), 0);
    assert(Math.abs(debit - credit) < 0.01, `journal ${j.entryNumber} unbalanced ${debit} vs ${credit}`);
  }

  assert(tb.balanced, 'trial balance should balance');
  assert(bs.balanced, 'balance sheet should balance');
  assert(pnl.netProfit > 0, 'seed should produce positive net profit');

  console.log('----------------------------------------');
  console.log('Journals:          ', journals.length);
  console.log('Trial balanced:    ', tb.balanced, tb.totalDebit, tb.totalCredit);
  console.log('Balance sheet:     ', bs.balanced, 'A=', bs.totalAssets, 'L=', bs.totalLiabilities, 'E=', bs.totalEquity);
  console.log('Revenue:           ', pnl.totalRevenue);
  console.log('Expenses:          ', pnl.totalExpenses);
  console.log('Net Profit:        ', pnl.netProfit);
  console.log('Cash closing:      ', cashflow.closingCash ?? cashflow.netChange);
  console.log('----------------------------------------');

  await mongoose.disconnect();
  await ms.stop();
  console.log('ALL_CHECKS_PASSED');
}

main().catch((err) => {
  console.error('CHECK_FAILED', err);
  process.exit(1);
});

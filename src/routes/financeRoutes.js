const express = require('express');
const router = express.Router();

const invoiceController = require('../controllers/invoiceController');
const quotationController = require('../controllers/quotationController');
const paymentController = require('../controllers/paymentController');
const expenseController = require('../controllers/expenseController');
const payrollController = require('../controllers/payrollController');
const distributionController = require('../controllers/distributionController');
const capitalController = require('../controllers/capitalController');
const investmentController = require('../controllers/investmentController');
const accountingController = require('../controllers/accountingController');
const { chartOfAccountController, accountController, accountHeadController } = require('../controllers/resourceControllers');
const { authorize } = require('../middleware/auth');
const validate = require('../middleware/validate');
const {
  idParam,
  journalValidator,
  invoiceValidator,
  quotationValidator,
  paymentValidator,
  expenseValidator,
  distributionValidator,
  capitalValidator,
} = require('../validators/financeValidator');

router.get('/invoices/summary', authorize('invoices:read'), invoiceController.summary);
router.get('/invoices', authorize('invoices:read'), invoiceController.list);
router.post('/invoices', authorize('invoices:create'), invoiceValidator, validate, invoiceController.create);
router.get('/invoices/:id', authorize('invoices:read'), idParam, validate, invoiceController.getOne);
router.put('/invoices/:id', authorize('invoices:update'), idParam, validate, invoiceController.update);
router.delete('/invoices/:id', authorize('invoices:delete'), idParam, validate, invoiceController.remove);
router.post('/invoices/:id/send', authorize('invoices:update'), idParam, validate, invoiceController.send);
router.post('/invoices/:id/void', authorize('invoices:update'), idParam, validate, invoiceController.voidInvoice);
router.patch('/invoices/:id/status', authorize('invoices:update'), idParam, validate, invoiceController.advanceStatus);

router.get('/quotations', authorize('quotations:read'), quotationController.list);
router.post('/quotations', authorize('quotations:create'), quotationValidator, validate, quotationController.create);
router.get('/quotations/:id', authorize('quotations:read'), idParam, validate, quotationController.getOne);
router.put('/quotations/:id', authorize('quotations:update'), idParam, validate, quotationController.update);
router.delete('/quotations/:id', authorize('quotations:delete'), idParam, validate, quotationController.remove);
router.post('/quotations/:id/convert', authorize('quotations:update'), idParam, validate, quotationController.convert);

router.get('/payments', authorize('payments:read'), paymentController.list);
router.post('/payments', authorize('payments:create'), paymentValidator, validate, paymentController.create);
router.get('/payments/:id', authorize('payments:read'), idParam, validate, paymentController.getOne);
router.delete('/payments/:id', authorize('payments:delete'), idParam, validate, paymentController.remove);

router.get('/expenses', authorize('expenses:read'), expenseController.list);
router.post('/expenses', authorize('expenses:create'), expenseValidator, validate, expenseController.create);
router.get('/expenses/:id', authorize('expenses:read'), idParam, validate, expenseController.getOne);
router.put('/expenses/:id', authorize('expenses:update'), idParam, validate, expenseController.update);
router.delete('/expenses/:id', authorize('expenses:delete'), idParam, validate, expenseController.remove);
router.post('/expenses/:id/approve', authorize('expenses:update'), idParam, validate, expenseController.approve);
router.post('/expenses/:id/pay', authorize('expenses:update'), idParam, validate, expenseController.pay);
router.post('/expenses/:id/reject', authorize('expenses:update'), idParam, validate, expenseController.reject);

router.get('/accounts', authorize('accounts:read'), accountController.list);
router.post('/accounts', authorize('accounts:create'), accountController.create);
router.get('/accounts/:id', authorize('accounts:read'), idParam, validate, accountController.getOne);
router.put('/accounts/:id', authorize('accounts:update'), idParam, validate, accountController.update);
router.delete('/accounts/:id', authorize('accounts:delete'), idParam, validate, accountController.remove);

router.get('/account-heads/roots', accountHeadController.roots);
router.get('/account-heads', accountHeadController.list);
router.post('/account-heads', authorize('accounting:create'), accountHeadController.create);
router.get('/account-heads/:id/profile', authorize('accounting:read'), idParam, validate, accountHeadController.profile);
router.get('/account-heads/:id', idParam, validate, accountHeadController.getOne);
router.put('/account-heads/:id', authorize('accounting:update'), idParam, validate, accountHeadController.update);
router.delete('/account-heads/:id', authorize('accounting:delete'), idParam, validate, accountHeadController.remove);

router.get('/accounting/chart-of-accounts/roots', authorize('accounting:read'), chartOfAccountController.roots);
router.get('/accounting/chart-of-accounts', authorize('accounting:read'), chartOfAccountController.list);
router.post('/accounting/chart-of-accounts', authorize('accounting:create'), chartOfAccountController.create);
router.get('/accounting/chart-of-accounts/:id', authorize('accounting:read'), idParam, validate, chartOfAccountController.getOne);
router.put('/accounting/chart-of-accounts/:id', authorize('accounting:update'), idParam, validate, chartOfAccountController.update);
router.delete('/accounting/chart-of-accounts/:id', authorize('accounting:delete'), idParam, validate, chartOfAccountController.remove);

router.get('/accounting/journal-entries', authorize('accounting:read'), accountingController.listJournals);
router.post('/accounting/journal-entries', authorize('accounting:create'), journalValidator, validate, accountingController.createJournal);
router.get('/accounting/journal-entries/:id', authorize('accounting:read'), idParam, validate, accountingController.getJournal);
router.put('/accounting/journal-entries/:id', authorize('accounting:update'), idParam, journalValidator, validate, accountingController.updateJournal);
router.delete('/accounting/journal-entries/:id', authorize('accounting:delete'), idParam, validate, accountingController.removeJournal);
router.post('/accounting/journal-entries/:id/post', authorize('accounting:update'), idParam, validate, accountingController.postJournal);
router.post('/accounting/journal-entries/:id/void', authorize('accounting:update'), idParam, validate, accountingController.voidJournal);

router.get('/accounting/reports/trial-balance', authorize('accounting:read'), accountingController.trialBalance);
router.get('/accounting/reports/profit-loss', authorize('accounting:read'), accountingController.profitAndLoss);
router.get('/accounting/reports/balance-sheet', authorize('accounting:read'), accountingController.balanceSheet);
router.get('/accounting/reports/cash-flow', authorize('accounting:read'), accountingController.cashFlow);
router.get('/accounting/reports/general-ledger/:accountId', authorize('accounting:read'), accountingController.generalLedger);
router.get('/accounting/reports/account-balances', authorize('accounting:read'), accountingController.accountBalances);
router.get('/accounting/reports/receivables', authorize('accounting:read'), accountingController.receivables);
router.get('/accounting/reports/payables', authorize('accounting:read'), accountingController.payables);
router.get('/accounting/references', authorize('accounting:read'), accountingController.chartReferences);

router.get('/payroll/summary', authorize('payroll:read'), payrollController.summary);
router.get('/payroll', authorize('payroll:read'), payrollController.list);
router.post('/payroll/generate', authorize('payroll:create'), payrollController.generate);
router.post('/payroll/bulk-delete', authorize('payroll:delete'), payrollController.bulkRemove);
router.get('/payroll/:id', authorize('payroll:read'), idParam, validate, payrollController.getOne);
router.delete('/payroll/:id', authorize('payroll:delete'), idParam, validate, payrollController.remove);
router.post('/payroll/:id/approve', authorize('payroll:update'), idParam, validate, payrollController.approve);
router.post('/payroll/:id/pay', authorize('payroll:update'), idParam, validate, payrollController.pay);

router.get('/distributions/preview', authorize('distributions:read'), distributionController.preview);
router.get('/distributions', authorize('distributions:read'), distributionController.list);
router.post('/distributions', authorize('distributions:create'), distributionValidator, validate, distributionController.create);
router.get('/distributions/:id', authorize('distributions:read'), idParam, validate, distributionController.getOne);
router.delete('/distributions/:id', authorize('distributions:delete'), idParam, validate, distributionController.remove);
router.post('/distributions/:id/approve', authorize('distributions:update'), idParam, validate, distributionController.approve);
router.post('/distributions/:id/pay', authorize('distributions:update'), idParam, validate, distributionController.markPaid);

router.get('/capital-contributions', authorize('capital:read'), capitalController.list);
router.post('/capital-contributions', authorize('capital:create'), capitalValidator, validate, capitalController.create);
router.get('/capital-contributions/:id', authorize('capital:read'), idParam, validate, capitalController.getOne);
router.delete('/capital-contributions/:id', authorize('capital:delete'), idParam, validate, capitalController.remove);

router.get('/investments', authorize('investments:read'), investmentController.list);
router.post('/investments', authorize('investments:create'), investmentController.create);
router.get('/investments/:id', authorize('investments:read'), idParam, validate, investmentController.getOne);
router.delete('/investments/:id', authorize('investments:delete'), idParam, validate, investmentController.remove);

module.exports = router;

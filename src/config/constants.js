const ACCOUNT_TYPES = ['asset', 'liability', 'equity', 'revenue', 'expense'];
const NORMAL_BALANCE = ['debit', 'credit'];
const JOURNAL_STATUS = ['draft', 'posted', 'void'];
const JOURNAL_SOURCE = [
  'manual',
  'invoice',
  'payment',
  'expense',
  'payroll',
  'quotation',
  'investment',
  'capital',
  'distribution',
  'reserve',
  'asset',
  'inventory',
  'opening',
  'purchase',
];

const INVOICE_STATUS = ['draft', 'sent', 'partial', 'paid', 'overdue', 'void'];
const QUOTATION_STATUS = ['draft', 'sent', 'accepted', 'rejected', 'expired', 'converted'];
const PAYMENT_STATUS = ['pending', 'completed', 'failed', 'refunded'];
const PAYMENT_METHODS = ['cash', 'bank_transfer', 'card', 'cheque', 'online', 'other'];
const EXPENSE_STATUS = ['pending', 'approved', 'paid', 'rejected'];
const PROJECT_STATUS = ['planning', 'active', 'on_hold', 'completed', 'cancelled'];
const TASK_STATUS = ['todo', 'in_progress', 'review', 'done', 'blocked'];
const PRIORITY = ['low', 'medium', 'high', 'urgent'];
const LEAD_STATUS = ['new', 'contacted', 'qualified', 'proposal', 'won', 'lost'];
const SERVICE_STATUS = ['active', 'inactive'];
const VENDOR_STATUS = ['active', 'inactive'];
const EMPLOYEE_STATUS = ['active', 'on_leave', 'terminated'];
const ASSET_STATUS = ['active', 'maintenance', 'disposed'];
const DISTRIBUTION_STATUS = ['draft', 'approved', 'paid'];
const INVESTMENT_STATUS = ['pending', 'active', 'closed'];
const PURCHASE_STATUS = ['draft', 'ordered', 'received', 'cancelled'];

const PARTNER_ROLES = ['investor', 'partner', 'partner_ceo', 'silent_partner'];

const PERMISSION_MODULES = [
  'dashboard',
  'companies',
  'users',
  'roles',
  'partners',
  'investors',
  'clients',
  'leads',
  'services',
  'projects',
  'tasks',
  'milestones',
  'expenses',
  'vendors',
  'invoices',
  'quotations',
  'payments',
  'accounts',
  'accounting',
  'reserves',
  'distributions',
  'investments',
  'capital',
  'employees',
  'payroll',
  'assets',
  'inventory',
  'documents',
  'pos',
  'purchases',
  'notifications',
  'activityLogs',
  'settings',
];

const PERMISSION_ACTIONS = ['create', 'read', 'update', 'delete', 'manage'];

module.exports = {
  ACCOUNT_TYPES,
  NORMAL_BALANCE,
  JOURNAL_STATUS,
  JOURNAL_SOURCE,
  INVOICE_STATUS,
  QUOTATION_STATUS,
  PAYMENT_STATUS,
  PAYMENT_METHODS,
  EXPENSE_STATUS,
  PROJECT_STATUS,
  TASK_STATUS,
  PRIORITY,
  LEAD_STATUS,
  SERVICE_STATUS,
  VENDOR_STATUS,
  EMPLOYEE_STATUS,
  ASSET_STATUS,
  DISTRIBUTION_STATUS,
  INVESTMENT_STATUS,
  PURCHASE_STATUS,
  PARTNER_ROLES,
  PERMISSION_MODULES,
  PERMISSION_ACTIONS,
};

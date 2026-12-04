/**
 * Canonical catalog of company features. Each entry corresponds to a visible
 * sidebar item and can be enabled/disabled per company by the Super Admin.
 *
 * `core` features are always enabled so an administrator can never lock the
 * company out of the workspace.
 *
 * Keep this file in sync with client/src/config/features.js
 */
const FEATURE_GROUPS = [
  {
    group: 'Overview',
    items: [{ key: 'dashboard', label: 'Dashboard', core: true }],
  },
  {
    group: 'Sales & Commerce',
    items: [
      { key: 'pos', label: 'POS' },
      { key: 'sales', label: 'Sales / Invoices' },
      { key: 'quotations', label: 'Quotations' },
      { key: 'payments', label: 'Payments' },
      { key: 'inventory', label: 'Inventory' },
      { key: 'purchases', label: 'Purchase Orders' },
    ],
  },
  {
    group: 'Business',
    items: [
      { key: 'clients', label: 'Clients' },
      { key: 'leads', label: 'Leads' },
      { key: 'services', label: 'Services' },
      { key: 'projects', label: 'Projects' },
      { key: 'tasks', label: 'Tasks' },
      { key: 'milestones', label: 'Milestones' },
    ],
  },
  {
    group: 'Management',
    items: [
      { key: 'employees', label: 'Employees' },
      { key: 'attendance', label: 'Attendance' },
      { key: 'vendors', label: 'Vendors' },
    ],
  },
  {
    group: 'Finance',
    items: [
      { key: 'expenses', label: 'Expenses' },
      { key: 'payroll', label: 'Payroll' },
      { key: 'accounts', label: 'Accounts' },
      { key: 'accounting', label: 'Chart of Accounts' },
      { key: 'journal-entries', label: 'Journal Entries' },
    ],
  },
  {
    group: 'Partnership',
    items: [
      { key: 'partners', label: 'Partners' },
      { key: 'investors', label: 'Investors' },
      { key: 'capital', label: 'Capital' },
      { key: 'investments', label: 'Investments' },
      { key: 'distributions', label: 'Profit Distribution' },
      { key: 'reserve', label: 'Company Reserve' },
    ],
  },
  {
    group: 'Resources',
    items: [
      { key: 'assets', label: 'Assets' },
      { key: 'documents', label: 'Documents' },
    ],
  },
  {
    group: 'Reports',
    items: [
      { key: 'report-finance', label: 'Finance Overview' },
      { key: 'report-trial-balance', label: 'Trial Balance' },
      { key: 'report-profit-loss', label: 'Profit & Loss' },
      { key: 'report-balance-sheet', label: 'Balance Sheet' },
      { key: 'report-cash-flow', label: 'Cash Flow' },
      { key: 'report-general-ledger', label: 'General Ledger' },
      { key: 'report-receivables', label: 'Receivables' },
      { key: 'report-payables', label: 'Payables' },
    ],
  },
  {
    group: 'Settings',
    items: [
      { key: 'settings-company', label: 'Company Profile', core: true },
      { key: 'users', label: 'Users', core: true },
      { key: 'roles', label: 'Roles & Permissions', core: true },
      { key: 'settings-system', label: 'System Settings', core: true },
      { key: 'settings-activity', label: 'Activity Logs', core: true },
    ],
  },
];

const ALL_FEATURE_KEYS = FEATURE_GROUPS.flatMap((group) => group.items.map((item) => item.key));
const CORE_FEATURE_KEYS = FEATURE_GROUPS.flatMap((group) =>
  group.items.filter((item) => item.core).map((item) => item.key)
);
const CORE_FEATURE_SET = new Set(CORE_FEATURE_KEYS);

/**
 * Maps a permission module to the feature that governs it. Modules that are not
 * listed here (dashboard, settings, users, roles, notifications) are always
 * allowed.
 */
const MODULE_FEATURE = {
  pos: 'pos',
  invoices: 'sales',
  quotations: 'quotations',
  payments: 'payments',
  inventory: 'inventory',
  purchases: 'purchases',
  clients: 'clients',
  leads: 'leads',
  services: 'services',
  projects: 'projects',
  tasks: 'tasks',
  milestones: 'milestones',
  employees: 'employees',
  attendance: 'attendance',
  vendors: 'vendors',
  expenses: 'expenses',
  payroll: 'payroll',
  accounts: 'accounts',
  accounting: 'accounting',
  partners: 'partners',
  investors: 'investors',
  capital: 'capital',
  investments: 'investments',
  distributions: 'distributions',
  reserves: 'reserve',
  assets: 'assets',
  documents: 'documents',
};

function normalizeFeatures(input) {
  if (input === undefined || input === null) return undefined;
  const list = Array.isArray(input) ? input : [];
  const valid = new Set(list.filter((key) => ALL_FEATURE_KEYS.includes(key)));
  for (const key of CORE_FEATURE_KEYS) valid.add(key);
  return Array.from(valid);
}

function featureEnabled(company, featureKey) {
  if (!featureKey) return true;
  if (CORE_FEATURE_SET.has(featureKey)) return true;
  const features = company?.features;
  if (!Array.isArray(features)) return true;
  return features.includes(featureKey);
}

module.exports = {
  FEATURE_GROUPS,
  ALL_FEATURE_KEYS,
  CORE_FEATURE_KEYS,
  MODULE_FEATURE,
  normalizeFeatures,
  featureEnabled,
};

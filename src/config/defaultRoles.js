const { PERMISSION_MODULES, PERMISSION_ACTIONS } = require('./constants');

function allPermissions() {
  const perms = [];
  for (const mod of PERMISSION_MODULES) {
    for (const action of PERMISSION_ACTIONS) perms.push(`${mod}:${action}`);
  }
  return perms;
}

function permissionsFor(modules, actions = ['create', 'read', 'update', 'delete', 'manage']) {
  const perms = [];
  for (const mod of modules) {
    for (const action of actions) perms.push(`${mod}:${action}`);
  }
  return perms;
}

const FINANCE_MODULES = [
  'dashboard',
  'invoices',
  'quotations',
  'payments',
  'expenses',
  'accounts',
  'accounting',
  'vendors',
  'reserves',
  'distributions',
  'investments',
  'capital',
  'payroll',
  'pos',
  'inventory',
  'purchases',
];

const BUSINESS_MODULES = [
  'dashboard',
  'clients',
  'leads',
  'services',
  'projects',
  'tasks',
  'milestones',
  'documents',
];

function defaultRoles() {
  return [
    {
      name: 'Owner',
      description: 'Full system access including settings and user management',
      permissions: allPermissions(),
      level: 100,
      isSystem: true,
    },
    {
      name: 'Admin',
      description: 'Administrative access to all modules',
      permissions: allPermissions().filter((p) => !p.startsWith('companies:')),
      level: 90,
      isSystem: true,
    },
    {
      name: 'Accountant',
      description: 'Finance, accounting and reporting access',
      permissions: [
        ...permissionsFor(FINANCE_MODULES),
        ...permissionsFor(['clients', 'vendors', 'reports', 'activityLogs'], ['read']),
      ],
      level: 70,
      isSystem: true,
    },
    {
      name: 'Manager',
      description: 'Business operations and project management',
      permissions: [
        ...permissionsFor(BUSINESS_MODULES),
        ...permissionsFor(['employees', 'attendance', 'expenses'], ['read', 'create', 'update']),
      ],
      level: 60,
      isSystem: true,
    },
    {
      name: 'Employee',
      description: 'Read-only access to assigned work',
      permissions: permissionsFor(
        ['dashboard', 'projects', 'tasks', 'milestones', 'documents', 'notifications'],
        ['read']
      ),
      level: 30,
      isSystem: true,
    },
  ];
}

module.exports = { defaultRoles, allPermissions, permissionsFor };

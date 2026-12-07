const DEFAULT_NAV = [
  { name: 'Overview', items: ['dashboard'] },
  { name: 'Sales & Commerce', items: ['pos', 'sales', 'quotations', 'payments', 'inventory', 'purchases'] },
  { name: 'Business', items: ['clients', 'leads', 'services', 'projects', 'tasks', 'milestones'] },
  { name: 'Management', items: ['employees', 'attendance', 'vendors'] },
  { name: 'Master Data', items: ['account-heads'] },
  { name: 'Finance', items: ['expenses', 'payroll', 'accounts', 'accounting', 'journal-entries'] },
  { name: 'Partnership', items: ['partners', 'investors', 'capital', 'investments', 'distributions', 'reserve'] },
  { name: 'Resources', items: ['assets', 'documents'] },
  { name: 'Reports', items: ['report-finance', 'report-trial-balance', 'report-profit-loss', 'report-balance-sheet', 'report-cash-flow', 'report-general-ledger', 'report-receivables', 'report-payables'] },
  { name: 'Settings', items: ['settings-company', 'users', 'roles', 'settings-system', 'settings-activity'] },
];

const CORE_NAV_KEYS = new Set(['dashboard', 'settings-company', 'users', 'roles', 'settings-system', 'settings-activity']);

function defaultSidebarLayout() {
  return { groups: DEFAULT_NAV.map((g) => ({ name: g.name, items: [...g.items] })) };
}

function normalizeSidebarLayout(input, allowedKeys) {
  const allowed = new Set(Array.isArray(allowedKeys) ? allowedKeys : DEFAULT_NAV.flatMap((g) => g.items));
  const srcGroups = input && typeof input === 'object' && Array.isArray(input.groups) ? input.groups : null;
  if (!srcGroups) return defaultSidebarLayout();

  const seen = new Set();
  const groups = [];
  for (const g of srcGroups) {
    if (!g || typeof g !== 'object') continue;
    const name = String(g.name || '').trim() || 'Menu';
    const items = [];
    const rawItems = Array.isArray(g.items) ? g.items : [];
    for (const k of rawItems) {
      const key = String(k || '').trim();
      if (!key || !allowed.has(key) || seen.has(key)) continue;
      seen.add(key);
      items.push(key);
    }
    if (items.length) groups.push({ name, items });
  }

  // ensure core keys exist
  for (const key of CORE_NAV_KEYS) {
    if (!seen.has(key) && allowed.has(key)) {
      const settings = groups.find((g) => g.items.some((i) => i.startsWith('settings-')) || g.name.toLowerCase() === 'settings');
      if (settings) settings.items.push(key);
      else groups.push({ name: 'Settings', items: [key] });
      seen.add(key);
    }
  }

  // append any newly-added nav keys not present in saved layout
  for (const key of allowed) {
    if (seen.has(key)) continue;
    const defGroup = DEFAULT_NAV.find((g) => g.items.includes(key));
    const targetName = defGroup ? defGroup.name : 'More';
    let target = groups.find((g) => g.name === targetName);
    if (!target) { target = { name: targetName, items: [] }; groups.push(target); }
    target.items.push(key);
    seen.add(key);
  }

  return { groups: groups.length ? groups : defaultSidebarLayout().groups };
}

module.exports = { defaultSidebarLayout, normalizeSidebarLayout, CORE_NAV_KEYS };

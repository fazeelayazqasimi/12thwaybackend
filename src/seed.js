/* eslint-disable no-console */
const mongoose = require('mongoose');
const { connectDB } = require('./config/db');
const models = require('./models');
const { defaultRoles } = require('./config/defaultRoles');
const { ensureSystemAccounts } = require('./services/accountingService');
const { nextNumber } = require('./services/sequenceService');
const { computeDocumentTotals, postInvoice, postPayment, postExpense, postPayroll, postCapitalContribution, postInvestment } = require('./services/postingService');
const { ensureCatalog } = require('./services/permissionService');
const { toDecimal128, toDecimal } = require('./utils/money');

const {
  Company,
  User,
  Role,
  Partner,
  Investor,
  Client,
  Lead,
  Service,
  Project,
  Task,
  Milestone,
  Vendor,
  Invoice,
  Payment,
  Expense,
  Account,
  CompanyReserve,
  CapitalContribution,
  Investment,
  Employee,
  Payroll,
  Asset,
  Inventory,
  Document,
  Notification,
  Setting,
} = models;

const FRESH = process.argv.includes('--fresh');
const now = new Date();

function daysAgo(n) {
  return new Date(now.getTime() - n * 24 * 60 * 60 * 1000);
}

function monthStart(offset = 0) {
  return new Date(now.getFullYear(), now.getMonth() + offset, 1);
}

async function seed() {
  await connectDB();

  if (FRESH) {
    await mongoose.connection.dropDatabase();
    console.log('Database dropped (fresh seed).');
  } else {
    const existing = await Company.findOne({ slug: '12thway' });
    if (existing) {
      console.log('Demo company already exists. Run "npm run seed:fresh" to reset.');
      await mongoose.connection.close();
      return;
    }
  }

  console.log('Creating company and accounts...');
  const company = await Company.create({
    name: '12thway',
    legalName: '12thway Technologies (Pvt) Ltd',
    slug: '12thway',
    email: 'info@12thway.com',
    phone: '+92 300 0000000',
    website: 'https://12thway.com',
    taxId: 'NTN-1234567-8',
    registrationNumber: 'SECP-0098765',
    address: { line1: 'Blue Area', city: 'Islamabad', country: 'Pakistan' },
    currency: 'PKR',
    status: 'active',
    isActive: true,
    validUntil: new Date('2099-12-31T23:59:59.999Z'),
    activatedAt: new Date(),
  });

  const roles = await Role.create(defaultRoles().map((r) => ({ ...r, companyId: company._id })));
  const roleByName = Object.fromEntries(roles.map((r) => [r.name, r]));

  const owner = await User.create({
    companyId: company._id,
    name: 'Fazeel Ayaz Qasmi',
    email: 'admin@12thway.com',
    password: 'Admin@123',
    roleId: roleByName.Owner._id,
    isOwner: true,
    designation: 'Managing Partner',
    phone: '+92 300 1111111',
  });
  company.ownerId = owner._id;
  await company.save();

  const accountant = await User.create({
    companyId: company._id,
    name: 'Sana Malik',
    email: 'accountant@12thway.com',
    password: 'Accountant@123',
    roleId: roleByName.Accountant._id,
    designation: 'Finance Manager',
  });
  const manager = await User.create({
    companyId: company._id,
    name: 'Bilal Ahmed',
    email: 'manager@12thway.com',
    password: 'Manager@123',
    roleId: roleByName.Manager._id,
    designation: 'Operations Manager',
  });

  await ensureCatalog();
  await ensureSystemAccounts(company._id);

  const coa = await models.ChartOfAccount.find({ companyId: company._id });
  const coaByCode = Object.fromEntries(coa.map((a) => [a.code, a]));

  const cashAccount = await Account.create({
    companyId: company._id,
    name: 'Cash on Hand',
    type: 'cash',
    chartOfAccountId: coaByCode['1000']._id,
    isDefault: true,
  });
  const bankAccount = await Account.create({
    companyId: company._id,
    name: 'Meezan Bank - Current',
    accountNumber: '0192-0104-998877',
    type: 'bank',
    bankName: 'Meezan Bank',
    chartOfAccountId: coaByCode['1010']._id,
    openingBalance: toDecimal128(0),
  });

  await CompanyReserve.create({
    companyId: company._id,
    name: 'General Reserve',
    type: 'general',
    reservePercentage: 40,
    balance: toDecimal128(0),
  });

  await Setting.insertMany([
    { companyId: company._id, key: 'reserve.percentage', value: 40, group: 'partnership' },
    { companyId: company._id, key: 'distribution.percentage', value: 60, group: 'partnership' },
    { companyId: company._id, key: 'partner.profit.percentage', value: 15, group: 'partnership' },
    { companyId: company._id, key: 'company.fiscalYear', value: 'January - December', group: 'general' },
    { companyId: company._id, key: 'invoice.terms', value: 'Payment due within 30 days.', group: 'finance' },
  ]);

  console.log('Creating partners and investors...');
  const partnersData = [
    { name: 'Hamza', role: 'investor', title: 'Investor', ownershipPercentage: 30, profitSharePercentage: 15, votingRightsPercentage: 20, investmentCommitment: 2000000 },
    { name: 'Fazeel', role: 'partner', title: 'Managing Partner', ownershipPercentage: 25, profitSharePercentage: 15, votingRightsPercentage: 25, investmentCommitment: 1000000 },
    { name: 'Arsalan', role: 'partner_ceo', title: 'Partner / Public CEO', ownershipPercentage: 25, profitSharePercentage: 15, votingRightsPercentage: 35, investmentCommitment: 1000000 },
    { name: 'Hasan', role: 'partner', title: 'Partner', ownershipPercentage: 20, profitSharePercentage: 15, votingRightsPercentage: 20, investmentCommitment: 500000 },
  ];
  const partners = await Partner.create(
    partnersData.map((p) => ({
      ...p,
      companyId: company._id,
      investmentCommitment: toDecimal128(p.investmentCommitment),
      joinedAt: daysAgo(365),
    }))
  );
  const partnerByName = Object.fromEntries(partners.map((p) => [p.name, p]));

  const hamzaInvestor = await Investor.create({
    companyId: company._id,
    partnerId: partnerByName.Hamza._id,
    name: 'Hamza',
    email: 'hamza@12thway.com',
    type: 'individual',
    status: 'active',
    notes: 'Founding investor',
  });

  const contributions = [
    { partner: partnerByName.Hamza, amount: 2000000 },
    { partner: partnerByName.Fazeel, amount: 1000000 },
    { partner: partnerByName.Arsalan, amount: 1000000 },
    { partner: partnerByName.Hasan, amount: 500000 },
  ];
  for (const c of contributions) {
    const contribution = await CapitalContribution.create({
      companyId: company._id,
      partnerId: c.partner._id,
      amount: toDecimal128(c.amount),
      method: 'bank_transfer',
      date: daysAgo(300),
      reference: `Initial capital - ${c.partner.name}`,
      createdBy: owner._id,
    });
    await postCapitalContribution(contribution, owner._id);
    c.partner.capitalContributed = toDecimal128(toDecimal(c.partner.capitalContributed).plus(c.amount));
    await c.partner.save();
  }

  const investment = await Investment.create({
    companyId: company._id,
    investorId: hamzaInvestor._id,
    partnerId: partnerByName.Hamza._id,
    amount: toDecimal128(2000000),
    type: 'equity',
    date: daysAgo(300),
    description: 'Founding equity investment',
    status: 'active',
  });
  await postInvestment(investment, owner._id);
  hamzaInvestor.totalInvested = toDecimal128(2000000);
  await hamzaInvestor.save();

  console.log('Creating employees...');
  const employees = await Employee.create([
    { companyId: company._id, employeeNumber: 'EMP-0001', firstName: 'Fazeel', lastName: 'Qasmi', email: 'fazeel@12thway.com', position: 'Managing Partner', department: 'Management', salary: toDecimal128(80000), hireDate: daysAgo(340), userId: owner._id },
    { companyId: company._id, employeeNumber: 'EMP-0002', firstName: 'Sana', lastName: 'Malik', email: 'sana@12thway.com', position: 'Finance Manager', department: 'Finance', salary: toDecimal128(70000), hireDate: daysAgo(300), userId: accountant._id },
    { companyId: company._id, employeeNumber: 'EMP-0003', firstName: 'Bilal', lastName: 'Ahmed', email: 'bilal@12thway.com', position: 'Operations Manager', department: 'Operations', salary: toDecimal128(60000), hireDate: daysAgo(280), userId: manager._id },
    { companyId: company._id, employeeNumber: 'EMP-0004', firstName: 'Ayesha', lastName: 'Khan', email: 'ayesha@12thway.com', position: 'Software Engineer', department: 'Engineering', salary: toDecimal128(55000), hireDate: daysAgo(200) },
  ]);

  console.log('Creating clients, leads, services...');
  const clients = await Client.create([
    { companyId: company._id, name: 'Ahmed Raza', companyName: 'Nexus Traders', email: 'ahmed@nexustraders.com', phone: '+92 321 5550001', city: 'Karachi', status: 'active', address: { city: 'Karachi', country: 'Pakistan' } },
    { companyId: company._id, name: 'Mariam Sheikh', companyName: 'GreenLeaf Foods', email: 'mariam@greenleaf.com', phone: '+92 321 5550002', status: 'active', address: { city: 'Lahore', country: 'Pakistan' } },
    { companyId: company._id, name: 'Usman Tariq', companyName: 'Orbit Logistics', email: 'usman@orbitlog.com', phone: '+92 321 5550003', status: 'active', address: { city: 'Islamabad', country: 'Pakistan' } },
    { companyId: company._id, name: 'Sara Ali', companyName: 'Lumen Health', email: 'sara@lumenhealth.com', phone: '+92 321 5550004', status: 'active' },
    { companyId: company._id, name: 'Danish Iqbal', companyName: 'Vertex Realty', email: 'danish@vertexrealty.com', phone: '+92 321 5550005', status: 'inactive' },
  ]);
  const clientByName = Object.fromEntries(clients.map((c) => [c.companyName, c]));

  await Lead.create([
    { companyId: company._id, name: 'Hira Nadeem', companyName: 'Pixel Studio', email: 'hira@pixelstudio.com', source: 'referral', status: 'qualified', value: toDecimal128(350000), probability: 60, assignedTo: manager._id },
    { companyId: company._id, name: 'Kamran Shah', companyName: 'Falcon Freight', email: 'kamran@falconfreight.com', source: 'website', status: 'proposal', value: toDecimal128(500000), probability: 75, assignedTo: owner._id },
    { companyId: company._id, name: 'Nadia Aslam', companyName: 'Bright Minds', email: 'nadia@brightminds.edu', source: 'social_media', status: 'new', value: toDecimal128(180000), probability: 30, assignedTo: manager._id },
    { companyId: company._id, name: 'Zeeshan Ali', companyName: 'Summit Energy', email: 'zeeshan@summit.com', source: 'event', status: 'contacted', value: toDecimal128(750000), probability: 45, assignedTo: owner._id },
    { companyId: company._id, name: 'Rabia Yousaf', companyName: 'Coastal Apparel', email: 'rabia@coastal.com', source: 'cold_call', status: 'lost', value: toDecimal128(120000), probability: 0 },
  ]);

  const services = await Service.create([
    { companyId: company._id, name: 'Custom Software Development', category: 'Engineering', price: toDecimal128(250000), unit: 'project', taxRate: 0, description: 'End-to-end product engineering' },
    { companyId: company._id, name: 'ERP Implementation', category: 'Consulting', price: toDecimal128(400000), unit: 'project', taxRate: 0 },
    { companyId: company._id, name: 'UI/UX Design', category: 'Design', price: toDecimal128(120000), unit: 'project', taxRate: 0 },
    { companyId: company._id, name: 'Monthly Support Retainer', category: 'Support', price: toDecimal128(45000), unit: 'month', taxRate: 0 },
  ]);

  console.log('Creating projects and tasks...');
  const projects = await Project.create([
    { companyId: company._id, name: 'Nexus Commerce Platform', code: 'PRJ-001', clientId: clientByName['Nexus Traders']._id, serviceId: services[0]._id, status: 'active', priority: 'high', budget: toDecimal128(1200000), startDate: daysAgo(90), endDate: daysAgo(-60), progress: 65, managerId: manager._id, members: [owner._id, manager._id] },
    { companyId: company._id, name: 'GreenLeaf ERP Rollout', code: 'PRJ-002', clientId: clientByName['GreenLeaf Foods']._id, serviceId: services[1]._id, status: 'active', priority: 'urgent', budget: toDecimal128(900000), startDate: daysAgo(60), endDate: daysAgo(-30), progress: 40, managerId: accountant._id, members: [accountant._id] },
    { companyId: company._id, name: 'Orbit Tracking Portal', code: 'PRJ-003', clientId: clientByName['Orbit Logistics']._id, serviceId: services[0]._id, status: 'planning', priority: 'medium', budget: toDecimal128(650000), startDate: daysAgo(-10), endDate: daysAgo(-120), progress: 5, managerId: manager._id },
    { companyId: company._id, name: 'Lumen Health Mobile App', code: 'PRJ-004', clientId: clientByName['Lumen Health']._id, serviceId: services[2]._id, status: 'completed', priority: 'high', budget: toDecimal128(480000), startDate: daysAgo(180), endDate: daysAgo(20), progress: 100, managerId: manager._id },
    { companyId: company._id, name: 'Vertex Brand Refresh', code: 'PRJ-005', clientId: clientByName['Vertex Realty']._id, serviceId: services[2]._id, status: 'on_hold', priority: 'low', budget: toDecimal128(200000), startDate: daysAgo(45), endDate: daysAgo(-45), progress: 25, managerId: owner._id },
    { companyId: company._id, name: 'Internal ERP Support', code: 'PRJ-006', clientId: clientByName['Nexus Traders']._id, serviceId: services[3]._id, status: 'active', priority: 'medium', budget: toDecimal128(540000), startDate: daysAgo(120), endDate: daysAgo(-240), progress: 50, managerId: accountant._id },
  ]);
  const projectByName = Object.fromEntries(projects.map((p) => [p.name, p]));

  await Task.create([
    { companyId: company._id, projectId: projectByName['Nexus Commerce Platform']._id, title: 'Finalize checkout module', status: 'in_progress', priority: 'high', assignedTo: manager._id, dueDate: daysAgo(-3), estimatedHours: 24, actualHours: 10 },
    { companyId: company._id, projectId: projectByName['GreenLeaf ERP Rollout']._id, title: 'Data migration mapping', status: 'todo', priority: 'urgent', assignedTo: accountant._id, dueDate: daysAgo(-1), estimatedHours: 40 },
    { companyId: company._id, projectId: projectByName['Orbit Tracking Portal']._id, title: 'Technical discovery workshop', status: 'todo', priority: 'medium', assignedTo: manager._id, dueDate: daysAgo(-7) },
    { companyId: company._id, projectId: projectByName['Nexus Commerce Platform']._id, title: 'Payment gateway integration', status: 'review', priority: 'high', assignedTo: owner._id, dueDate: daysAgo(-5), estimatedHours: 16 },
    { companyId: company._id, projectId: projectByName['Lumen Health Mobile App']._id, title: 'Release v1.0', status: 'done', priority: 'high', assignedTo: manager._id, completedAt: daysAgo(22) },
    { companyId: company._id, projectId: projectByName['Internal ERP Support']._id, title: 'Monthly accounting reconciliation', status: 'in_progress', priority: 'medium', assignedTo: accountant._id, dueDate: daysAgo(-10) },
  ]);

  await Milestone.create([
    { companyId: company._id, projectId: projectByName['Nexus Commerce Platform']._id, title: 'Phase 1 delivery', amount: toDecimal128(400000), dueDate: daysAgo(-15), status: 'pending' },
    { companyId: company._id, projectId: projectByName['GreenLeaf ERP Rollout']._id, title: 'Go-live', amount: toDecimal128(450000), dueDate: daysAgo(-45), status: 'pending' },
    { companyId: company._id, projectId: projectByName['Lumen Health Mobile App']._id, title: 'App store launch', amount: toDecimal128(480000), dueDate: daysAgo(20), status: 'completed', completedAt: daysAgo(20) },
  ]);

  console.log('Creating vendors...');
  const vendors = await Vendor.create([
    { companyId: company._id, name: 'TechMart Supplies', email: 'sales@techmart.com', phone: '+92 300 7770001', category: 'Equipment', status: 'active' },
    { companyId: company._id, name: 'CloudHost Pakistan', email: 'billing@cloudhost.pk', phone: '+92 300 7770002', category: 'Hosting', status: 'active' },
    { companyId: company._id, name: 'Prime Properties', email: 'accounts@primeprop.com', phone: '+92 300 7770003', category: 'Rent', status: 'active' },
    { companyId: company._id, name: 'AdWave Media', email: 'finance@adwave.com', phone: '+92 300 7770004', category: 'Marketing', status: 'active' },
  ]);
  const vendorByName = Object.fromEntries(vendors.map((v) => [v.name, v]));

  console.log('Creating invoices...');
  async function createInvoice({ clientName, items, status = 'sent', issueDaysAgo = 10, dueDaysFromNow = 20 }) {
    const totals = computeDocumentTotals(items, 0);
    const invoiceNumber = await nextNumber(company._id, 'invoice', 'INV');
    const invoice = await Invoice.create({
      companyId: company._id,
      invoiceNumber,
      clientId: clientByName[clientName]._id,
      issueDate: daysAgo(issueDaysAgo),
      dueDate: daysAgo(-dueDaysFromNow),
      items: totals.lines,
      subtotal: toDecimal128(totals.subtotal),
      taxTotal: toDecimal128(totals.taxTotal),
      discount: toDecimal128(totals.discount),
      total: toDecimal128(totals.total),
      amountPaid: toDecimal128(0),
      balance: toDecimal128(totals.total),
      status: 'draft',
      createdBy: owner._id,
    });
    if (status !== 'draft') {
      await postInvoice(invoice, owner._id);
    }
    return invoice;
  }

  async function receivePayment(invoice, amount, days = 5) {
    const amt = toDecimal(amount);
    const paymentNumber = await nextNumber(company._id, 'receipt', 'RCT');
    const payment = await Payment.create({
      companyId: company._id,
      paymentNumber,
      direction: 'incoming',
      invoiceId: invoice._id,
      clientId: invoice.clientId,
      amount: toDecimal128(amt),
      method: 'bank_transfer',
      accountId: bankAccount._id,
      date: daysAgo(days),
      status: 'completed',
      createdBy: owner._id,
    });
    await postPayment(payment, owner._id);
    const newPaid = toDecimal(invoice.amountPaid).plus(amt);
    const newBalance = toDecimal(invoice.total).minus(newPaid);
    invoice.amountPaid = toDecimal128(newPaid);
    invoice.balance = toDecimal128(newBalance.isNegative() ? 0 : newBalance);
    invoice.status = newBalance.lte(0) ? 'paid' : 'partial';
    await invoice.save();
    return payment;
  }

  const inv1 = await createInvoice({ clientName: 'Nexus Traders', items: [{ description: 'Custom software development - milestone 1', quantity: 1, rate: 350000, taxRate: 0 }], issueDaysAgo: 75, dueDaysFromNow: -45 });
  await receivePayment(inv1, 350000, 40);

  const inv2 = await createInvoice({ clientName: 'GreenLeaf Foods', items: [{ description: 'ERP implementation - phase 1', quantity: 1, rate: 300000, taxRate: 0 }], issueDaysAgo: 45, dueDaysFromNow: -10 });
  await receivePayment(inv2, 150000, 20);

  await createInvoice({ clientName: 'Orbit Logistics', items: [{ description: 'Tracking portal development', quantity: 1, rate: 250000, taxRate: 0 }], issueDaysAgo: 20, dueDaysFromNow: 10 });
  await createInvoice({ clientName: 'Lumen Health', items: [{ description: 'Mobile app design and development', quantity: 1, rate: 200000, taxRate: 0 }], issueDaysAgo: 10, dueDaysFromNow: 20 });
  await createInvoice({ clientName: 'Vertex Realty', items: [{ description: 'Brand refresh proposal', quantity: 1, rate: 150000, taxRate: 0 }], status: 'draft', issueDaysAgo: 2, dueDaysFromNow: 30 });

  console.log('Creating expenses...');
  async function createExpense({ vendorName, category, description, amount, days, payable = false, paid = true }) {
    const expenseNumber = await nextNumber(company._id, 'expense', 'EXP');
    const expense = await Expense.create({
      companyId: company._id,
      expenseNumber,
      vendorId: vendorName ? vendorByName[vendorName]._id : undefined,
      category,
      description,
      amount: toDecimal128(amount),
      taxAmount: toDecimal128(0),
      total: toDecimal128(amount),
      paymentMethod: 'bank_transfer',
      status: 'pending',
      date: daysAgo(days),
      isPayable: payable,
      createdBy: owner._id,
    });
    await postExpense(expense, owner._id, { payNow: paid });
    return expense;
  }

  await createExpense({ vendorName: 'Prime Properties', category: 'Rent', description: 'Office rent - current month', amount: 60000, days: 25, paid: true });
  await createExpense({ vendorName: 'AdWave Media', category: 'Marketing', description: 'Digital marketing campaign', amount: 35000, days: 18, paid: true });
  await createExpense({ vendorName: 'CloudHost Pakistan', category: 'Hosting', description: 'Cloud infrastructure', amount: 22000, days: 12, paid: true });
  await createExpense({ vendorName: 'TechMart Supplies', category: 'Equipment', description: 'Workstations and monitors', amount: 95000, days: 8, payable: true, paid: false });
  await createExpense({ vendorName: 'CloudHost Pakistan', category: 'Hosting', description: 'Previous month cloud services', amount: 20000, days: 40, paid: true });

  console.log('Creating payroll...');
  const month = now.getMonth() + 1;
  const year = now.getFullYear();
  let totalGross = toDecimal(0);
  let totalNet = toDecimal(0);
  const payrollItems = employees.map((emp) => {
    const base = toDecimal(emp.salary);
    totalGross = totalGross.plus(base);
    totalNet = totalNet.plus(base);
    return {
      employeeId: emp._id,
      employeeName: `${emp.firstName} ${emp.lastName}`,
      baseSalary: toDecimal128(base),
      allowances: toDecimal128(0),
      deductions: toDecimal128(0),
      tax: toDecimal128(0),
      netPay: toDecimal128(base),
    };
  });
  const payroll = await Payroll.create({
    companyId: company._id,
    payrollNumber: await nextNumber(company._id, 'payroll', 'PR'),
    month,
    year,
    periodStart: monthStart(0),
    periodEnd: new Date(year, month, 0),
    items: payrollItems,
    totalGross: toDecimal128(totalGross),
    totalDeductions: toDecimal128(0),
    totalNet: toDecimal128(totalNet),
    status: 'draft',
    processedBy: owner._id,
  });
  await postPayroll(payroll, owner._id);

  console.log('Creating assets, inventory, documents...');
  await Asset.create([
    { companyId: company._id, name: 'MacBook Pro 16"', code: 'AST-001', category: 'IT Equipment', purchaseDate: daysAgo(250), purchaseCost: toDecimal128(650000), salvageValue: toDecimal128(50000), usefulLifeYears: 4, currentValue: toDecimal128(520000), status: 'active', location: 'Head Office', assignedTo: 'Fazeel Qasmi' },
    { companyId: company._id, name: 'Office Furniture Set', code: 'AST-002', category: 'Furniture', purchaseDate: daysAgo(340), purchaseCost: toDecimal128(300000), salvageValue: toDecimal128(20000), usefulLifeYears: 8, currentValue: toDecimal128(270000), status: 'active', location: 'Head Office' },
    { companyId: company._id, name: 'Dell PowerEdge Server', code: 'AST-003', category: 'IT Equipment', purchaseDate: daysAgo(150), purchaseCost: toDecimal128(480000), salvageValue: toDecimal128(40000), usefulLifeYears: 5, currentValue: toDecimal128(420000), status: 'maintenance', location: 'Server Room' },
  ]);

  await Inventory.create([
    { companyId: company._id, name: 'Laptop Charger 96W', sku: 'INV-1001', category: 'Accessories', quantity: 24, unit: 'pcs', unitCost: toDecimal128(6500), unitPrice: toDecimal128(9000), reorderLevel: 10, location: 'Store A' },
    { companyId: company._id, name: 'Wireless Mouse', sku: 'INV-1002', category: 'Accessories', quantity: 8, unit: 'pcs', unitCost: toDecimal128(2500), unitPrice: toDecimal128(3800), reorderLevel: 15, location: 'Store A' },
    { companyId: company._id, name: 'USB-C Hub', sku: 'INV-1003', category: 'Accessories', quantity: 40, unit: 'pcs', unitCost: toDecimal128(4200), unitPrice: toDecimal128(6500), reorderLevel: 10, location: 'Store B' },
  ]);

  await Document.create([
    { companyId: company._id, name: 'Company Registration Certificate', type: 'legal', relatedModel: 'Company', relatedId: company._id, uploadedBy: owner._id, tags: ['legal', 'registration'] },
    { companyId: company._id, name: 'Partnership Deed', type: 'legal', relatedModel: 'Company', relatedId: company._id, uploadedBy: owner._id, tags: ['partnership'] },
    { companyId: company._id, name: 'Nexus Contract', type: 'contract', relatedModel: 'Client', relatedId: clientByName['Nexus Traders']._id, uploadedBy: manager._id, tags: ['contract'] },
  ]);

  console.log('Creating notifications and activity...');
  await Notification.create([
    { companyId: company._id, userId: owner._id, title: 'Welcome to your ERP', message: 'Your company workspace has been configured successfully.', type: 'success', module: 'dashboard' },
    { companyId: company._id, userId: owner._id, title: 'Invoice overdue', message: 'Invoice for GreenLeaf Foods has an outstanding balance.', type: 'warning', module: 'invoices' },
    { companyId: company._id, userId: null, title: 'Payroll processed', message: `Payroll for ${month}/${year} has been approved.`, type: 'info', module: 'payroll' },
  ]);

  await models.ActivityLog.create([
    { companyId: company._id, userId: owner._id, userName: owner.name, action: 'seed', module: 'system', description: 'Demo dataset generated' },
    { companyId: company._id, userId: owner._id, userName: owner.name, action: 'create', module: 'invoices', description: 'Created initial invoices' },
    { companyId: company._id, userId: accountant._id, userName: accountant.name, action: 'post', module: 'accounting', description: 'Posted payroll journal entry' },
  ]);

  console.log('Working...');
  await new Promise((r) => setTimeout(r, 50));

  const invoices = await Invoice.find({ companyId: company._id });
  const pnl = await require('./services/accountingService').getProfitAndLoss(company._id, {
    startDate: monthStart(-12),
    endDate: now,
  });
  const bs = await require('./services/accountingService').getBalanceSheet(company._id);
  const tb = await require('./services/accountingService').getTrialBalance(company._id);

  console.log('\n========================================');
  console.log('Seed complete');
  console.log('========================================');
  console.log(`Company:   ${company.name}`);
  console.log('Login:     admin@12thway.com / Admin@123');
  console.log('Roles:     accountant@12thway.com / Accountant@123');
  console.log('           manager@12thway.com / Manager@123');
  console.log('----------------------------------------');
  console.log(`Invoices:  ${invoices.length}`);
  console.log(`Partners:  ${partners.length}`);
  console.log(`Employees: ${employees.length}`);
  console.log(`Revenue:   ${pnl.totalRevenue}`);
  console.log(`Expenses:  ${pnl.totalExpenses}`);
  console.log(`Net Profit:${pnl.netProfit}`);
  console.log(`Assets:    ${bs.totalAssets}`);
  console.log(`Trial TB balanced: ${tb.balanced}`);
  console.log('========================================\n');

  await mongoose.connection.close();
  process.exit(0);
}

seed().catch(async (err) => {
  console.error('Seed failed:', err);
  try {
    await mongoose.connection.close();
  } catch (e) {
    /* noop */
  }
  process.exit(1);
});


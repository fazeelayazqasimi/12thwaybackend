const { Company, Role, User, Setting, Account, CompanyReserve } = require('../models');
const { defaultRoles } = require('../config/defaultRoles');
const { normalizeFeatures } = require('../config/features');
const { ensureSystemAccounts, getDefaultAccount } = require('./accountingService');
const { withTransaction } = require('../utils/withTransaction');
const { toDecimal128 } = require('../utils/money');
const ApiError = require('../utils/ApiError');
const { normalizeDocumentConfig } = require('../utils/documentCustomFields');
const { normalizeSidebarLayout } = require('../utils/sidebarLayout');

function slugify(text) {
  return String(text)
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

function normalizeValidUntil(input) {
  if (!input) return null;
  if (input instanceof Date) return new Date(input);
  if (typeof input === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(input.trim())) {
    const [y, m, d] = input.trim().split('-').map(Number);
    return new Date(Date.UTC(y, m - 1, d, 23, 59, 59, 999));
  }
  const dt = new Date(input);
  if (Number.isNaN(dt.getTime())) return null;
  return dt;
}

async function provisionCompany({
  companyName,
  ownerName,
  ownerEmail,
  ownerPassword,
  validUntil,
  currency = 'PKR',
  phone,
  website,
  legalName,
  address,
  features,
  industryType,
  documentConfig,
  sidebarLayout,
}) {
  if (!companyName?.trim()) throw ApiError.badRequest('Company name is required');
  if (!ownerName?.trim()) throw ApiError.badRequest('Owner name is required');
  if (!ownerEmail?.trim()) throw ApiError.badRequest('Owner email is required');
  if (!ownerPassword || String(ownerPassword).length < 6) throw ApiError.badRequest('Owner password must be at least 6 characters');

  const email = String(ownerEmail).toLowerCase().trim();
  const existing = await User.findOne({ email });
  if (existing) throw ApiError.conflict('A user with this email already exists');

  let baseSlug = slugify(companyName) || 'company';
  let slug = baseSlug;
  let counter = 1;
  while (await Company.exists({ slug })) slug = `${baseSlug}-${counter++}`;

  const validUntilDate = normalizeValidUntil(validUntil);
  if (!validUntilDate) throw ApiError.badRequest('validUntil is required');

  return withTransaction(async (session) => {
    const opts = session ? { session, ordered: true } : { ordered: true };
    const normalizedIndustry = industryType || 'Other';
    const [company] = await Company.create(
      [
        {
          name: companyName.trim(),
          legalName: (legalName || companyName).trim(),
          slug,
          email,
          phone,
          website,
          address,
          currency: String(currency || 'PKR').toUpperCase(),
          industryType: normalizedIndustry,
          status: 'active',
          isActive: true,
          validUntil: validUntilDate,
          activatedAt: new Date(),
          features: normalizeFeatures(features),
          settings: {
            documentConfig: normalizeDocumentConfig(documentConfig, normalizedIndustry),
            sidebarLayout: normalizeSidebarLayout(sidebarLayout),
          },
        },
      ],
      opts
    );

    const roles = await Role.create(
      defaultRoles().map((r) => ({ ...r, companyId: company._id })),
      opts
    );
    const ownerRole = roles.find((r) => r.name === 'Owner');

    const [user] = await User.create(
      [
        {
          companyId: company._id,
          name: ownerName.trim(),
          email,
          password: ownerPassword,
          roleId: ownerRole._id,
          isOwner: true,
          designation: 'Owner',
          status: 'active',
        },
      ],
      opts
    );

    company.ownerId = user._id;
    await company.save(session ? { session } : {});

    await ensureSystemAccounts(company._id, session);
    const cash = await getDefaultAccount(company._id, '1000', session);
    const bank = await getDefaultAccount(company._id, '1010', session);
    await Account.create(
      [
        { companyId: company._id, name: 'Cash on Hand', type: 'cash', chartOfAccountId: cash._id, isDefault: true, openingBalance: toDecimal128(0), currentBalance: toDecimal128(0) },
        { companyId: company._id, name: 'Main Bank Account', type: 'bank', chartOfAccountId: bank._id, openingBalance: toDecimal128(0), currentBalance: toDecimal128(0) },
      ],
      opts
    );
    await CompanyReserve.create([{ companyId: company._id, name: 'General Reserve', type: 'general', reservePercentage: 40, balance: toDecimal128(0) }], opts);
    await Setting.create(
      [
        { companyId: company._id, key: 'reserve.percentage', value: 40, group: 'partnership' },
        { companyId: company._id, key: 'distribution.percentage', value: 60, group: 'partnership' },
        { companyId: company._id, key: 'partner.profit.percentage', value: 15, group: 'partnership' },
        { companyId: company._id, key: 'currency', value: String(currency || 'PKR').toUpperCase(), group: 'general' },
      ],
      opts
    );

    const freshUser = await User.findById(user._id).populate('roleId').session(session || null);
    return { company, owner: freshUser };
  });
}

module.exports = { provisionCompany, slugify, normalizeValidUntil };

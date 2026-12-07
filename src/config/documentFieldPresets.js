const INDUSTRY_TYPES = [
  'Food',
  'Clothing/Fashion',
  'Software House',
  'Digital Marketing',
  'Construction',
  'Manufacturing',
  'Medical/Pharmacy',
  'Education',
  'Logistics',
  'Real Estate',
  'Steel Mills',
  'Other',
];

const FIELD_TYPES = ['text', 'number', 'date', 'dropdown', 'checkbox', 'yesno', 'currency'];

const f = (overrides) => ({
  id: overrides.key,
  key: overrides.key,
  label: overrides.label,
  type: overrides.type || 'text',
  required: Boolean(overrides.required),
  enabled: overrides.enabled !== false,
  showInForm: overrides.showInForm !== false,
  showInPdf: overrides.showInPdf !== false,
  options: Array.isArray(overrides.options) ? overrides.options : [],
  defaultValue: overrides.defaultValue ?? '',
  order: overrides.order ?? 0,
  width: overrides.width || 'half',
});

const commonFields = () => [
  f({ key: 'referenceNumber', label: 'Reference Number', type: 'text', order: 10 }),
  f({ key: 'truckNumber', label: 'Truck Number', type: 'text', order: 20 }),
  f({ key: 'transportCharges', label: 'Transport Charges', type: 'currency', order: 30 }),
  f({ key: 'otherCharges', label: 'Other Charges', type: 'currency', order: 40 }),
  f({ key: 'taxApplicable', label: 'Tax Applicable', type: 'yesno', order: 50, defaultValue: 'no' }),
  f({ key: 'paymentTerms', label: 'Payment Terms', type: 'text', order: 60 }),
  f({ key: 'paymentDueDate', label: 'Payment Due Date', type: 'date', order: 70 }),
  f({ key: 'advancePayment', label: 'Advance Payment', type: 'currency', order: 80 }),
];

const steelExtras = () => [
  f({ key: 'steelGrade', label: 'Steel Grade', type: 'text', order: 11 }),
  f({ key: 'materialType', label: 'Material Type', type: 'text', order: 12 }),
  f({ key: 'weight', label: 'Weight (KG/MT)', type: 'text', order: 13 }),
  f({ key: 'batchNumber', label: 'Batch Number', type: 'text', order: 14 }),
];

function mergeByKey(base, extras) {
  const map = new Map();
  [...base, ...extras].forEach((item) => { if (item && item.key) map.set(item.key, { ...item }); });
  return Array.from(map.values()).sort((a, b) => (a.order ?? 0) - (b.order ?? 0) || a.label.localeCompare(b.label));
}

function defaultFieldsForIndustry(industryType) {
  const base = commonFields();
  switch (industryType) {
    case 'Steel Mills':
      return mergeByKey(base, steelExtras());
    case 'Logistics':
      return mergeByKey(base, [f({ key: 'driverName', label: 'Driver Name', type: 'text', order: 15 }), f({ key: 'vehicleNumber', label: 'Vehicle Number', type: 'text', order: 16 })]);
    case 'Construction':
      return mergeByKey(base, [f({ key: 'siteName', label: 'Site Name', type: 'text', order: 15 }), f({ key: 'poReference', label: 'PO Reference', type: 'text', order: 16 })]);
    case 'Manufacturing':
      return mergeByKey(base, [f({ key: 'batchNumber', label: 'Batch Number', type: 'text', order: 14 }), f({ key: 'productionDate', label: 'Production Date', type: 'date', order: 15 })]);
    case 'Medical/Pharmacy':
      return mergeByKey(base, [f({ key: 'batchNumber', label: 'Batch Number', type: 'text', order: 14 }), f({ key: 'expiryDate', label: 'Expiry Date', type: 'date', order: 15 })]);
    case 'Food':
      return mergeByKey(base, [f({ key: 'batchNumber', label: 'Batch Number', type: 'text', order: 14 }), f({ key: 'expiryDate', label: 'Expiry Date', type: 'date', order: 15 })]);
    case 'Real Estate':
      return mergeByKey(base, [f({ key: 'propertyRef', label: 'Property Reference', type: 'text', order: 15 }), f({ key: 'unitNumber', label: 'Unit Number', type: 'text', order: 16 })]);
    case 'Software House':
    case 'Digital Marketing':
      return mergeByKey(base, [f({ key: 'projectName', label: 'Project Name', type: 'text', order: 15 }), f({ key: 'billingPeriod', label: 'Billing Period', type: 'text', order: 16 })]);
    default:
      return base;
  }
}

function defaultDocumentConfig(industryType = 'Other') {
  const safeIndustry = INDUSTRY_TYPES.includes(industryType) ? industryType : 'Other';
  const fields = defaultFieldsForIndustry(safeIndustry).map((x, i) => ({ ...x, order: (i + 1) * 10 }));
  return {
    industryType: safeIndustry,
    invoice: { fields: fields.map((x) => ({ ...x })) },
    purchaseOrder: { fields: fields.map((x) => ({ ...x })) },
  };
}

module.exports = { INDUSTRY_TYPES, FIELD_TYPES, defaultDocumentConfig, defaultFieldsForIndustry };

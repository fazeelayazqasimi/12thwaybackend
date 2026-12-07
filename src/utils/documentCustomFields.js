const { FIELD_TYPES, INDUSTRY_TYPES, defaultDocumentConfig } = require('../config/documentFieldPresets');

function slugKey(value, fallback = 'field') {
  const base = String(value || '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');
  return base || fallback;
}

function normalizeField(raw, index = 0) {
  if (!raw || typeof raw !== 'object') return null;
  const label = String(raw.label || '').trim();
  const key = slugKey(raw.key || label || `field_${index + 1}`);
  if (!label && !raw.key) return null;
  const type = FIELD_TYPES.includes(raw.type) ? raw.type : 'text';
  const options = Array.isArray(raw.options)
    ? raw.options.map((o) => (typeof o === 'string' ? o : o?.label || o?.value || '')).map((s) => String(s).trim()).filter(Boolean)
    : [];
  return {
    id: String(raw.id || key || `f_${index + 1}`),
    key,
    label: label || key,
    type,
    required: Boolean(raw.required),
    enabled: raw.enabled !== false,
    showInForm: raw.showInForm !== false,
    showInPdf: raw.showInPdf !== false,
    options: type === 'dropdown' ? options : [],
    defaultValue: raw.defaultValue ?? '',
    order: Number.isFinite(Number(raw.order)) ? Number(raw.order) : (index + 1) * 10,
    width: raw.width === 'full' ? 'full' : 'half',
  };
}

function normalizeFieldList(list) {
  const arr = Array.isArray(list) ? list : [];
  const seen = new Set();
  const out = [];
  arr.forEach((raw, i) => {
    const field = normalizeField(raw, i);
    if (!field) return;
    let key = field.key;
    let n = 2;
    while (seen.has(key)) { key = `${field.key}_${n++}`; }
    field.key = key;
    field.id = field.id || key;
    seen.add(key);
    out.push(field);
  });
  return out.sort((a, b) => (a.order ?? 0) - (b.order ?? 0)).map((f, i) => ({ ...f, order: (i + 1) * 10 }));
}

function normalizeDocumentConfig(input, industryType) {
  const industry = INDUSTRY_TYPES.includes(industryType)
    ? industryType
    : (INDUSTRY_TYPES.includes(input?.industryType) ? input.industryType : 'Other');
  const defaults = defaultDocumentConfig(industry);
  const src = input && typeof input === 'object' ? input : {};
  const hasInvoice = src.invoice && typeof src.invoice === 'object' && Array.isArray(src.invoice.fields);
  const hasPO = src.purchaseOrder && typeof src.purchaseOrder === 'object' && Array.isArray(src.purchaseOrder.fields);
  return {
    industryType: industry,
    invoice: { fields: hasInvoice ? normalizeFieldList(src.invoice.fields) : defaults.invoice.fields },
    purchaseOrder: { fields: hasPO ? normalizeFieldList(src.purchaseOrder.fields) : defaults.purchaseOrder.fields },
  };
}

function coerceValue(field, value) {
  if (value === undefined) return undefined;
  if (value === null || value === '') return '';
  switch (field.type) {
    case 'number':
    case 'currency': {
      const n = Number(value);
      return Number.isFinite(n) ? n : NaN;
    }
    case 'checkbox':
      return Boolean(value === true || value === 'true' || value === 1 || value === '1' || value === 'on');
    case 'yesno': {
      const v = String(value).toLowerCase();
      if (['yes', 'true', '1', 'y'].includes(v)) return 'yes';
      if (['no', 'false', '0', 'n'].includes(v)) return 'no';
      return '';
    }
    case 'date': {
      const d = new Date(value);
      return Number.isNaN(d.getTime()) ? '' : d.toISOString().slice(0, 10);
    }
    case 'dropdown': {
      const s = String(value);
      if (field.options && field.options.length && !field.options.includes(s)) return '';
      return s;
    }
    default:
      return String(value);
  }
}

function sanitizeCustomFields(configForDoc, raw, { forForm = true } = {}) {
  const fields = Array.isArray(configForDoc?.fields) ? configForDoc.fields : [];
  const src = raw && typeof raw === 'object' ? raw : {};
  const out = {};
  const errors = [];
  for (const field of fields) {
    if (!field.enabled) continue;
    if (forForm && !field.showInForm) continue;
    const has = Object.prototype.hasOwnProperty.call(src, field.key);
    let value = has ? coerceValue(field, src[field.key]) : (field.defaultValue ?? '');
    if ((value === undefined || value === '') && field.defaultValue !== '' && field.defaultValue !== undefined) {
      value = coerceValue(field, field.defaultValue);
    }
    if (field.type === 'checkbox' && (value === '' || value === undefined)) value = false;
    if (field.required) {
      const empty = value === '' || value === null || value === undefined || (typeof value === 'number' && Number.isNaN(value));
      if (empty) errors.push(`${field.label} is required`);
    }
    if ((field.type === 'number' || field.type === 'currency') && typeof value === 'number' && Number.isNaN(value)) {
      errors.push(`${field.label} must be a valid number`);
      value = '';
    }
    if (value !== undefined) out[field.key] = value;
  }
  return { value: out, errors };
}

function getDocConfig(company, docType) {
  const cfg = company?.settings?.documentConfig || company?.documentConfig;
  if (cfg && cfg[docType] && Array.isArray(cfg[docType].fields)) return cfg[docType];
  const industry = company?.industryType || cfg?.industryType || 'Other';
  return defaultDocumentConfig(industry)[docType];
}

module.exports = {
  slugKey,
  normalizeField,
  normalizeFieldList,
  normalizeDocumentConfig,
  sanitizeCustomFields,
  getDocConfig,
};

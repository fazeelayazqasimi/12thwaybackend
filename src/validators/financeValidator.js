const { body, param } = require('express-validator');

const idParam = param('id').isMongoId().withMessage('Invalid id');

const journalValidator = [
  body('description').trim().notEmpty().withMessage('Description is required'),
  body('lines').isArray({ min: 2 }).withMessage('At least two journal lines are required'),
  body('lines.*.accountId').isMongoId().withMessage('Each line requires a valid accountId'),
  body('lines.*.debit').optional({ nullable: true }).isNumeric().withMessage('Debit must be numeric'),
  body('lines.*.credit').optional({ nullable: true }).isNumeric().withMessage('Credit must be numeric'),
  body('date').optional().isISO8601().withMessage('Invalid date'),
];

const invoiceValidator = [
  body('clientId').optional({ nullable: true, checkFalsy: true }).isMongoId().withMessage('A valid client is required'),
  body('vendorId').optional({ nullable: true, checkFalsy: true }).isMongoId().withMessage('A valid vendor is required'),
  body().custom((_, { req }) => {
    if (!req.body.clientId && !req.body.vendorId) throw new Error('Client or vendor is required');
    return true;
  }),
  body('items').optional().isArray(),
  body('items.*.description').optional().trim().notEmpty().withMessage('Item description is required'),
  body('items.*.quantity').optional().isNumeric(),
  body('items.*.rate').optional().isNumeric(),
  body('items.*.taxRate').optional().isNumeric(),
  body('discount').optional().isNumeric(),
  body('customFields').optional().isObject(),
];

const quotationValidator = [
  body('items').optional().isArray(),
  body('items.*.description').optional().trim().notEmpty().withMessage('Item description is required'),
  body('discount').optional().isNumeric(),
];

const paymentValidator = [
  body('amount').isNumeric().withMessage('Amount is required').custom((v) => Number(v) > 0).withMessage('Amount must be positive'),
  body('direction').optional().isIn(['incoming', 'outgoing']),
  body('method').optional().isString(),
];

const expenseValidator = [
  body('description').trim().notEmpty().withMessage('Description is required'),
  body('amount').isNumeric().withMessage('Amount is required'),
];

const distributionValidator = [
  body('periodStart').isISO8601().withMessage('Period start is required'),
  body('periodEnd').isISO8601().withMessage('Period end is required'),
];

const capitalValidator = [
  body('partnerId').isMongoId().withMessage('Partner is required'),
  body('amount').isNumeric().custom((v) => Number(v) > 0).withMessage('Amount must be positive'),
];

module.exports = {
  idParam,
  journalValidator,
  invoiceValidator,
  quotationValidator,
  paymentValidator,
  expenseValidator,
  distributionValidator,
  capitalValidator,
};

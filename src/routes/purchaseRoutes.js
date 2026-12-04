const express = require('express');
const router = express.Router();

const purchaseController = require('../controllers/purchaseController');
const { authorize } = require('../middleware/auth');
const validate = require('../middleware/validate');
const { idParam } = require('../validators/financeValidator');

router.get('/purchases/summary', authorize('purchases:read'), purchaseController.summary);
router.get('/purchases', authorize('purchases:read'), purchaseController.list);
router.post('/purchases', authorize('purchases:create'), purchaseController.create);
router.get('/purchases/:id', authorize('purchases:read'), idParam, validate, purchaseController.getOne);
router.put('/purchases/:id', authorize('purchases:update'), idParam, validate, purchaseController.update);
router.delete('/purchases/:id', authorize('purchases:delete'), idParam, validate, purchaseController.remove);
router.post('/purchases/:id/receive', authorize('purchases:update'), idParam, validate, purchaseController.receive);
router.post('/purchases/:id/cancel', authorize('purchases:update'), idParam, validate, purchaseController.cancel);

module.exports = router;

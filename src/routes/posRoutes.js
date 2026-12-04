const express = require('express');
const router = express.Router();

const posController = require('../controllers/posController');
const { authorize } = require('../middleware/auth');

router.get('/pos/products', authorize('pos:read'), posController.products);
router.get('/pos/summary', authorize('pos:read'), posController.summary);
router.post('/pos/checkout', authorize('pos:create'), posController.checkout);

module.exports = router;

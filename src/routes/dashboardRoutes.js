const express = require('express');
const router = express.Router();
const dashboardController = require('../controllers/dashboardController');
const { authorize } = require('../middleware/auth');

router.get('/stats', authorize('dashboard:read'), dashboardController.stats);

module.exports = router;

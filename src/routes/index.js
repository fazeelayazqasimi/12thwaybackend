const express = require('express');
const router = express.Router();
const { authenticate } = require('../middleware/auth');
const { scopeToCompany } = require('../middleware/company');

const authRoutes = require('./authRoutes');
const platformRoutes = require('./platformRoutes');
const dashboardRoutes = require('./dashboardRoutes');
const userRoutes = require('./userRoutes');
const businessRoutes = require('./businessRoutes');
const resourceRoutes = require('./resourceRoutes');
const financeRoutes = require('./financeRoutes');
const purchaseRoutes = require('./purchaseRoutes');
const posRoutes = require('./posRoutes');
const companyRoutes = require('./companyRoutes');

router.get('/health', (req, res) => {
  res.json({ success: true, status: 'ok', timestamp: new Date().toISOString() });
});

router.use('/auth', authRoutes);
router.use('/platform', platformRoutes);

router.use(authenticate);
router.use(scopeToCompany);

router.use('/dashboard', dashboardRoutes);
router.use('/', userRoutes);
router.use('/', businessRoutes);
router.use('/', resourceRoutes);
router.use('/', financeRoutes);
router.use('/', purchaseRoutes);
router.use('/', posRoutes);
router.use('/', companyRoutes);

module.exports = router;

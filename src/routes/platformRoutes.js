const express = require('express');
const rateLimit = require('express-rate-limit');
const platformAuthController = require('../controllers/platformAuthController');
const platformCompanyController = require('../controllers/platformCompanyController');
const { authenticatePlatform, requireSuperAdmin } = require('../middleware/platformAuth');
const validate = require('../middleware/validate');
const { idParam } = require('../validators/financeValidator');

const router = express.Router();
const limiter = rateLimit({ windowMs: 15 * 60 * 1000, max: 50, standardHeaders: true, legacyHeaders: false, message: { success: false, message: 'Too many attempts, please try again later.' } });

router.post('/auth/login', limiter, platformAuthController.login);
router.use(authenticatePlatform, requireSuperAdmin);
router.get('/auth/me', platformAuthController.me);
router.patch('/auth/change-password', platformAuthController.changePassword);

router.get('/companies', platformCompanyController.list);
router.post('/companies', platformCompanyController.create);
router.get('/companies/:id', idParam, validate, platformCompanyController.getOne);
router.patch('/companies/:id', idParam, validate, platformCompanyController.update);
router.post('/companies/:id/activate', idParam, validate, platformCompanyController.activate);
router.post('/companies/:id/suspend', idParam, validate, platformCompanyController.suspend);

module.exports = router;
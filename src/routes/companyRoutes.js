const express = require('express');
const router = express.Router();
const companyController = require('../controllers/companyController');
const settingController = require('../controllers/settingController');
const notificationController = require('../controllers/notificationController');
const activityController = require('../controllers/activityController');
const { authorize } = require('../middleware/auth');
const validate = require('../middleware/validate');
const { idParam } = require('../validators/financeValidator');

router.get('/company', companyController.get);
router.get('/company/overview', companyController.overview);
router.put('/company', authorize('companies:update'), companyController.update);

router.get('/settings', authorize('settings:read'), settingController.list);
router.post('/settings', authorize('settings:update'), settingController.upsert);
router.put('/settings', authorize('settings:update'), settingController.upsertMany);
router.delete('/settings/:id', authorize('settings:update'), idParam, validate, settingController.remove);

router.get('/notifications', notificationController.list);
router.post('/notifications', notificationController.create);
router.post('/notifications/read-all', notificationController.markAllRead);
router.patch('/notifications/:id/read', idParam, validate, notificationController.markRead);
router.delete('/notifications/:id', idParam, validate, notificationController.remove);

router.get('/activity-logs', authorize('activityLogs:read'), activityController.list);

module.exports = router;

const express = require('express');
const router = express.Router();
const userController = require('../controllers/userController');
const roleController = require('../controllers/roleController');
const { authorize } = require('../middleware/auth');
const validate = require('../middleware/validate');
const { idParam } = require('../validators/financeValidator');

router.get('/users', authorize('users:read'), userController.list);
router.get('/users/:id', authorize('users:read'), idParam, validate, userController.getOne);
router.post('/users', authorize('users:create'), userController.create);
router.post('/users/bulk-delete', authorize('users:delete'), userController.bulkRemove);
router.put('/users/:id', authorize('users:update'), idParam, validate, userController.update);
router.delete('/users/:id', authorize('users:delete'), idParam, validate, userController.remove);

router.get('/roles', authorize('roles:read'), roleController.list);
router.get('/roles/:id', authorize('roles:read'), idParam, validate, roleController.getOne);
router.post('/roles', authorize('roles:create'), roleController.create);
router.put('/roles/:id', authorize('roles:update'), idParam, validate, roleController.update);
router.delete('/roles/:id', authorize('roles:delete'), idParam, validate, roleController.remove);
router.get('/permissions', authorize('roles:read'), roleController.permissions);

module.exports = router;

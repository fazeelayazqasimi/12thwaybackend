const express = require('express');
const {
  partnerController,
  investorController,
  assetController,
  inventoryController,
  itemTypeController,
  documentController,
  employeeController,
  attendanceController,
  accountController,
  companyReserveController,
} = require('../controllers/resourceControllers');
const { authorize } = require('../middleware/auth');
const validate = require('../middleware/validate');
const { idParam } = require('../validators/financeValidator');

const router = express.Router();

function mount(path, controller, module) {
  router.get(path, authorize(`${module}:read`), controller.list);
  router.post(path, authorize(`${module}:create`), controller.create);
  router.post(`${path}/bulk-delete`, authorize(`${module}:delete`), controller.bulkRemove);
  router.get(`${path}/:id`, authorize(`${module}:read`), idParam, validate, controller.getOne);
  router.put(`${path}/:id`, authorize(`${module}:update`), idParam, validate, controller.update);
  router.delete(`${path}/:id`, authorize(`${module}:delete`), idParam, validate, controller.remove);
}

mount('/partners', partnerController, 'partners');
mount('/investors', investorController, 'investors');
mount('/assets', assetController, 'assets');
mount('/inventory', inventoryController, 'inventory');
mount('/item-types', itemTypeController, 'inventory');
mount('/documents', documentController, 'documents');
router.get('/employees/summary', authorize('employees:read'), employeeController.summary);
mount('/employees', employeeController, 'employees');
router.get('/attendance/summary', authorize('employees:read'), attendanceController.summary);
mount('/attendance', attendanceController, 'employees');
mount('/accounts', accountController, 'accounts');
mount('/reserves', companyReserveController, 'reserves');

module.exports = router;

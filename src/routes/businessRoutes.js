const express = require('express');
const {
  clientController,
  serviceController,
  projectController,
  taskController,
  milestoneController,
  vendorController,
} = require('../controllers/resourceControllers');
const leadController = require('../controllers/leadController');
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

mount('/clients', clientController, 'clients');
mount('/services', serviceController, 'services');
mount('/projects', projectController, 'projects');
mount('/tasks', taskController, 'tasks');
mount('/milestones', milestoneController, 'milestones');
mount('/vendors', vendorController, 'vendors');

mount('/leads', leadController, 'leads');
router.post('/leads/:id/convert', authorize('leads:update'), idParam, validate, leadController.convert);

module.exports = router;

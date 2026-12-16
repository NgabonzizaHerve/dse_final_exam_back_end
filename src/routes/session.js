const router = require('express').Router();
const controller = require('../controllers/session.controller');
const authenticate = require('../middleware/authenticate');
const requireRole = require('../middleware/requireRole');
const validate = require('../middleware/validate');
const { entrySchema, sessionQuerySchema, idParamSchema } = require('../validators/session');

router.use(authenticate);
router.post('/', requireRole('OWNER', 'MANAGER', 'ATTENDANT'), validate(entrySchema), controller.create);
router.get('/', validate(sessionQuerySchema, 'query'), controller.list);
router.get('/:id', validate(idParamSchema, 'params'), controller.get);
router.post('/:id/checkout',
  requireRole('OWNER', 'MANAGER', 'CASHIER'),
  validate(idParamSchema, 'params'),
  controller.checkout);
module.exports = router;

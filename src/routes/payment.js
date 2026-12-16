const router = require('express').Router();
const controller = require('../controllers/payment.controller');
const authenticate = require('../middleware/authenticate');
const requireRole = require('../middleware/requireRole');
const validate = require('../middleware/validate');
const { createPaymentSchema, paymentIdSchema, simulateSchema, voidSchema, paymentQuerySchema } = require('../validators/payment');

router.use(authenticate);
router.post('/', requireRole('OWNER', 'MANAGER', 'CASHIER'), validate(createPaymentSchema), controller.create);
router.post('/:id/simulate-mobile-money',
  requireRole('OWNER', 'MANAGER', 'CASHIER'),
  validate(paymentIdSchema, 'params'),
  validate(simulateSchema),
  controller.simulate);
router.post('/:id/void',
  requireRole('OWNER', 'MANAGER'),
  validate(paymentIdSchema, 'params'),
  validate(voidSchema),
  controller.void);
router.get('/', requireRole('OWNER', 'MANAGER', 'CASHIER'), validate(paymentQuerySchema, 'query'), controller.list);
router.get('/:id/receipt',
  validate(paymentIdSchema, 'params'),
  controller.receipt);
module.exports = router;

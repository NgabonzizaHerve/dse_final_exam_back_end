const router = require('express').Router();
const controller = require('../controllers/facility.controller');
const pricingController = require('../controllers/pricing.controller');
const authenticate = require('../middleware/authenticate');
const validate = require('../middleware/validate');
const { facilityParamsSchema, slotQuerySchema, pricingQuerySchema } = require('../validators/facility');

router.use(authenticate);
router.get('/', controller.list);
router.get('/:facilityId/slots',
  validate(facilityParamsSchema, 'params'),
  validate(slotQuerySchema, 'query'),
  controller.slots);
module.exports = router;

const router = require('express').Router();
const controller = require('../controllers/pricing.controller');
const authenticate = require('../middleware/authenticate');
const validate = require('../middleware/validate');
const { pricingQuerySchema } = require('../validators/facility');

router.use(authenticate);
router.get('/', validate(pricingQuerySchema, 'query'), controller.list);
module.exports = router;

const router = require('express').Router();
const controller = require('../controllers/report.controller');
const authenticate = require('../middleware/authenticate');
const validate = require('../middleware/validate');
const { dashboardSchema } = require('../validators/report');

router.use(authenticate);
router.get('/summary', validate(dashboardSchema, 'query'), controller.dashboard);
module.exports = router;

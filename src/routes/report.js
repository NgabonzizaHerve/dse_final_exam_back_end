const router = require('express').Router();
const controller = require('../controllers/report.controller');
const authenticate = require('../middleware/authenticate');
const requireRole = require('../middleware/requireRole');
const validate = require('../middleware/validate');
const { dashboardSchema } = require('../validators/report');
const { reportSessionQuerySchema } = require('../validators/session');
const { reportQuerySchema } = require('../validators/payment');

router.use(authenticate);
router.get('/dashboard', validate(dashboardSchema, 'query'), controller.dashboard);
router.get('/sessions', requireRole('OWNER', 'MANAGER', 'CASHIER'), validate(reportSessionQuerySchema, 'query'), controller.sessions);
router.get('/revenue', requireRole('OWNER', 'MANAGER', 'CASHIER'), validate(reportQuerySchema, 'query'), controller.revenue);
module.exports = router;

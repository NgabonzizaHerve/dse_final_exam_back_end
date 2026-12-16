const router = require('express').Router();
const controller = require('../controllers/audit.controller');
const authenticate = require('../middleware/authenticate');
const requireRole = require('../middleware/requireRole');
const validate = require('../middleware/validate');
const { auditQuerySchema } = require('../validators/report');

router.use(authenticate);
router.get('/', requireRole('OWNER', 'MANAGER'), validate(auditQuerySchema, 'query'), controller.list);
module.exports = router;

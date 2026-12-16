const router = require('express').Router();
const controller = require('../controllers/user.controller');
const authenticate = require('../middleware/authenticate');
const requireRole = require('../middleware/requireRole');
const validate = require('../middleware/validate');
const { createUserSchema, listUsersQuerySchema } = require('../validators/user');

router.use(authenticate);
router.post('/', requireRole('OWNER', 'MANAGER'), validate(createUserSchema), controller.create);
router.get('/', requireRole('OWNER', 'MANAGER'), validate(listUsersQuerySchema, 'query'), controller.list);
module.exports = router;

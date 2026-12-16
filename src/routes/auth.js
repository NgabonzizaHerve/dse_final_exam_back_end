const router = require('express').Router();
const controller = require('../controllers/auth.controller');
const validate = require('../middleware/validate');
const authenticate = require('../middleware/authenticate');
const { loginSchema } = require('../validators/auth');
const { loginLimiter } = require('../middleware/rateLimiters');

router.post('/login', loginLimiter, validate(loginSchema), controller.login);
router.get('/me', authenticate, controller.me);
module.exports = router;

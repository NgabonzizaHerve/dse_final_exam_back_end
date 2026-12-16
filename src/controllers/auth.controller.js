const authService = require('../services/auth.service');
const asyncHandler = require('../utils/asyncHandler');
const { success } = require('../utils/response');

exports.login = asyncHandler(async (req, res) => {
  const data = await authService.login(req.body.identifier, req.body.password, req.ip);
  success(res, 200, 'Login successful', data);
});

exports.me = asyncHandler(async (req, res) => {
  const data = await authService.getMe(req.user.id);
  success(res, 200, 'Current user', data);
});

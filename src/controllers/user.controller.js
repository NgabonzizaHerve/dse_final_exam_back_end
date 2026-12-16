const userService = require('../services/user.service');
const asyncHandler = require('../utils/asyncHandler');
const { success } = require('../utils/response');

exports.create = asyncHandler(async (req, res) => {
  const data = await userService.createUser(req.user, req.body, req.ip);
  success(res, 201, 'User created', data);
});

exports.list = asyncHandler(async (req, res) => {
  const data = await userService.listUsers(req.query);
  success(res, 200, 'Users retrieved', data);
});

const sessionService = require('../services/session.service');
const asyncHandler = require('../utils/asyncHandler');
const { success } = require('../utils/response');

exports.create = asyncHandler(async (req, res) => {
  const data = await sessionService.registerEntry(req.user, req.body, req.ip);
  success(res, 201, 'Vehicle entry registered', data);
});
exports.list = asyncHandler(async (req, res) => {
  const data = await sessionService.listSessions(req.user, req.query);
  success(res, 200, 'Parking sessions retrieved', data);
});
exports.get = asyncHandler(async (req, res) => {
  const data = await sessionService.getSession(req.user, req.params.id);
  success(res, 200, 'Parking session retrieved', data);
});
exports.checkout = asyncHandler(async (req, res) => {
  const data = await sessionService.checkout(req.user, req.params.id, req.ip);
  success(res, 200, 'Checkout calculated', data);
});

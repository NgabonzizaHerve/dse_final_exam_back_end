const paymentService = require('../services/payment.service');
const asyncHandler = require('../utils/asyncHandler');
const { success } = require('../utils/response');

exports.create = asyncHandler(async (req, res) => {
  const data = await paymentService.createPayment(req.user, req.body, req.ip);
  success(res, 201, 'Payment created', data);
});
exports.simulate = asyncHandler(async (req, res) => {
  const data = await paymentService.simulateMobileMoney(req.user, req.params.id, req.body, req.ip);
  success(res, 200, 'Mobile Money payment simulated', data);
});
exports.void = asyncHandler(async (req, res) => {
  const data = await paymentService.voidPayment(req.user, req.params.id, req.body.reason, req.ip);
  success(res, 200, 'Payment voided', data);
});
exports.list = asyncHandler(async (req, res) => {
  const data = await paymentService.listPayments(req.user, req.query);
  success(res, 200, 'Payments retrieved', data);
});
exports.receipt = asyncHandler(async (req, res) => {
  const data = await paymentService.getReceipt(req.user, req.params.id);
  success(res, 200, 'Receipt retrieved', data);
});

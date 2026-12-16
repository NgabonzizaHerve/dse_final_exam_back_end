const reportService = require('../services/report.service');
const asyncHandler = require('../utils/asyncHandler');
const { success } = require('../utils/response');
const assertFacilityAccess = require('../middleware/facilityAccess');

exports.dashboard = asyncHandler(async (req, res) => {
  const data = await reportService.dashboardSummary(req.user, req.query.facilityId);
  success(res, 200, 'Dashboard summary retrieved', data);
});
exports.sessions = asyncHandler(async (req, res) => {
  if (req.query.facilityId) await assertFacilityAccess(req.user, req.query.facilityId);
  const data = await reportService.sessionReport(req.query);
  success(res, 200, 'Session report retrieved', data);
});
exports.revenue = asyncHandler(async (req, res) => {
  if (req.query.facilityId) await assertFacilityAccess(req.user, req.query.facilityId);
  const data = await reportService.revenueReport(req.query);
  success(res, 200, 'Revenue report retrieved', data);
});

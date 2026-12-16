const pricingService = require('../services/pricing.service');
const assertFacilityAccess = require('../middleware/facilityAccess');
const asyncHandler = require('../utils/asyncHandler');
const { success } = require('../utils/response');

exports.list = asyncHandler(async (req, res) => {
  await assertFacilityAccess(req.user, req.query.facilityId);
  const data = await pricingService.listPricingRules(req.query.facilityId);
  success(res, 200, 'Pricing rules retrieved', data);
});

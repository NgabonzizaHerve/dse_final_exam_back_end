const facilityService = require('../services/facility.service');
const asyncHandler = require('../utils/asyncHandler');
const { success } = require('../utils/response');
const assertFacilityAccess = require('../middleware/facilityAccess');

exports.list = asyncHandler(async (req, res) => {
  const data = await facilityService.listFacilities(req.user);
  success(res, 200, 'Facilities retrieved', data);
});

exports.slots = asyncHandler(async (req, res) => {
  await assertFacilityAccess(req.user, req.params.facilityId);
  const data = await facilityService.listSlots(req.params.facilityId, req.query.status);
  success(res, 200, 'Slots retrieved', data);
});

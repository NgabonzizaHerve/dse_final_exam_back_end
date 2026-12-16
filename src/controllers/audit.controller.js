const auditService = require('../services/audit.service');
const asyncHandler = require('../utils/asyncHandler');
const { success } = require('../utils/response');

exports.list = asyncHandler(async (req, res) => {
  const data = await auditService.listAuditLogs(req.query);
  success(res, 200, 'Audit logs retrieved', data);
});

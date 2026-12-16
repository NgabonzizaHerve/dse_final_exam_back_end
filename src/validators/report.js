const { z } = require('zod');
module.exports = {
  dashboardSchema: z.object({ facilityId: z.string().uuid().optional() }),
  auditQuerySchema: z.object({
    from: z.string().optional(),
    to: z.string().optional(),
    userId: z.string().uuid().optional(),
    action: z.string().optional(),
    page: z.coerce.number().int().positive().default(1),
    limit: z.coerce.number().int().positive().max(100).default(20)
  })
};

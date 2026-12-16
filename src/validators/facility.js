const { z } = require('zod');
module.exports = {
  facilityParamsSchema: z.object({ facilityId: z.string().uuid() }),
  slotQuerySchema: z.object({ status: z.enum(['AVAILABLE', 'OCCUPIED']).optional() }),
  pricingQuerySchema: z.object({ facilityId: z.string().uuid() })
};

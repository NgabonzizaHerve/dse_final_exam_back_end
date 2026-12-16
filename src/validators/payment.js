const { z } = require('zod');
const { normalizePhone } = require('../utils/normalizers');
module.exports = {
  createPaymentSchema: z.object({
    sessionId: z.string().uuid(),
    method: z.enum(['CASH', 'MOBILE_MONEY']),
    amount: z.number().int().positive(),
    mobileMoneyNumber: z.preprocess(normalizePhone, z.string().regex(/^\+2507[0-9]{8}$/)).optional()
  }).refine((value) => value.method !== 'MOBILE_MONEY' || value.mobileMoneyNumber, {
    message: 'mobileMoneyNumber is required for Mobile Money',
    path: ['mobileMoneyNumber']
  }),
  paymentIdSchema: z.object({ id: z.string().uuid() }),
  simulateSchema: z.object({
    outcome: z.enum(['SUCCESS', 'FAILED']),
    failureReason: z.string().optional()
  }),
  voidSchema: z.object({ reason: z.string().trim().min(2) }),
  paymentQuerySchema: z.object({
    sessionId: z.string().uuid().optional(),
    status: z.enum(['PENDING', 'SUCCESS', 'FAILED', 'VOIDED']).optional(),
    facilityId: z.string().uuid().optional(),
    from: z.string().optional(),
    to: z.string().optional()
  }),
  reportQuerySchema: z.object({
    facilityId: z.string().uuid().optional(),
    from: z.string().optional(),
    to: z.string().optional()
  })
};

const { z } = require('zod');
const { normalizePlate, normalizePhone } = require('../utils/normalizers');

const platePattern = /^R[A-Z]{2} [0-9]{3} [A-Z]$/;
const phonePattern = /^\+2507[0-9]{8}$/;

module.exports = {
  platePattern,
  phonePattern,
  entrySchema: z.object({
    facilityId: z.string().uuid(),
    plateNumber: z.preprocess(normalizePlate, z.string().regex(platePattern)),
    vehicleType: z.enum(['CAR', 'MOTORBIKE', 'MINIBUS', 'TRUCK']),
    customerPhone: z.preprocess(normalizePhone, z.string().regex(phonePattern)).optional(),
    slotId: z.string().uuid(),
    photoReference: z.string().max(500).optional()
  }),
  sessionQuerySchema: z.object({
    facilityId: z.string().uuid().optional(),
    status: z.enum(['ACTIVE', 'COMPLETED']).optional(),
    search: z.string().optional(),
    page: z.coerce.number().int().positive().default(1),
    limit: z.coerce.number().int().positive().max(100).default(20)
  }),
  idParamSchema: z.object({ id: z.string().uuid() }),
  reportSessionQuerySchema: z.object({
    facilityId: z.string().uuid().optional(),
    from: z.string().optional(),
    to: z.string().optional(),
    status: z.enum(['ACTIVE', 'COMPLETED']).optional(),
    search: z.string().optional()
  })
};

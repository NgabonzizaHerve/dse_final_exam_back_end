const { z } = require('zod');
const { normalizePhone } = require('../utils/normalizers');
module.exports = {
  createUserSchema: z.object({
    fullName: z.string().trim().min(2),
    email: z.string().trim().email(),
    phone: z.preprocess(normalizePhone, z.string().regex(/^\+2507[0-9]{8}$/)).optional(),
    password: z.string().min(8).regex(/[A-Z]/).regex(/[a-z]/).regex(/[0-9]/),
    role: z.enum(['OWNER', 'MANAGER', 'ATTENDANT', 'CASHIER']),
    facilityIds: z.array(z.string().uuid()).default([])
  }),
  listUsersQuerySchema: z.object({
    page: z.coerce.number().int().positive().default(1),
    limit: z.coerce.number().int().positive().max(100).default(20)
  })
};

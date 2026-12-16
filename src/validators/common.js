const { z } = require('zod');

const uuid = z.string().uuid();
const pagination = z.object({
  page: z.coerce.number().int().positive().default(1),
  limit: z.coerce.number().int().positive().max(100).default(20)
});

module.exports = { uuid, pagination };

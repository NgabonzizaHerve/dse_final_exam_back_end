const { ZodError } = require('zod');
const ApiError = require('../utils/ApiError');

module.exports = function validate(schema, location = 'body') {
  return (req, res, next) => {
    const source = location === 'body' ? req.body : location === 'query' ? req.query : req.params;
    const result = schema.safeParse(source);
    if (!result.success) {
      const errors = result.error.errors.map((item) => ({
        field: item.path.join('.'),
        message: item.message
      }));
      return next(new ApiError(400, 'Validation failed', errors));
    }
    req[location] = result.data;
    next();
  };
};

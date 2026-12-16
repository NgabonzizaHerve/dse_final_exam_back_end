const env = require('../config/env');

module.exports = function errorHandler(error, req, res, next) {
  if (error.code === '23505') {
    return res.status(409).json({ success: false, message: 'A conflicting record already exists', errors: [] });
  }
  const statusCode = error.statusCode || 500;
  const body = {
    success: false,
    message: statusCode === 500 ? 'Internal server error' : error.message,
  };
  if (error.errors) body.errors = error.errors;
  if (statusCode === 500 && env.nodeEnv !== 'production') body.error = error.message;
  res.status(statusCode).json(body);
};

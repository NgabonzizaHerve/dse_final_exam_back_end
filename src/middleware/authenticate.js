const jwt = require('jsonwebtoken');
const env = require('../config/env');
const { pool } = require('../config/db');
const ApiError = require('../utils/ApiError');

module.exports = async function authenticate(req, res, next) {
  try {
    const header = req.headers.authorization;
    if (!header || !header.startsWith('Bearer ')) {
      throw new ApiError(401, 'Authentication required');
    }
    const token = header.slice(7);
    let payload;
    try {
      payload = jwt.verify(token, env.jwtSecret || 'development-secret-change-me');
    } catch (error) {
      throw new ApiError(401, 'Invalid or expired token');
    }
    const result = await pool.query(
      'select id, full_name, email, phone, role, is_active, created_at, updated_at from users where id = $1',
      [payload.sub]
    );
    if (result.rows.length === 0 || !result.rows[0].is_active) {
      throw new ApiError(401, 'User account is inactive');
    }
    req.user = result.rows[0];
    next();
  } catch (error) {
    next(error);
  }
};

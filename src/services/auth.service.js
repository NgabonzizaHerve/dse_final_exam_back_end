const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const env = require('../config/env');
const { pool } = require('../config/db');
const ApiError = require('../utils/ApiError');
const { normalizePhone } = require('../utils/normalizers');
const audit = require('./audit.service');

async function login(identifier, password, ipAddress) {
  let normalized = identifier.trim();
  if (!normalized.includes('@')) normalized = normalizePhone(normalized);
  const result = await pool.query(
    'select * from users where (email = $1 or phone = $1) and is_active = true',
    [normalized]
  );
  const user = result.rows[0];
  if (!user || !(await bcrypt.compare(password, user.password_hash))) {
    await audit.writeAudit(null, { action: 'LOGIN_FAILED', entityType: 'user', details: { identifier: normalized }, ipAddress });
    throw new ApiError(401, 'Invalid email or password');
  }
  await audit.writeAudit(null, { userId: user.id, action: 'LOGIN_SUCCESS', entityType: 'user', entityId: user.id, ipAddress });
  const token = jwt.sign({ sub: user.id, role: user.role }, env.jwtSecret || 'development-secret-change-me', { expiresIn: env.jwtExpiresIn });
  return {
    token,
    user: {
      id: user.id, fullName: user.full_name, email: user.email, phone: user.phone,
      role: user.role, isActive: user.is_active
    }
  };
}

async function getMe(userId) {
  const userResult = await pool.query(
    'select id, full_name, email, phone, role, is_active, created_at, updated_at from users where id = $1',
    [userId]
  );
  const user = userResult.rows[0];
  let facilities;
  if (user.role === 'OWNER') {
    facilities = await pool.query(
      'select id, name, address, owner_id as "ownerId" from parking_facilities where owner_id = $1',
      [userId]
    );
  } else {
    facilities = await pool.query(
      `select f.id, f.name, f.address, f.owner_id as "ownerId"
       from parking_facilities f join user_facilities uf on uf.facility_id = f.id where uf.user_id = $1`,
      [userId]
    );
  }
  return {
    id: user.id, fullName: user.full_name, email: user.email, phone: user.phone,
    role: user.role, isActive: user.is_active, facilities: facilities.rows
  };
}

module.exports = { login, getMe };

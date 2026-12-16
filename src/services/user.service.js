const bcrypt = require('bcryptjs');
const env = require('../config/env');
const { pool, withTransaction } = require('../config/db');
const ApiError = require('../utils/ApiError');
const { normalizePhone } = require('../utils/normalizers');
const audit = require('./audit.service');

async function createUser(currentUser, body, ipAddress) {
  if (currentUser.role === 'MANAGER' && body.role === 'OWNER') {
    throw new ApiError(403, 'Managers cannot create OWNER users');
  }
  const phone = body.phone ? normalizePhone(body.phone) : null;
  const hash = await bcrypt.hash(body.password, env.bcryptRounds);
  return withTransaction(async (client) => {
    const inserted = await client.query(
      `insert into users (full_name, email, phone, password_hash, role)
       values ($1, $2, $3, $4, $5)
       returning id, full_name, email, phone, role, is_active, created_at, updated_at`,
      [body.fullName, body.email.toLowerCase(), phone, hash, body.role]
    );
    const user = inserted.rows[0];
    for (const facilityId of body.facilityIds) {
      if (currentUser.role === 'MANAGER') {
        const allowed = await client.query(
          'select 1 from user_facilities where user_id = $1 and facility_id = $2',
          [currentUser.id, facilityId]
        );
        if (allowed.rows.length === 0) throw new ApiError(403, 'Facility access is not allowed');
      } else {
        const allowed = await client.query(
          'select 1 from parking_facilities where id = $1 and owner_id = $2',
          [facilityId, currentUser.id]
        );
        if (allowed.rows.length === 0) throw new ApiError(403, 'Facility access is not allowed');
      }
      await client.query('insert into user_facilities (user_id, facility_id) values ($1, $2)', [user.id, facilityId]);
    }
    await audit.writeAudit(client, {
      userId: currentUser.id, action: 'USER_CREATED', entityType: 'user',
      entityId: user.id, details: { role: body.role }, ipAddress
    });
    return {
      id: user.id, fullName: user.full_name, email: user.email, phone: user.phone,
      role: user.role, isActive: user.is_active
    };
  });
}

async function listUsers(query) {
  const offset = (query.page - 1) * query.limit;
  const result = await pool.query(
    `select u.id, u.full_name as "fullName", u.email, u.phone, u.role, u.is_active as "isActive",
            u.created_at as "createdAt", u.updated_at as "updatedAt",
            coalesce((select json_agg(json_build_object('id', f.id, 'name', f.name))
              from user_facilities uf join parking_facilities f on f.id = uf.facility_id
              where uf.user_id = u.id), '[]'::json) as facilities
     from users u order by u.created_at desc limit $1 offset $2`,
    [query.limit, offset]
  );
  const count = await pool.query('select count(*)::int as count from users');
  return { items: result.rows, pagination: { page: query.page, limit: query.limit, total: count.rows[0].count } };
}

module.exports = { createUser, listUsers };

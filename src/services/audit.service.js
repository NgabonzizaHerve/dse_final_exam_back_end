const { pool } = require('../config/db');

async function writeAudit(client, values) {
  const db = client || pool;
  await db.query(
    `insert into audit_logs (user_id, action, entity_type, entity_id, details, ip_address)
     values ($1, $2, $3, $4, $5::jsonb, $6)`,
    [values.userId || null, values.action, values.entityType || null, values.entityId || null,
      JSON.stringify(values.details || {}), values.ipAddress || null]
  );
}

async function listAuditLogs(query) {
  const values = [];
  const conditions = [];
  if (query.from) { values.push(query.from); conditions.push(`created_at >= $${values.length}`); }
  if (query.to) { values.push(query.to); conditions.push(`created_at <= $${values.length}`); }
  if (query.userId) { values.push(query.userId); conditions.push(`al.user_id = $${values.length}`); }
  if (query.action) { values.push(query.action); conditions.push(`al.action = $${values.length}`); }
  const where = conditions.length ? 'where ' + conditions.join(' and ') : '';
  const offset = (query.page - 1) * query.limit;
  values.push(query.limit, offset);
  const limitIndex = values.length - 1;
  const offsetIndex = values.length;
  const result = await pool.query(
    `select al.id, al.user_id as "userId", u.full_name as "userName", al.action,
            al.entity_type as "entityType", al.entity_id as "entityId", al.details,
            al.ip_address as "ipAddress", al.created_at as "timestamp"
     from audit_logs al left join users u on u.id = al.user_id
     ${where} order by al.created_at desc limit $${limitIndex} offset $${offsetIndex}`,
    values
  );
  const count = await pool.query(`select count(*)::int as count from audit_logs al ${where}`, values.slice(0, values.length - 2));
  return { items: result.rows, pagination: { page: query.page, limit: query.limit, total: count.rows[0].count } };
}

module.exports = { writeAudit, listAuditLogs };

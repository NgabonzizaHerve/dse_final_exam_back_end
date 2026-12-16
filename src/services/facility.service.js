const { pool } = require('../config/db');

async function listFacilities(user) {
  if (user.role === 'OWNER') {
    return (await pool.query(
      'select id, name, address, owner_id as "ownerId", created_at as "createdAt" from parking_facilities where owner_id = $1',
      [user.id]
    )).rows;
  }
  return (await pool.query(
    `select f.id, f.name, f.address, f.owner_id as "ownerId", f.created_at as "createdAt"
     from parking_facilities f join user_facilities uf on uf.facility_id = f.id where uf.user_id = $1`,
    [user.id]
  )).rows;
}

async function listSlots(facilityId, status) {
  const values = [facilityId];
  let statusSql = '';
  if (status) { values.push(status); statusSql = ' and s.status = $2'; }
  const result = await pool.query(
    `select s.id, s.slot_number as "slotNumber", s.status,
            v.plate_number as "plateNumber", s.created_at as "createdAt"
     from parking_slots s
     left join parking_sessions ps on ps.slot_id = s.id and ps.status = 'ACTIVE'
     left join vehicles v on v.id = ps.vehicle_id
     where s.facility_id = $1 ${statusSql} order by s.slot_number`,
    values
  );
  const summary = await pool.query(
    `select count(*)::int as total,
       count(*) filter (where status = 'AVAILABLE')::int as available,
       count(*) filter (where status = 'OCCUPIED')::int as occupied
     from parking_slots where facility_id = $1`,
    [facilityId]
  );
  return { slots: result.rows, summary: summary.rows[0] };
}

module.exports = { listFacilities, listSlots };

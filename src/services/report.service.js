const { pool } = require('../config/db');
const assertFacilityAccess = require('../middleware/facilityAccess');

async function dashboardSummary(user, facilityId) {
  if (facilityId) await assertFacilityAccess(user, facilityId);
  const values = facilityId ? [facilityId] : [];
  const facilityCondition = facilityId ? 'where facility_id = $1' : '';
  const slotCondition = facilityId ? 'where facility_id = $1' : '';
  let accessCondition = '';
  if (!facilityId && user.role === 'OWNER') {
    accessCondition = 'where f.owner_id = $1'; values.push(user.id);
  } else if (!facilityId) {
    accessCondition = 'where exists (select 1 from user_facilities uf where uf.facility_id = f.id and uf.user_id = $1)';
    values.push(user.id);
  }
  let slotSql = `select count(*)::int as total,
    count(*) filter (where s.status = 'AVAILABLE')::int as available,
    count(*) filter (where s.status = 'OCCUPIED')::int as occupied
    from parking_slots s`;
  let slotValues = [];
  if (facilityId) {
    slotSql += ' where s.facility_id = $1';
    slotValues = [facilityId];
  } else if (user.role === 'OWNER') {
    slotSql += ' join parking_facilities f on f.id = s.facility_id where f.owner_id = $1';
    slotValues = [user.id];
  } else {
    slotSql += ' join user_facilities uf on uf.facility_id = s.facility_id where uf.user_id = $1';
    slotValues = [user.id];
  }
  const slots = await pool.query(slotSql, slotValues);
  let activeValues = facilityId ? [facilityId] : [];
  let activeWhere = facilityId ? "where ps.facility_id = $1" : '';
  if (!facilityId) {
    if (user.role === 'OWNER') { activeValues = [user.id]; activeWhere = 'where exists (select 1 from parking_facilities f where f.id = ps.facility_id and f.owner_id = $1)'; }
    else { activeValues = [user.id]; activeWhere = 'where exists (select 1 from user_facilities uf where uf.facility_id = ps.facility_id and uf.user_id = $1)'; }
  }
  const active = await pool.query(
    `select count(*)::int as count from parking_sessions ps
     ${activeWhere} ${activeWhere ? 'and' : 'where'} ps.status = 'ACTIVE'`,
    activeValues
  );
  let todayValues = facilityId ? [facilityId] : [];
  let todayWhere = facilityId ? 'and ps.facility_id = $1' : '';
  if (!facilityId && user.role === 'OWNER') {
    todayValues = [user.id];
    todayWhere = 'and exists (select 1 from parking_facilities f where f.id = ps.facility_id and f.owner_id = $1)';
  } else if (!facilityId) {
    todayValues = [user.id];
    todayWhere = 'and exists (select 1 from user_facilities uf where uf.facility_id = ps.facility_id and uf.user_id = $1)';
  }
  const todayVehicles = await pool.query(
    `select count(distinct ps.vehicle_id)::int as count from parking_sessions ps
     where ps.created_at >= date_trunc('day', now()) ${todayWhere}`,
    todayValues
  );
  const result = {
    totalSlots: slots.rows[0].total,
    availableSlots: slots.rows[0].available,
    occupiedSlots: slots.rows[0].occupied,
    activeSessions: active.rows[0].count,
    vehiclesRegisteredToday: todayVehicles.rows[0].count
  };
  if (user.role !== 'ATTENDANT') {
    const revenueValues = facilityId ? [facilityId] : [];
    let revenueWhere = facilityId ? 'where ps.facility_id = $1' : '';
    if (!facilityId) {
      if (user.role === 'OWNER') { revenueValues.push(user.id); revenueWhere = 'where exists (select 1 from parking_facilities f where f.id = ps.facility_id and f.owner_id = $1)'; }
      else { revenueValues.push(user.id); revenueWhere = 'where exists (select 1 from user_facilities uf where uf.facility_id = ps.facility_id and uf.user_id = $1)'; }
    }
    const revenue = await pool.query(
      `select coalesce(sum(p.amount), 0)::int as revenue,
              count(*)::int as count
       from payments p join parking_sessions ps on ps.id = p.session_id
       ${revenueWhere} ${revenueWhere ? 'and' : 'where'} p.status = 'SUCCESS'
       and p.paid_at >= date_trunc('day', now())`,
      revenueValues
    );
    result.revenueToday = revenue.rows[0].revenue;
    result.successfulPaymentsToday = revenue.rows[0].count;
  }
  return result;
}

async function sessionReport(query) {
  const values = [];
  const conditions = [];
  if (query.facilityId) { values.push(query.facilityId); conditions.push(`ps.facility_id = $${values.length}`); }
  if (query.from) { values.push(query.from); conditions.push(`ps.created_at >= $${values.length}`); }
  if (query.to) { values.push(query.to); conditions.push(`ps.created_at <= $${values.length}`); }
  if (query.status) { values.push(query.status); conditions.push(`ps.status = $${values.length}`); }
  if (query.search) {
    values.push(query.search.replace(/\s+/g, '').toUpperCase());
    conditions.push(`(replace(upper(v.plate_number), ' ', '') like '%' || $${values.length} || '%' or upper(ps.ticket_number) like '%' || $${values.length} || '%')`);
  }
  const where = conditions.length ? 'where ' + conditions.join(' and ') : '';
  const rows = await pool.query(
    `select ps.id, ps.ticket_number as "ticketNumber", ps.entry_time as "entryTime",
            ps.exit_time as "exitTime", ps.status, ps.duration_minutes as "durationMinutes",
            ps.amount_due as "amountDue", v.plate_number as "plateNumber",
            s.slot_number as "slotNumber"
     from parking_sessions ps join vehicles v on v.id = ps.vehicle_id
     join parking_slots s on s.id = ps.slot_id ${where} order by ps.entry_time desc`,
    values
  );
  const totalSessions = rows.rows.length;
  const activeSessions = rows.rows.filter((row) => row.status === 'ACTIVE').length;
  let spaceValues = query.facilityId ? [query.facilityId] : [];
  let spaceWhere = query.facilityId ? 'where facility_id = $1' : '';
  const spaces = await pool.query(
    `select count(*)::int as total,
            count(*) filter (where status = 'AVAILABLE')::int as available,
            count(*) filter (where status = 'OCCUPIED')::int as occupied
     from parking_slots ${spaceWhere}`,
    spaceValues
  );
  const occupied = spaces.rows[0].occupied;
  const total = spaces.rows[0].total;
  return {
    rows: rows.rows,
    summary: {
      totalSessions, activeSessions,
      availableSpaces: spaces.rows[0].available,
      occupiedSpaces: occupied,
      occupancyPercentage: total ? Number(((occupied / total) * 100).toFixed(2)) : 0
    }
  };
}

async function revenueReport(query) {
  const values = [];
  const conditions = ["p.status = 'SUCCESS'"];
  if (query.facilityId) { values.push(query.facilityId); conditions.push(`ps.facility_id = $${values.length}`); }
  if (query.from) { values.push(query.from); conditions.push(`p.created_at >= $${values.length}`); }
  if (query.to) { values.push(query.to); conditions.push(`p.created_at <= $${values.length}`); }
  const where = 'where ' + conditions.join(' and ');
  const base = `from payments p join parking_sessions ps on ps.id = p.session_id ${where}`;
  const total = await pool.query(`select coalesce(sum(p.amount), 0)::int as total ${base}`, values);
  const methods = await pool.query(`select p.method, coalesce(sum(p.amount), 0)::int as total, count(*)::int as count ${base} group by p.method`, values);
  const allStatusesValues = values.slice();
  const statusConditions = [];
  if (query.facilityId) statusConditions.push(`ps.facility_id = $1`);
  if (query.from) statusConditions.push(`p.created_at >= $${query.facilityId ? 2 : 1}`);
  const statusQuery = await pool.query(
    `select p.status, count(*)::int as count
     from payments p join parking_sessions ps on ps.id = p.session_id
     ${query.facilityId || query.from || query.to ? 'where ' : ''}
     ${[query.facilityId ? 'ps.facility_id = $1' : '', query.from ? `p.created_at >= $${query.facilityId ? 2 : 1}` : '', query.to ? `p.created_at <= $${values.length}` : ''].filter(Boolean).join(' and ')}
     group by p.status`,
    values
  );
  const daily = await pool.query(
    `select date(p.paid_at) as date, coalesce(sum(p.amount), 0)::int as total
     ${base} and p.paid_at is not null group by date(p.paid_at) order by date(p.paid_at)`,
    values
  );
  return {
    totalRevenue: total.rows[0].total,
    totalsByPaymentMethod: methods.rows,
    countByStatus: statusQuery.rows,
    dailyBreakdown: daily.rows
  };
}

module.exports = { dashboardSummary, sessionReport, revenueReport };

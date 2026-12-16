const { pool, withTransaction } = require('../config/db');
const ApiError = require('../utils/ApiError');
const assertFacilityAccess = require('../middleware/facilityAccess');
const audit = require('./audit.service');
const { calculateFee } = require('./pricing.service');
const { normalizePlate, normalizePhone } = require('../utils/normalizers');

async function registerEntry(user, body, ipAddress) {
  await assertFacilityAccess(user, body.facilityId);
  const plate = normalizePlate(body.plateNumber);
  const phone = body.customerPhone ? normalizePhone(body.customerPhone) : null;
  return withTransaction(async (client) => {
    const slotResult = await client.query(
      'select id, facility_id, slot_number, status from parking_slots where id = $1 for update',
      [body.slotId]
    );
    if (slotResult.rows.length === 0) throw new ApiError(404, 'Parking slot not found');
    const slot = slotResult.rows[0];
    if (slot.facility_id !== body.facilityId) throw new ApiError(400, 'Slot does not belong to the facility');
    if (slot.status !== 'AVAILABLE') throw new ApiError(409, 'Parking slot is already occupied');

    const vehicleResult = await client.query(
      `insert into vehicles (plate_number, vehicle_type, customer_phone)
       values ($1, $2, $3)
       on conflict (plate_number) do update set vehicle_type = excluded.vehicle_type,
         customer_phone = excluded.customer_phone
       returning id, plate_number`,
      [plate, body.vehicleType, phone]
    );
    const vehicle = vehicleResult.rows[0];
    const activeVehicle = await client.query(
      "select id from parking_sessions where vehicle_id = $1 and status = 'ACTIVE'",
      [vehicle.id]
    );
    if (activeVehicle.rows.length > 0) throw new ApiError(409, 'Vehicle already has an active parking session');

    const sessionResult = await client.query(
      `insert into parking_sessions
       (facility_id, slot_id, vehicle_id, photo_reference, registered_by)
       values ($1, $2, $3, $4, $5)
       returning id, ticket_number, entry_time`,
      [body.facilityId, body.slotId, vehicle.id, body.photoReference || null, user.id]
    );
    const session = sessionResult.rows[0];
    await client.query("update parking_slots set status = 'OCCUPIED' where id = $1", [body.slotId]);
    await audit.writeAudit(client, {
      userId: user.id, action: 'VEHICLE_ENTRY', entityType: 'parking_session',
      entityId: session.id, details: { ticketNumber: session.ticket_number, plateNumber: plate },
      ipAddress
    });
    return {
      id: session.id, ticketNumber: session.ticket_number, plate, slot: slot.slot_number,
      entryTime: session.entry_time
    };
  });
}

async function listSessions(user, query) {
  if (query.facilityId) await assertFacilityAccess(user, query.facilityId);
  const values = [];
  const conditions = [];
  if (query.facilityId) { values.push(query.facilityId); conditions.push(`ps.facility_id = $${values.length}`); }
  if (query.status) { values.push(query.status); conditions.push(`ps.status = $${values.length}`); }
  if (query.search) {
    values.push(query.search.replace(/\s+/g, ''));
    conditions.push(`(replace(upper(v.plate_number), ' ', '') like '%' || upper($${values.length}) || '%' or replace(upper(ps.ticket_number), ' ', '') like '%' || upper($${values.length}) || '%')`);
  }
  if (!query.facilityId) {
    if (user.role === 'OWNER') {
      values.push(user.id); conditions.push(`f.owner_id = $${values.length}`);
    } else {
      values.push(user.id); conditions.push(`exists (select 1 from user_facilities uf where uf.facility_id = ps.facility_id and uf.user_id = $${values.length})`);
    }
  }
  const where = conditions.length ? 'where ' + conditions.join(' and ') : '';
  const offset = (query.page - 1) * query.limit;
  values.push(query.limit, offset);
  const limitIndex = values.length - 1;
  const offsetIndex = values.length;
  const result = await pool.query(
    `select ps.id, ps.ticket_number as "ticketNumber", ps.entry_time as "entryTime",
            ps.exit_time as "exitTime", ps.status, ps.duration_minutes as "durationMinutes",
            ps.amount_due as "amountDue", v.plate_number as "plateNumber",
            v.vehicle_type as "vehicleType", s.slot_number as "slotNumber",
            f.name as "facilityName"
     from parking_sessions ps
     join vehicles v on v.id = ps.vehicle_id
     join parking_slots s on s.id = ps.slot_id
     join parking_facilities f on f.id = ps.facility_id
     ${where} order by ps.entry_time desc limit $${limitIndex} offset $${offsetIndex}`,
    values
  );
  const countValues = values.slice(0, values.length - 2);
  const count = await pool.query(
    `select count(*)::int as count from parking_sessions ps
     join vehicles v on v.id = ps.vehicle_id
     join parking_facilities f on f.id = ps.facility_id
     ${where}`,
    countValues
  );
  return { items: result.rows, pagination: { page: query.page, limit: query.limit, total: count.rows[0].count } };
}

async function getSession(user, id) {
  const result = await pool.query(
    `select ps.*, v.plate_number as "plateNumber", v.vehicle_type as "vehicleType",
            v.customer_phone as "customerPhone", s.slot_number as "slotNumber",
            f.name as "facilityName"
     from parking_sessions ps join vehicles v on v.id = ps.vehicle_id
     join parking_slots s on s.id = ps.slot_id
     join parking_facilities f on f.id = ps.facility_id
     where ps.id = $1`,
    [id]
  );
  if (result.rows.length === 0) throw new ApiError(404, 'Parking session not found');
  await assertFacilityAccess(user, result.rows[0].facility_id);
  return result.rows[0];
}

async function checkout(user, id, ipAddress) {
  return withTransaction(async (client) => {
    const result = await client.query(
      `select ps.*, v.plate_number, v.vehicle_type
       from parking_sessions ps join vehicles v on v.id = ps.vehicle_id
       where ps.id = $1 for update`,
      [id]
    );
    if (result.rows.length === 0) throw new ApiError(404, 'Parking session not found');
    const session = result.rows[0];
    await assertFacilityAccess(user, session.facility_id);
    if (session.status !== 'ACTIVE') throw new ApiError(409, 'Parking session is already completed');
    const pricing = await client.query(
      'select * from pricing_rules where facility_id = $1 and vehicle_type = $2 and is_active = true',
      [session.facility_id, session.vehicle_type]
    );
    if (pricing.rows.length === 0) throw new ApiError(404, 'Active pricing rule not found');
    const rule = pricing.rows[0];
    const elapsedMinutes = (Date.now() - new Date(session.entry_time).getTime()) / 60000;
    const fee = calculateFee(elapsedMinutes, rule.grace_minutes, rule.first_hour_fee, rule.hourly_fee);
    const exitTime = new Date();
    await client.query(
      `update parking_sessions set exit_time = $1, duration_minutes = $2,
       amount_due = $3 where id = $4`,
      [exitTime, fee.minutes, fee.amountDue, id]
    );
    await audit.writeAudit(client, {
      userId: user.id, action: 'CHECKOUT_CALCULATED', entityType: 'parking_session',
      entityId: id, details: { amountDue: fee.amountDue, durationMinutes: fee.minutes }, ipAddress
    });
    return {
      ticketNumber: session.ticket_number, plate: session.plate_number,
      entryTime: session.entry_time, exitTime, durationMinutes: fee.minutes,
      billableHours: fee.billableHours, amountDue: fee.amountDue, currency: 'RWF'
    };
  });
}

module.exports = { registerEntry, listSessions, getSession, checkout };

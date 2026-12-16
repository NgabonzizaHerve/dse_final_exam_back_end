const crypto = require('crypto');
const { pool, withTransaction } = require('../config/db');
const ApiError = require('../utils/ApiError');
const assertFacilityAccess = require('../middleware/facilityAccess');
const audit = require('./audit.service');
const { calculateFee } = require('./pricing.service');

function makeReference(method) {
  const prefix = method === 'CASH' ? 'CASH' : 'MM';
  return `${prefix}-${Date.now()}-${crypto.randomInt(1000, 9999)}`;
}

async function recalculatedAmount(client, session) {
  const ruleResult = await client.query(
    'select * from pricing_rules where facility_id = $1 and vehicle_type = $2 and is_active = true',
    [session.facility_id, session.vehicle_type]
  );
  if (ruleResult.rows.length === 0) throw new ApiError(404, 'Active pricing rule not found');
  const rule = ruleResult.rows[0];
  const elapsed = (Date.now() - new Date(session.entry_time).getTime()) / 60000;
  return calculateFee(elapsed, rule.grace_minutes, rule.first_hour_fee, rule.hourly_fee);
}

async function createPayment(user, body, ipAddress) {
  return withTransaction(async (client) => {
    const sessionResult = await client.query(
      `select ps.*, v.vehicle_type from parking_sessions ps join vehicles v on v.id = ps.vehicle_id
       where ps.id = $1 for update`,
      [body.sessionId]
    );
    if (sessionResult.rows.length === 0) throw new ApiError(404, 'Parking session not found');
    const session = sessionResult.rows[0];
    await assertFacilityAccess(user, session.facility_id);
    if (session.status !== 'ACTIVE') throw new ApiError(409, 'Parking session is already completed');
    const existing = await client.query(
      "select id from payments where session_id = $1 and status in ('SUCCESS', 'PENDING')",
      [body.sessionId]
    );
    if (existing.rows.length > 0) throw new ApiError(409, 'A successful or pending payment already exists');
    const fee = await recalculatedAmount(client, session);
    if (body.amount !== fee.amountDue) throw new ApiError(400, 'Amount does not match the recalculated fee');

    const reference = makeReference(body.method);
    if (body.method === 'CASH') {
      const inserted = await client.query(
        `insert into payments
         (session_id, amount, method, status, reference, received_by, paid_at)
         values ($1, $2, 'CASH', 'SUCCESS', $3, $4, now())
         returning *`,
        [body.sessionId, body.amount, reference, user.id]
      );
      await completeSession(client, session, user.id, fee.minutes, body.amount);
      await audit.writeAudit(client, { userId: user.id, action: 'PAYMENT_CREATED', entityType: 'payment', entityId: inserted.rows[0].id, details: { method: 'CASH', amount: body.amount }, ipAddress });
      await audit.writeAudit(client, { userId: user.id, action: 'PAYMENT_SUCCESS', entityType: 'payment', entityId: inserted.rows[0].id, details: { amount: body.amount }, ipAddress });
      await audit.writeAudit(client, { userId: user.id, action: 'SESSION_COMPLETED', entityType: 'parking_session', entityId: body.sessionId, details: { amount: body.amount }, ipAddress });
      return receiptForPayment(inserted.rows[0], session);
    }
    const inserted = await client.query(
      `insert into payments
       (session_id, amount, method, status, reference, mobile_money_number, received_by)
       values ($1, $2, 'MOBILE_MONEY', 'PENDING', $3, $4, $5)
       returning *`,
      [body.sessionId, body.amount, reference, body.mobileMoneyNumber, user.id]
    );
    await audit.writeAudit(client, { userId: user.id, action: 'PAYMENT_CREATED', entityType: 'payment', entityId: inserted.rows[0].id, details: { method: 'MOBILE_MONEY', amount: body.amount }, ipAddress });
    return inserted.rows[0];
  });
}

async function completeSession(client, session, completedBy, durationMinutes, amount) {
  await client.query(
    `update parking_sessions set status = 'COMPLETED', exit_time = now(),
     duration_minutes = $1, amount_due = $2, completed_by = $3 where id = $4`,
    [durationMinutes, amount, completedBy, session.id]
  );
  await client.query("update parking_slots set status = 'AVAILABLE' where id = $1", [session.slot_id]);
}

function receiptForPayment(payment, session) {
  return {
    id: payment.id, receiptNumber: payment.receipt_number, reference: payment.reference,
    ticketNumber: session.ticket_number, amount: payment.amount, method: payment.method,
    status: payment.status, paidAt: payment.paid_at
  };
}

async function simulateMobileMoney(user, id, body, ipAddress) {
  return withTransaction(async (client) => {
    const result = await client.query(
      `select p.*, ps.facility_id, ps.slot_id, ps.ticket_number, ps.entry_time,
              ps.status as session_status, v.vehicle_type
       from payments p join parking_sessions ps on ps.id = p.session_id
       join vehicles v on v.id = ps.vehicle_id
       where p.id = $1 for update`,
      [id]
    );
    if (result.rows.length === 0) throw new ApiError(404, 'Payment not found');
    const payment = result.rows[0];
    await assertFacilityAccess(user, payment.facility_id);
    if (payment.status !== 'PENDING' || payment.method !== 'MOBILE_MONEY') {
      throw new ApiError(409, 'Only pending Mobile Money payments can be simulated');
    }
    if (body.outcome === 'FAILED') {
      await client.query(
        "update payments set status = 'FAILED', failure_reason = $1 where id = $2 returning *",
        [body.failureReason || 'Payment failed', id]
      );
      await audit.writeAudit(client, { userId: user.id, action: 'PAYMENT_FAILED', entityType: 'payment', entityId: id, details: {}, ipAddress });
      return (await client.query('select * from payments where id = $1', [id])).rows[0];
    }
    const sessionResult = await client.query(
      `select ps.*, v.vehicle_type from parking_sessions ps join vehicles v on v.id = ps.vehicle_id
       where ps.id = $1 for update`,
      [payment.session_id]
    );
    const session = sessionResult.rows[0];
    const fee = await recalculatedAmount(client, session);
    const updated = await client.query(
      "update payments set status = 'SUCCESS', paid_at = now() where id = $1 returning *",
      [id]
    );
    await completeSession(client, session, user.id, fee.minutes, payment.amount);
    await audit.writeAudit(client, { userId: user.id, action: 'PAYMENT_SUCCESS', entityType: 'payment', entityId: id, details: { amount: payment.amount }, ipAddress });
    await audit.writeAudit(client, { userId: user.id, action: 'SESSION_COMPLETED', entityType: 'parking_session', entityId: session.id, details: {}, ipAddress });
    return receiptForPayment(updated.rows[0], session);
  });
}

async function voidPayment(user, id, reason, ipAddress) {
  return withTransaction(async (client) => {
    const result = await client.query(
      `select p.*, ps.facility_id from payments p join parking_sessions ps on ps.id = p.session_id
       where p.id = $1 for update`,
      [id]
    );
    if (result.rows.length === 0) throw new ApiError(404, 'Payment not found');
    const payment = result.rows[0];
    await assertFacilityAccess(user, payment.facility_id);
    if (payment.status === 'SUCCESS') throw new ApiError(409, 'A successful payment cannot be voided');
    if (!['PENDING', 'FAILED'].includes(payment.status)) throw new ApiError(409, 'Only pending or failed payments can be voided');
    const updated = await client.query(
      "update payments set status = 'VOIDED', void_reason = $1, voided_by = $2 where id = $3 returning *",
      [reason, user.id, id]
    );
    await audit.writeAudit(client, { userId: user.id, action: 'PAYMENT_VOIDED', entityType: 'payment', entityId: id, details: { reason }, ipAddress });
    return updated.rows[0];
  });
}

async function listPayments(user, query) {
  if (query.facilityId) await assertFacilityAccess(user, query.facilityId);
  const values = [];
  const conditions = [];
  if (query.sessionId) { values.push(query.sessionId); conditions.push(`p.session_id = $${values.length}`); }
  if (query.status) { values.push(query.status); conditions.push(`p.status = $${values.length}`); }
  if (query.facilityId) { values.push(query.facilityId); conditions.push(`ps.facility_id = $${values.length}`); }
  if (query.from) { values.push(query.from); conditions.push(`p.created_at >= $${values.length}`); }
  if (query.to) { values.push(query.to); conditions.push(`p.created_at <= $${values.length}`); }
  const where = conditions.length ? 'where ' + conditions.join(' and ') : '';
  const result = await pool.query(
    `select p.*, ps.facility_id, ps.ticket_number
     from payments p join parking_sessions ps on ps.id = p.session_id ${where}
     order by p.created_at desc`,
    values
  );
  return result.rows;
}

async function getReceipt(user, id) {
  const result = await pool.query(
    `select p.receipt_number as "receiptNumber", p.reference, p.amount, p.method, p.received_by as "receivedBy",
            p.paid_at as "paidAt", ps.ticket_number as "ticketNumber", ps.entry_time as "entryTime",
            ps.exit_time as "exitTime", ps.duration_minutes as "durationMinutes",
            v.plate_number as "plate", v.vehicle_type as "vehicleType",
            f.name as "facility", s.slot_number as "slot", ps.facility_id
     from payments p join parking_sessions ps on ps.id = p.session_id
     join vehicles v on v.id = ps.vehicle_id
     join parking_facilities f on f.id = ps.facility_id
     join parking_slots s on s.id = ps.slot_id
     where p.id = $1 and p.status = 'SUCCESS'`,
    [id]
  );
  if (result.rows.length === 0) throw new ApiError(404, 'Successful payment receipt not found');
  await assertFacilityAccess(user, result.rows[0].facility_id);
  return result.rows[0];
}

module.exports = { createPayment, simulateMobileMoney, voidPayment, listPayments, getReceipt };

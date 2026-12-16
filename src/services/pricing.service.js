const { pool } = require('../config/db');

function calculateFee(minutesElapsed, graceMinutes, firstHourFee, hourlyFee) {
  const minutes = Math.max(1, Math.ceil(minutesElapsed));
  const billableHours = Math.max(1, Math.ceil((minutes - graceMinutes) / 60));
  const fee = firstHourFee + (billableHours - 1) * hourlyFee;
  return { minutes, billableHours, amountDue: fee };
}

async function listPricingRules(facilityId) {
  const result = await pool.query(
    `select id, facility_id as "facilityId", vehicle_type as "vehicleType",
            first_hour_fee as "firstHourFee", hourly_fee as "hourlyFee",
            grace_minutes as "graceMinutes", is_active as "isActive"
     from pricing_rules where facility_id = $1 and is_active = true
     order by vehicle_type`,
    [facilityId]
  );
  return result.rows;
}

module.exports = { calculateFee, listPricingRules };

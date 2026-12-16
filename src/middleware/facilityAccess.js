const { pool } = require('../config/db');
const ApiError = require('../utils/ApiError');

async function assertFacilityAccess(user, facilityId) {
  let result;
  if (user.role === 'OWNER') {
    result = await pool.query('select id from parking_facilities where id = $1 and owner_id = $2', [facilityId, user.id]);
  } else {
    result = await pool.query(
      'select facility_id from user_facilities where facility_id = $1 and user_id = $2',
      [facilityId, user.id]
    );
  }
  if (result.rows.length === 0) throw new ApiError(403, 'Facility access is not allowed');
}

module.exports = assertFacilityAccess;

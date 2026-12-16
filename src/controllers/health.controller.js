const { pool } = require('../config/db');

exports.check = async function (req, res) {
  let database = 'disconnected';
  try {
    await pool.query('select 1');
    database = 'connected';
  } catch (error) {}
  res.status(200).json({
    success: true,
    message: 'Health status',
    data: { status: 'ok', uptime: process.uptime(), timestamp: new Date().toISOString(), database }
  });
};

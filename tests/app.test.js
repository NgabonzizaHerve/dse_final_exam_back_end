jest.mock('../src/config/db', () => ({
  pool: {
    query: jest.fn(async (sql) => {
      if (String(sql).includes('select 1')) return { rows: [{ '?column?': 1 }] };
      return { rows: [] };
    }),
    connect: jest.fn()
  },
  withTransaction: jest.fn()
}));

const request = require('supertest');
const app = require('../src/app');
const { calculateFee } = require('../src/services/pricing.service');
const { normalizePlate, normalizePhone } = require('../src/utils/normalizers');
const requireRole = require('../src/middleware/requireRole');
const ApiError = require('../src/utils/ApiError');

describe('pricing', () => {
  test('minimum charge applies in the first hour', () => {
    expect(calculateFee(10, 10, 500, 300)).toEqual({ minutes: 10, billableHours: 1, amountDue: 500 });
  });

  test('grace minutes reduce billable time', () => {
    expect(calculateFee(130, 10, 500, 300)).toEqual({ minutes: 130, billableHours: 2, amountDue: 800 });
  });

  test('extra hours are rounded up', () => {
    expect(calculateFee(181, 0, 500, 300)).toEqual({ minutes: 181, billableHours: 4, amountDue: 1400 });
  });
});

describe('normalizers', () => {
  test('normalizes a plate', () => {
    expect(normalizePlate(' rad412   b ')).toBe('RAD 412 B');
  });

  test('normalizes 0788 and 250 phone formats', () => {
    expect(normalizePhone('0788111001')).toBe('+250788111001');
    expect(normalizePhone('+250788111001')).toBe('+250788111001');
  });
});

describe('authorization', () => {
  test('requireRole allows an included role', () => {
    const next = jest.fn();
    requireRole('OWNER', 'MANAGER')({ user: { role: 'OWNER' } }, {}, next);
    expect(next).toHaveBeenCalled();
  });

  test('requireRole blocks another role', () => {
    const next = jest.fn();
    requireRole('OWNER')({ user: { role: 'CASHIER' } }, {}, next);
    expect(next.mock.calls[0][0]).toBeInstanceOf(ApiError);
    expect(next.mock.calls[0][0].statusCode).toBe(403);
  });
});

describe('HTTP validation and authentication', () => {
  test('login validation returns 400', async () => {
    const response = await request(app).post('/api/auth/login').send({});
    expect(response.status).toBe(400);
    expect(response.body.success).toBe(false);
  });

  test('protected route returns 401 without a token', async () => {
    const response = await request(app).get('/api/auth/me');
    expect(response.status).toBe(401);
  });

  test('health endpoint reports status', async () => {
    const response = await request(app).get('/health');
    expect(response.status).toBe(200);
    expect(response.body.data.status).toBe('ok');
    expect(response.body.data.database).toBe('connected');
  });
});

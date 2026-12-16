# ParkFlow API

Base URL: `http://localhost:3000`

Protected requests use `Authorization: Bearer <token>`.

Success response:

```json
{"success":true,"message":"Success","data":{}}
```

Error response:

```json
{"success":false,"message":"Validation failed","errors":[{"field":"identifier","message":"Required"}]}
```

## Authentication

### POST /api/auth/login
Public. Body: `identifier`, `password`. Identifier may be an email or phone such as `0788111001` or `+250788111001`.

Example:

```json
{"identifier":"owner@parkflow.rw","password":"Park@123"}
```

Response data: `{ "token": "...", "user": {...} }`.

### GET /api/auth/me
Authenticated. No body. Returns the current user and accessible facilities.

## Users

### POST /api/users
OWNER or MANAGER. Body: `fullName`, `email`, `phone`, `password`, `role`, `facilityIds`. Manager cannot create OWNER.

### GET /api/users
OWNER or MANAGER. Query: `page`, `limit` (maximum 100).

## Facilities

### GET /api/facilities
Any authenticated role. Returns facilities the user can access.

### GET /api/facilities/:facilityId/slots
Any authenticated role. Query: `status=AVAILABLE|OCCUPIED`. Returns slots and totals.

## Pricing

### GET /api/pricing-rules
Any authenticated role. Query: `facilityId`.

## Sessions

### POST /api/sessions
OWNER, MANAGER or ATTENDANT. Body: `facilityId`, `plateNumber`, `vehicleType`, `customerPhone`, `slotId`, `photoReference`.

### GET /api/sessions
Any authenticated role. Query: `facilityId`, `status`, `search`, `page`, `limit`.

### GET /api/sessions/:id
Any authenticated role with facility access.

### POST /api/sessions/:id/checkout
OWNER, MANAGER or CASHIER. No body. Calculates and saves the fee while keeping the session active.

## Payments

### POST /api/payments
OWNER, MANAGER or CASHIER. Body: `sessionId`, `method=CASH|MOBILE_MONEY`, `amount`, `mobileMoneyNumber` for mobile money.

### POST /api/payments/:id/simulate-mobile-money
OWNER, MANAGER or CASHIER. Body: `outcome=SUCCESS|FAILED`, `failureReason`.

### POST /api/payments/:id/void
OWNER or MANAGER. Body: `reason`.

### GET /api/payments
Any authenticated role with facility access. Query: `sessionId`, `status`, `facilityId`, `from`, `to`.

### GET /api/payments/:id/receipt
OWNER, MANAGER or CASHIER. Returns a receipt only for successful payments.

## Dashboard and reports

### GET /api/dashboard/summary
Any authenticated role. Query: `facilityId`. Revenue fields are omitted for ATTENDANT.

### GET /api/reports/sessions
OWNER, MANAGER or CASHIER. Query: `facilityId`, `from`, `to`, `status`, `search`.

### GET /api/reports/revenue
OWNER, MANAGER or CASHIER. Query: `facilityId`, `from`, `to`.

### GET /api/audit-logs
OWNER or MANAGER. Query: `from`, `to`, `userId`, `action`, `page`, `limit`.

## Health

### GET /health
Public. Response data contains `status`, `uptime`, `timestamp` and `database`.

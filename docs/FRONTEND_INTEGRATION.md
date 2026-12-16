# Frontend integration

Set the API base URL to the deployed backend URL, for example `https://parkflow-api.onrender.com`.

Protected endpoints require:

```http
Authorization: Bearer <token>
Content-Type: application/json
```

The API uses this success shape:

```json
{"success":true,"message":"...","data":{}}
```

The API uses this error shape:

```json
{"success":false,"message":"...","errors":[]}
```

Example login and request:

```javascript
async function loginAndLoadFacilities() {
  const baseUrl = 'http://localhost:3000';
  const loginResponse = await fetch(`${baseUrl}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      identifier: 'owner@parkflow.rw',
      password: 'Park@123'
    })
  });
  const login = await loginResponse.json();

  const facilitiesResponse = await fetch(`${baseUrl}/api/facilities`, {
    headers: { Authorization: `Bearer ${login.data.token}` }
  });
  return facilitiesResponse.json();
}
```

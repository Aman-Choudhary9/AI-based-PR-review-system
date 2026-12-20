# HTTP API

Use JSON and the exact configured Origin header on browser writes. The session cookie is HttpOnly, SameSite=Lax and expires after eight hours. Logout clears the browser cookie. A copied JWT remains valid until expiration. Responses with application errors contain an `error` string. Rate limits return 429 after 240 API requests per minute per IP, 25 authentication requests per ten minutes per IP or ten manual PR submissions per minute per user.

| Method and path | Access | Input → success |
|---|---|---|
| GET /health | Public | 200 with ok when MongoDB and Redis respond |
| GET /api/me | Public | 200 with user or null and OAuth availability |
| POST /api/auth/register | Public | email and password (10+ characters, ≤72 bytes) → 201 and cookie |
| POST /api/auth/login | Public | email and password → 204 and cookie |
| GET /api/auth/github | Public | 302 to GitHub, links if already signed in |
| GET /api/auth/github/callback | OAuth state cookie | code and state query → 302 to app |
| POST /api/logout | Browser | 204, clears cookie |
| GET /api/dashboard | Session | 200 with repos and reviews |
| POST /api/repos | Session | name such as octocat/hello-world → 201 with repository |
| DELETE /api/repos/:id | Owner | 204, keeps prior reviews |
| GET /api/repos/:id/hook | Owner | 200 with webhook URL and secret |
| POST /api/repos/:id/reviews | Owner | positive integer number → 202 with queued review |
| POST /api/demo | Session | empty JSON object → 202 with queued sample |
| POST /api/hooks/:id | GitHub HMAC | SHA-256 of raw JSON with repository secret in X-Hub-Signature-256 (sha256=hex), X-GitHub-Event pull_request → 202 queued or 204 ignored |

Repository IDs are the MongoDB `_id` fields. Invalid input returns 400, missing authentication 401, invalid origin or OAuth state 403, unknown or inaccessible repository 404 and duplicate records 409. GitHub lookup failures may return 502. A queued review transitions through running to complete or failed. Read its summary for failure guidance.

### Try a review from the browser console after login

```js
const response = await fetch('/api/demo', {
  method: 'POST',
  headers: {'Content-Type': 'application/json'},
  body: '{}'
})
const queued = await response.json()
// Run the next two lines again after the worker finishes.
const {reviews} = await fetch('/api/dashboard').then(r => r.json())
console.log(reviews.find(item => item._id === queued._id))
```

Completed reviews include engine, sha, score, summary and findings. Each finding has file, severity, category, message and suggestion.

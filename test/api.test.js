// Basic checks that run without a database. Run with: npm test
const test = require('node:test');
const assert = require('node:assert');
process.env.JWT_SECRET = process.env.JWT_SECRET || 'test-secret-test-secret-test-secret-123456';
const app = require('../src/app');

let server, base;
test.before(async () => {
  await new Promise((r) => { server = app.listen(0, () => { base = `http://127.0.0.1:${server.address().port}`; r(); }); });
});
test.after(() => server.close());

test('health endpoint works', async () => {
  const r = await fetch(`${base}/api/health`);
  assert.strictEqual(r.status, 200);
  assert.strictEqual((await r.json()).ok, true);
});

test('admin routes reject requests without a token', async () => {
  for (const path of ['/api/auth/me', '/api/admin/dashboard', '/api/orders']) {
    const r = await fetch(`${base}${path}`);
    assert.strictEqual(r.status, 401, path);
  }
});

test('admin routes reject a forged token', async () => {
  const r = await fetch(`${base}/api/auth/me`, { headers: { Authorization: 'Bearer abc.def.ghi' } });
  assert.strictEqual(r.status, 401);
});

test('unknown route returns JSON 404 (no stack trace)', async () => {
  const r = await fetch(`${base}/api/nope`);
  assert.strictEqual(r.status, 404);
  assert.deepStrictEqual(await r.json(), { ok: false, error: 'Not found' });
});

test('CORS blocks unknown websites', async () => {
  const r = await fetch(`${base}/api/health`, { headers: { Origin: 'https://evil.example' } });
  assert.strictEqual(r.headers.get('access-control-allow-origin'), null);
});

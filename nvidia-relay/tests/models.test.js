import test from 'node:test';
import assert from 'node:assert/strict';
import handler from '../api/models.js';
const MEND = 'https://mendwell-agentic.vercel.app';
const VOLT = 'https://voltparts-agentic.vercel.app';
class MockResponse {
  statusCode = 200; headers = {}; body = '';
  setHeader(k, v) { this.headers[k.toLowerCase()] = v; }
  end(b) { if (b) this.body += b; }
}
const call = (method, origin) => { const res = new MockResponse(); handler({ method, headers: { origin } }, res); return res; };

test('models lists the NVIDIA model for allowed origins, with CORS', () => {
  for (const o of [MEND, VOLT]) {
    const r = call('GET', o);
    assert.equal(r.statusCode, 200);
    assert.equal(r.headers['access-control-allow-origin'], o);
    assert.deepEqual(JSON.parse(r.body), { object: 'list', data: [{ id: 'nvidia/nemotron-3.5-super-vl-120b-a12b', object: 'model', owned_by: 'nvidia' }] });
  }
});
test('models refuses a foreign Origin', () => {
  const r = call('GET', 'https://attacker.test');
  assert.equal(r.statusCode, 403);
  assert.ok(!r.headers['access-control-allow-origin']);
});
test('models answers the CORS preflight', () => {
  const r = call('OPTIONS', VOLT);
  assert.equal(r.statusCode, 204);
  assert.match(r.headers['access-control-allow-headers'], /Authorization/);
  assert.match(r.headers['access-control-allow-methods'], /GET/);
});

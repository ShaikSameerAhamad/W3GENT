// Model list for the runtime's model check (GET <router>/models). Static: the relay only
// forwards to NVIDIA, and this is the model the sites' NVIDIA preset uses.
const ALLOWED_ORIGINS = new Set([
  'https://mendwell-agentic.vercel.app',
  'https://voltparts-agentic.vercel.app',
]);
const MODELS = [{ id: 'nvidia/nemotron-3.5-super-vl-120b-a12b', object: 'model', owned_by: 'nvidia' }];

export default function handler(req, res) {
  const origin = req.headers.origin;
  res.setHeader('Vary', 'Origin');
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  if (typeof origin !== 'string' || !ALLOWED_ORIGINS.has(origin)) {
    res.statusCode = 403;
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    return res.end(JSON.stringify({ error: { message: 'This proxy accepts requests only from VoltParts and Mendwell.' } }));
  }
  res.setHeader('Access-Control-Allow-Origin', origin);
  res.setHeader('Access-Control-Allow-Methods', 'GET, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Authorization, Content-Type');
  res.setHeader('Access-Control-Max-Age', '600');
  if (req.method === 'OPTIONS') { res.statusCode = 204; return res.end(); }
  if (req.method !== 'GET') { res.statusCode = 405; return res.end(); }
  res.statusCode = 200;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  return res.end(JSON.stringify({ object: 'list', data: MODELS }));
}

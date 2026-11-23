export default function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.statusCode = 200;
  res.end(JSON.stringify({ ok: true, service: 'W3GENT NVIDIA BYOK Relay',
    accepts: ['https://mendwell-agentic.vercel.app', 'https://voltparts-agentic.vercel.app'],
    endpoint: '/api/chat/completions', models: 'NVIDIA-hosted OpenAI-compatible models',
    credentialStorage: 'none', verifiedWithNvidia: false }));
}

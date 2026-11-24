// W3GENT NVIDIA BYOK relay: fixed upstream, origin-scoped, no credential storage.
// The Cognizant browser runtime posts OpenAI-compatible streaming chat completions.
import { once } from 'node:events';

const NVIDIA_ENDPOINT = 'https://integrate.api.nvidia.com/v1/chat/completions';
const ALLOWED_ORIGINS = new Set([
  'https://mendwell-agentic.vercel.app',
  'https://voltparts-agentic.vercel.app',
]);
const MAX_BODY_BYTES = 512 * 1024;
const UPSTREAM_TIMEOUT_MS = 180_000;

function sendJSON(res, status, value) {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.end(JSON.stringify(value));
}

export default async function handler(req, res) {
  const origin = req.headers.origin;
  res.setHeader('Vary', 'Origin');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Cache-Control', 'no-store, no-transform');

  // An origin header is required on all browser requests, including preflight.
  // Non-browser callers can spoof Origin; this is browser access control, not authentication.
  if (typeof origin !== 'string' || !ALLOWED_ORIGINS.has(origin)) {
    return sendJSON(res, 403, { error: { message: 'This proxy accepts requests only from VoltParts and Mendwell.' } });
  }
  res.setHeader('Access-Control-Allow-Origin', origin);
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Authorization, Content-Type');
  res.setHeader('Access-Control-Max-Age', '600');

  if (req.method === 'OPTIONS') {
    res.statusCode = 204;
    return res.end();
  }
  if (req.method !== 'POST') {
    return sendJSON(res, 405, { error: { message: 'Use POST for chat completions.' } });
  }

  const auth = req.headers.authorization;
  if (typeof auth !== 'string' || !/^Bearer\s+\S{8,512}$/.test(auth)) {
    return sendJSON(res, 401, { error: { message: 'Enter your NVIDIA API key in the website AI settings.' } });
  }
  const length = Number(req.headers['content-length'] || 0);
  if (length > MAX_BODY_BYTES) {
    return sendJSON(res, 413, { error: { message: 'Conversation request is too large.' } });
  }

  let data;
  try {
    // Vercel parses JSON bodies automatically. Accept a raw JSON string for local tests.
    const raw = req.body;
    if (Buffer.isBuffer(raw)) data = JSON.parse(raw.toString('utf8'));
    else if (typeof raw === 'string') data = JSON.parse(raw);
    else data = raw;
    if (!data || typeof data !== 'object' || Array.isArray(data)) throw Error('Not a JSON object');
    if (typeof data.model !== 'string' || data.model.length > 160 || !/^[\w./:-]+$/.test(data.model)) throw Error('Invalid model');
    if (!Array.isArray(data.messages) || data.messages.length < 1 || data.messages.length > 120) throw Error('Invalid messages');
    if (Buffer.byteLength(JSON.stringify(data), 'utf8') > MAX_BODY_BYTES) throw Error('Body too large');
  } catch {
    return sendJSON(res, 400, { error: { message: 'Expected a valid OpenAI-compatible chat completions body.' } });
  }

  const abort = new AbortController();
  const timeout = setTimeout(() => abort.abort(), UPSTREAM_TIMEOUT_MS);
  res.on('close', () => { if (!res.writableEnded) abort.abort(); });
  try {
    // Credentials exist only in memory for the duration of this request.
    // Do not log the request body or Authorization header.
    const response = await fetch(NVIDIA_ENDPOINT, {
      method: 'POST',
      headers: {
        'Authorization': auth,
        'Content-Type': 'application/json',
        'Accept': data.stream ? 'text/event-stream' : 'application/json',
      },
      body: JSON.stringify(data),
      signal: abort.signal,
      cache: 'no-store',
    });

    if (!response.ok) {
      const rawError = (await response.text()).slice(0, 1200);
      let description = `NVIDIA returned HTTP ${response.status}.`;
      if (response.status === 401) description = 'NVIDIA rejected this API key. Verify your key in NVIDIA Build.';
      else if (response.status === 403) description = 'NVIDIA denied access. Check that your NVIDIA API key can use hosted inference.';
      else if (response.status === 404) description = 'NVIDIA could not find this model or endpoint. Check the exact model name.';
      else if (response.status === 429) description = 'NVIDIA rate limit exceeded. Try again after your quota resets.';
      return sendJSON(res, response.status, { error: { message: description, provider_details: rawError } });
    }

    res.statusCode = 200;
    res.setHeader('Content-Type', data.stream ? 'text/event-stream; charset=utf-8' : 'application/json; charset=utf-8');
    res.setHeader('X-Accel-Buffering', 'no');
    res.flushHeaders?.();
    if (response.body) {
      for await (const chunk of response.body) {
        if (res.destroyed) break;
        if (!res.write(chunk)) await once(res, 'drain');
      }
    }
    if (!res.writableEnded) res.end();
  } catch (error) {
    // Don't expose internal URLs, credentials, or stack traces to the browser.
    if (!res.headersSent) {
      return sendJSON(res, abort.signal.aborted ? 504 : 502, {
        error: { message: abort.signal.aborted ? 'NVIDIA request timed out.' : 'Unable to reach NVIDIA from the Vercel relay.' },
      });
    }
    if (!res.writableEnded) res.end();
  } finally {
    clearTimeout(timeout);
  }
}

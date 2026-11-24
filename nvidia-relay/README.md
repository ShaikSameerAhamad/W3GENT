# W3GENT NVIDIA inference relay

This is a BYOK (bring-your-own-key) CORS relay for the official Cognizant browser agent runtime.

**Use on VoltParts and Mendwell**
- Provider URL: `https://w3gent-nvidia-router.vercel.app/api`
- Model: `nvidia/nemotron-3.5-super-vl-120b-a12b`
- API key: Your NVIDIA Build key. Do not share it in chat.
- Advanced settings: Save the profile and use **Save and start**.

The official runtime appends `/chat/completions` to the provider URL. Requests are forwarded as-is to `https://integrate.api.nvidia.com/v1/chat/completions`. JSON and streaming SSE are supported. Tool calls are carried through without modification.

The relay only responds to the two production website origins. It does not store the API key, but your key is transmitted through this Vercel service in memory before reaching NVIDIA. Treat that as a third-party processing hop and use a key with restrictive budgets. The relay does not authenticate users beyond their own NVIDIA key.

CORS alone does not prevent non-browser origin spoofing. This relay's upstream is fixed and does not accept a destination URL parameter. No application data is persisted.

**Models:** `GET /api/models` lists the model the sites' NVIDIA preset uses, for the runtime's model check.

**Testing:** `npm test` exercises CORS preflight, origin rejection, key handling, streaming, and upstream error mapping using an internal fake upstream; a valid NVIDIA key is still needed for live AI testing.

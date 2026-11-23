// HTTP helpers shared by every route.
export const json = (o, status = 200, cors = false) =>
  new Response(JSON.stringify(o), {
    status,
    headers: {
      "content-type": "application/json; charset=utf-8",
      "cache-control": "no-store",
      "x-content-type-options": "nosniff",
      ...(cors ? { "access-control-allow-origin": "*" } : {}),
    },
  });

export const err = (reason, status = 400) => json({ ok: false, reason }, status);

// RFC 8785 JSON Canonicalization Scheme for the JSON W3GENT signs or checks (WebAgentica's
// integrity statements and signed documents, and W3GENT's activity chain): object keys sorted by
// UTF-16 code units, no whitespace, strings and numbers as ECMAScript's JSON.stringify writes them.
export function jcs(value) {
  if (value === null || typeof value === "boolean" || typeof value === "string") return JSON.stringify(value);
  if (typeof value === "number") {
    if (!Number.isFinite(value)) throw new TypeError("JCS: non-finite number");
    return JSON.stringify(value);
  }
  if (Array.isArray(value)) return "[" + value.map(jcs).join(",") + "]";
  if (typeof value === "object") {
    return "{" + Object.keys(value).filter((k) => value[k] !== undefined).sort().map((k) => JSON.stringify(k) + ":" + jcs(value[k])).join(",") + "}";
  }
  throw new TypeError("JCS: unsupported value");
}

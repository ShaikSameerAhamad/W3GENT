export function indexJsonResponse(upstream: Response): Promise<Response>;
export function fetchIndexJson(opts?: { env?: Record<string, string | undefined>; fetchImpl?: typeof fetch; timeoutMs?: number }): Promise<Response>;

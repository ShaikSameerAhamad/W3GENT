export declare const LEGACY_REDIRECTS: { source: string; destination: string; permanent: true; has?: { type: "query"; key: string; value?: string }[] }[];
export declare function waitUrl(id: string): string;
export declare function alertUrl(watchId: string, eventId: string): string;

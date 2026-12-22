export declare const HOME: "/";
export declare const HOME_REWRITE: { source: string; destination: string };
export declare function homePath(path: string | null | undefined): string;
export declare const LEGACY_REDIRECTS: { source: string; destination: string; permanent: boolean; has?: { type: "query"; key: string; value?: string }[] }[];
export declare function waitUrl(id: string): string;
export declare function alertUrl(watchId: string, eventId: string): string;

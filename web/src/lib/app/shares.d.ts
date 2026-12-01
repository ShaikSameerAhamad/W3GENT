export function sharesOfSite<T extends { provider?: { networkUrl?: string } }>(shares: T[] | null | undefined, site: { networkUrl: string } | null | undefined): T[];

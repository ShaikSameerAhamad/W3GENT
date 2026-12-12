export const FILE_PATH: string;
export const HOSTS: { id: string; label: string }[];
export function placeFor(id: string): { where: string; note: string };
export function fileText(code: string): string;

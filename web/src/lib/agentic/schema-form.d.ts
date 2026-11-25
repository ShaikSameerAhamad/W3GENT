export type FormField = { name: string; kind: "text" | "integer" | "number" | "enum" | "boolean"; required: boolean; description: string; min?: number; max?: number; maxLength?: number; options?: string[] };
export function formFields(schema: unknown): { ok: true; fields: FormField[] } | { ok: false; reason: "unsupported_schema" };
export function collectArgs(fields: FormField[], values: Record<string, string>): { ok: true; args: Record<string, string | number | boolean> } | { ok: false; errors: Record<string, string> };

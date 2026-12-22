import type { FormField } from "@/lib/agentic/schema-form.js";
export function isDateField(f: FormField): boolean;
export function isTimeField(f: FormField): boolean;
export function dayIn(days: number, timeZone?: string, now?: Date): string;
export function freeTimes(value: unknown, options: string[]): string[] | null;
export function plainHint(text: string | undefined): string;

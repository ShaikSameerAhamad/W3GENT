// W3GENT's date words use India time, where its shops are. The code is shared: community/runtime-fixes (copied into ./runtime-fixes).
import * as when from "./runtime-fixes/when.js";

export const IST_OFFSET = 330;
export const resolveDay = (word, now) => when.resolveDay(word, now, IST_OFFSET);
export const resolveDates = (args, now) => when.resolveDates(args, now, IST_OFFSET);
export const datedSchema = (schema, now) => when.datedSchema(schema, now, IST_OFFSET);

import { test } from "node:test";
import assert from "node:assert/strict";
import * as worker from "../src/plain-words.js";
import * as web from "../../web/src/lib/app/wait-words.js";

test("the Inbox and notifications say a wait as the pages do", () => {
  for (const itemValue of ["SCR-PXL7A-01", "BAT-PXL7A-01", "screen", "BAT-1", "constructor"])
    for (const field of ["stock", "days_to_next_slot", "price"])
      for (const op of ["gt", "gte", "equals", "lte", "lt"])
        for (const value of [0, 1, 2]) assert.equal(worker.waitTitle({ itemValue, field, op, value }), web.waitTitle({ itemValue, field, op, value }));
  for (const field of ["stock", "in_stock", "days_to_next_slot", "price"]) for (const v of [0, 1, 3]) assert.equal(worker.nowWords(field, v), web.nowWords(field, v));
  assert.equal(worker.rowTitle({ item_value: "SCR-PXL7A-01", field: "stock", op: "gt", value: 0 }), "Zorvane 7A screen back in stock");
});

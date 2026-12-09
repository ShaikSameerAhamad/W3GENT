import test from "node:test";
import assert from "node:assert/strict";
import { activityWords } from "../src/lib/app/activity-words.js";

// The dashboard's recent activity names each record in words, never its code.
test("known activity kinds read as plain words", () => {
  assert.equal(activityWords("watch.activated"), "Watch started");
  assert.equal(activityWords("site.added"), "Site added");
  assert.equal(activityWords("site.verified"), "Site verified");
  assert.equal(activityWords("action.attempt"), "Action on a site");
  assert.equal(activityWords("workspace.created"), "Workspace created");
});

test("an unknown kind still reads as words", () => {
  assert.equal(activityWords("demand.key_created"), "Demand key created");
  assert.equal(activityWords("something"), "Something");
  assert.equal(activityWords(""), "Activity");
});

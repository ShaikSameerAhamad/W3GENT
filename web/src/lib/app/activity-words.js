// An activity record's kind in plain words, for the dashboard ("watch.activated" → "Watch started").
const WORDS = {
  "workspace.created": "Workspace created",
  "site.added": "Site added",
  "site.updated": "Site updated",
  "site.removed": "Site removed",
  "site.tested": "Site tested",
  "site.verified": "Site verified",
  "site.listed": "Site listed in the index",
  "site.unlisted": "Site taken out of the index",
  "capability.read": "Site's actions read",
  "connection.saved": "Connection saved",
  "connection.removed": "Connection removed",
  "share.published": "Share link made",
  "watch.activated": "Watch started",
  "watch.resumed": "Watch resumed",
  "watch.paused": "Watch paused",
  "watch.deleted": "Watch deleted",
  "watch.withdrawn": "Watch withdrawn",
  "watch.callback_stopped": "Watch stopped telling a site",
  "action.attempt": "Action on a site",
  "receipt.checked": "Receipt checked",
  "push.subscribed": "Notifications turned on",
  "push.removed": "Notifications turned off",
  "compare.run": "Sites compared",
  "package.checked": "Agent package checked",
  "dashboard.created": "Public dashboard turned on",
  "dashboard.revoked": "Public dashboard turned off",
  "report.shared": "Report shared",
  "report.unshared": "Report unshared",
};

export function activityWords(kind) {
  const k = String(kind ?? "");
  if (WORDS[k]) return WORDS[k];
  const words = k.replace(/[._]+/g, " ").trim();
  return words ? words[0].toUpperCase() + words.slice(1) : "Activity";
}

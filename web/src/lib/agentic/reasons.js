// One human sentence per failure reason; the reason code is shown next to it.
export function reasonSentence(reason, detail, networkName) {
  switch (reason) {
    case "https_required":
      return "Only HTTPS addresses can be imported (plain HTTP works only for this computer's own addresses).";
    case "invalid_url":
      return detail || "That isn't a site address. Paste the site address or its network URL.";
    case "consent_denied":
      return detail ? `Stopped: ${detail}. Nothing was sent there.` : "Nothing was sent.";
    case "blocked_by_cors":
      return "The browser couldn't read this site's files. Most often the site doesn't allow other sites to read them (no CORS header).";
    case "manifest_not_found":
      return "No agent-manifest.json at this address.";
    case "manifest_invalid":
      return "The site's agent-manifest.json isn't valid" + (detail ? `: ${detail}` : ".");
    case "network_not_found":
      return `This site has no network named ${networkName ?? ""}.`.replace(" .", ".");
    case "network_invalid":
      return "The network file isn't valid" + (detail ? `: ${detail}` : ".");
    case "network_choice":
      return "This site publishes several networks. Choose one.";
    case "timeout":
      return "The site took too long to answer.";
    case "policy_refused":
      return "Stopped: " + (detail || "it tried to reach a site that isn't allowed.");
    case "not_verified":
      return "W3GENT's server couldn't find your verification code on the site right now. Publish it and check again.";
    case "files_check_failed":
      return "W3GENT's server checked the site's files and some checks failed. Fix them and try again.";
    case "listing_not_found":
      return "This site isn't listed by this workspace.";
    case "model_declined":
      return "You chose not to run it on this model.";
    case "changes_declined":
      return "Nothing was changed. W3GENT keeps the version you reviewed before.";
    case "private_context_leak":
      return "Stopped: this site passed private data it was given on to a partner without naming that field in an allow rule.";
    case "cycle":
      return "Stopped: its agents call each other in a loop (composition cycle).";
    case "over_budget":
      return "Stopped: the run used up its step limit without an answer.";
    case "model_error":
      return "The AI model didn't answer. Try again, or set your own key in AI model settings.";
    case "network_changed":
      return "The site's network changed since you imported it. Import it again to review the change, then test it.";
    case "rate_limited":
      return "This workspace reached today's limit for this. Try again tomorrow.";
    case "too_many_sites":
      return "This workspace holds the maximum number of sites. Remove one first.";
    case "snapshot_too_large":
      return "This site's description is too large for W3GENT to store.";
    case "backend_unavailable":
      return "W3GENT couldn't save this right now. Try again in a moment.";
    default:
      return "Something went wrong" + (detail ? `: ${detail}` : ".");
  }
}

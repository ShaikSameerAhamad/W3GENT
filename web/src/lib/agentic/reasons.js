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
    case "workspace_limit":
      return "Too many new workspaces were created from your network today. Try again tomorrow, or use the browser where you already have one.";
    // Plan 7b: WebAgentica agent packages.
    case "no_agent_package":
      return "This page links no agent package (no <link rel=\"agent-package\">).";
    case "package_link_offsite":
      return "This page's agent package is on another site, so W3GENT didn't follow it. Check that site's address instead.";
    case "package_page_unavailable":
      return "W3GENT couldn't read that page right now.";
    case "package_not_found":
      return "The package the page links isn't there (404).";
    case "package_not_zip":
      return "That file isn't a valid agent package archive.";
    case "package_entry_unsupported":
      return "The archive uses something agent packages don't allow (compression, extra fields, folders or links).";
    case "package_path_unsafe":
      return "The archive holds a file with an unsafe name.";
    case "package_integrity_mismatch":
      return "A file in the package doesn't match its recorded hash, or files are missing or extra.";
    case "package_integrity_not_canonical":
      return "The package's integrity statement isn't in canonical form.";
    case "package_signature_invalid":
      return "The publisher signature doesn't verify for these files.";
    case "package_fingerprint_mismatch":
      return "The package's signing key doesn't match the fingerprint it names.";
    case "package_version_unsupported":
      return "This package uses a format version W3GENT doesn't read (it reads agent.pkg 0.1).";
    case "package_manifest_invalid":
      return "The package's MANIFEST.agent is missing or incomplete.";
    case "package_redirects":
      return "The package address redirects, which W3GENT doesn't follow. Check the address it redirects to instead.";
    case "package_http_error":
      return "The site refused to send the package.";
    case "package_too_large":
      return "The package is larger than W3GENT reads (4 MiB).";
    case "too_many_sites":
      return "This workspace holds the maximum number of sites. Remove one first.";
    case "snapshot_too_large":
      return "This site's description is too large for W3GENT to store.";
    case "reuse_not_allowed":
      return "The provider's declaration doesn't allow reusing this right now, so no share was made.";
    case "origin_not_allowed":
      return "The provider doesn't allow embedding on one of those sites. Writes need exact sites the provider lists.";
    case "invalid_share":
      return "Those settings can't be shared: hosts must be exact site addresses (https://host, no path), and preset inputs can't hold names, emails or other personal details.";
    case "share_not_found":
      return "That share no longer exists.";
    case "share_revoked":
      return "That share was already revoked.";
    case "not_share_owner":
      return "Only the share's owner, or the site's verified owner, can change this share.";
    case "too_many_shares":
      return "This workspace holds the maximum number of active shares. Revoke one first.";
    case "capability_not_found":
      return "That capability isn't in this workspace any more. Read the site's capabilities again.";
    case "invalid_capabilities":
      return "The site's bridge answered with something W3GENT can't store.";
    case "no_bridge":
      return "This site's manifest names no action bridge on its own origin, so it shares no actions.";
    case "bridge_unavailable":
      return "The site's action bridge couldn't be reached from this page.";
    case "manifest_unavailable":
      return "The site's agent-manifest.json couldn't be read.";
    case "not_watchable":
      return "This site doesn't declare any feed that can be watched.";
    case "invalid_watch":
      return "That condition can't be watched: pick a number field, a comparison and a number.";
    case "item_not_found":
      return "That item isn't in the provider's feed.";
    case "field_not_watchable":
      return "The provider doesn't declare that field as a number that can be watched.";
    case "cadence_too_short":
      return "The provider asks to be checked less often than that. Choose a longer interval.";
    case "too_many_watches":
      return "This workspace holds the maximum number of watches. Delete one first.";
    // Open 3: watches on shops that published no W3GENT file.
    case "not_a_product_page":
      return "That isn't a shop's product page. Paste the address of one product, like https://shop.example/product/blue-mug/.";
    case "declared":
      return "This shop publishes its own watch file. Add it on Discover and watch it from its declared feed instead.";
    case "not_readable":
      return "This shop's data can't be read. It may not use WooCommerce, or it keeps its product data private.";
    case "price_range":
      return "This product comes in options at different prices, so there's no single price to watch. Open the option you want on the shop, if it has its own page.";
    case "product_not_found":
      return "The shop doesn't list that product publicly. Check the address on the shop's own page.";
    case "too_many":
      return "This workspace already watches 5 products on shops. Delete one first.";
    case "blocked":
      return "This shop has asked not to be watched by W3GENT.";
    case "watch_not_found":
      return "That watch isn't in this workspace any more.";
    case "feed_unavailable":
      return "The provider's feed couldn't be read right now. Try again in a moment.";
    case "declaration_unavailable":
      return "W3GENT couldn't read the provider's declaration just now. Try again in a moment.";
    case "push_unavailable":
      return "W3GENT's notifications aren't set up on the server right now.";
    case "push_endpoint_not_allowed":
      return "This browser's push service isn't one W3GENT sends to.";
    case "invalid_subscription":
      return "This browser's notification subscription couldn't be read.";
    case "too_many_subscriptions":
      return "Notifications are on in the maximum number of browsers for this workspace. Turn them off in one first.";
    case "backend_unavailable":
      return "W3GENT couldn't save this right now. Try again in a moment.";
    default:
      return "Something went wrong" + (detail ? `: ${detail}` : ".");
  }
}

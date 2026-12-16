import Link from "next/link";
import { PageHead } from "@/components/ui/Panel";
import DocsSearch from "@/components/app/DocsSearch";
import TutorialAgain from "@/components/shell/TutorialAgain";

export default function Docs() {
  return (
    <article className="max-w-3xl space-y-5 text-sm leading-relaxed">
      <PageHead title="Help & docs" meta="How W3GENT works, what it stores, and what it never does.">
        <TutorialAgain />
      </PageHead>
      <DocsSearch>
      <section className="space-y-2">
        <h2 className="font-semibold">What works today</h2>
        <ul className="list-disc space-y-1 pl-5 text-muted">
          <li>W3GENT is itself an Open Agentic Web site: its manifest, network and links are public, and its agents run in your browser.</li>
          <li>Import any agentic site by address, from the official directory or from NANDA Index. W3GENT asks before contacting each site, validates its files with the official runtime, and runs a live test in your browser with a step-by-step trace.</li>
          <li>Save which sites may call which, and copy the settings to paste into your own site.</li>
          <li>A free, limited demo AI works without a key, and you can bring your own key in AI model settings.</li>
          <li>Turn an action a site allows into a share link or an embed for another page. Reads show the provider&apos;s live data; writes open the provider&apos;s own window.</li>
          <li>Watch a public number a site declares, such as a part&apos;s stock. W3GENT checks it even when every tab is closed, alerts you once when your condition becomes true, and offers the provider&apos;s own action after rechecking.</li>
        </ul>
      </section>
      <section className="space-y-2">
        <h2 className="font-semibold">Trust card</h2>
        <p className="text-muted">
          Every site shows who operates it, what it can do, whom it may contact, which private fields it lets cross, which models it says it was tested with, and where its files came from. Each fact is labeled with its source: <em>from its files</em> (the site&apos;s own public files), <em>seen in this browser</em> (W3GENT&apos;s observation), or <em>checked by W3GENT&apos;s server</em> (only the ownership proof). When a site&apos;s files change, W3GENT shows you exactly what changed before saving the new version.
        </p>
      </section>
      <section className="space-y-2">
        <h2 className="font-semibold">Conformance report</h2>
        <p className="text-muted">
          The seven interoperability checks of the Open Agentic Web MVP (§6), for each site: passed, failed, declared but not yet seen, the caller&apos;s job, not observable from outside, or not run yet. Nothing that wasn&apos;t observed is shown as passed. You can share a test&apos;s report as a read-only link and stop sharing it at any time; the link carries the site&apos;s public data and the test&apos;s steps, never your workspace or error text.
        </p>
      </section>
      <section className="space-y-2">
        <h2 className="font-semibold">Proving you run a site</h2>
        <p className="text-muted">
          On a site&apos;s page, open &quot;Prove you run this site&quot; and get a code. Publish it as a line in a text file at <span className="font-mono">&lt;your site&gt;/.well-known/w3gent-verify.txt</span>, then check. W3GENT&apos;s server reads only that one file, over HTTPS, without following redirects or contacting private addresses. The proof belongs to your workspace; remove the code and the next check says not verified.
        </p>
      </section>
      <section id="index-rules" className="space-y-2">
        <h2 className="font-semibold">How the index works</h2>
        <ul className="list-disc space-y-1 pl-5 text-muted">
          <li>W3GENT doesn&apos;t rank sites. Every visitor sees the index in their own shuffled order, kept between visits; &quot;Shuffle again&quot; makes a new one. No site is always first.</li>
          <li>Filters only hide entries; they never reorder the rest. Each entry says why it&apos;s there: in the official directory, listed by its verified owner, files checked by W3GENT&apos;s server, also in NANDA Index.</li>
          <li>A site is listed only when its owner proves control (a code at its <span className="font-mono">/.well-known/w3gent-verify.txt</span>) and W3GENT&apos;s server checks its files: public, valid, readable by other sites (CORS), with a front agent and at least two agents.</li>
          <li>Listings are rechecked daily. A site whose code is gone is hidden at once; one whose files fail twice in a row is hidden until they pass again.</li>
          <li>The whole index is public at <a href="/index.json" className="font-mono text-ember-ink underline underline-offset-4">/index.json</a> under CC0: anyone may copy, filter or rank it their own way. The order of entries in that file has no meaning. A directory entry&apos;s network URL marked <span className="font-mono">networkUrlGuessed</span> comes from the directory&apos;s link, not from the site.</li>
          <li>There is no paid placement, ever.</li>
          <li id="categories">A listed site&apos;s category (Shopping, Repair &amp; services, Travel, Health, Finance, Legal, Security, Developer tools, Other) is chosen by its verified owner in Health → Open index listing. W3GENT never guesses one; sites without one are counted as Uncategorised.</li>
          <li id="tags">The tags on a listed site (at most six) are the names of the actions it declares in its own <span className="font-mono">w3gent.json</span>, read by W3GENT&apos;s server when it lists the site. They never come from descriptions or from W3GENT.</li>
        </ul>
      </section>
      <section id="signed-index" className="space-y-2">
        <h2 className="font-semibold">W3GENT&apos;s signed agent index (WebAgentica)</h2>
        <p className="text-muted">
          W3GENT also publishes its index of verified WebAgentica agent packages as a signed agent index, in WebAgentica&apos;s own format: <a href="/index.agents.json" className="font-mono text-ember-ink underline underline-offset-4">/index.agents.json</a>, signed with W3GENT&apos;s Ed25519 key at <a href="/index.agents.pub.pem" className="font-mono text-ember-ink underline underline-offset-4">/index.agents.pub.pem</a>. It lists only packages that verified, on sites in W3GENT&apos;s public listing, in neutral order. The key&apos;s fingerprint is <span className="font-mono break-all">sha256:a14f8986018d38713e3f5ee2c969dfd92ebaba7422c844c949fa79df4709a2ec</span>. To search it from the WebAgentica Chrome Agent Browser, add the index URL in Settings → Search and pin that key. An index is metadata, never authority: the browser verifies each package itself when it opens it.
        </p>
      </section>
      <section id="nanda" className="space-y-2">
        <h2 className="font-semibold">Registering in NANDA Index</h2>
        <p className="text-muted">
          NANDA Index is an open registry of agents. To be listed there, create an account at nandaindex.org, register your organization, and prove your domain with NANDA&apos;s DNS TXT challenge (or verify by email for a personal organization). W3GENT can&apos;t do this for you: it needs your own account and your domain. Once your domain is in NANDA Index, W3GENT shows &quot;also in NANDA Index&quot; on your entry.
        </p>
      </section>
      <section id="your-site" className="space-y-2">
        <h2 className="font-semibold">Your site on W3GENT</h2>
        <p className="text-muted">
          Add your site once and it gets its own area: Overview, Actions &amp; kit, and Health. W3GENT&apos;s server checks the files other sites read (HTTPS, the manifest, the network file, CORS and the agents) when you add the site and again every day, and the header shows the result. The full test runs your agents once in your own browser, on your AI model.
        </p>
        <ul className="list-disc space-y-1 pl-5 text-muted">
          <li>Sites you verified are &quot;Your sites&quot;. Sites you added only to watch, test or compare are &quot;Following&quot;, with their public facts only.</li>
          <li>To verify, publish the one-line code W3GENT gives you at your site&apos;s /.well-known/w3gent-verify.txt and check it. Verification unlocks who&apos;s waiting, who calls you and the public dashboard.</li>
          <li>The public dashboard is off by default. Turned on, anyone with its link sees the site&apos;s health; a new link replaces the old one, and it pauses if the verification stops holding.</li>
        </ul>
      </section>
      <section id="whos-waiting" className="space-y-2">
        <h2 className="font-semibold">Who&apos;s waiting</h2>
        <p className="text-muted">
          For a site you verified, W3GENT counts the workspaces watching each item your declaration makes watchable: how many, how many joined today, the conditions they use, and where the watches were started. Counts only: a number under 3 shows as &quot;fewer than 3&quot;, an item with fewer than 3 watchers isn&apos;t named, and no one&apos;s identity or data is shared. Watch feeds are declared per origin, so this is shown for sites at the root of their origin.
        </p>
        <p className="text-muted">
          To show the same counts in your own admin, create a demand key on Who&apos;s waiting. W3GENT shows it once and keeps only its hash; a new key replaces the old one, and a key stops working when your verification does. Your server asks for it like this:
        </p>
        <pre className="overflow-x-auto rounded-lg bg-well p-3 font-mono text-xs">{`curl -H "Authorization: Bearer w3dk_YOUR_KEY" \
  "https://w3gent.vercel.app/api/public/demand?origin=https%3A%2F%2Fyour-site.example"`}</pre>
      </section>
      <section id="callers" className="space-y-2">
        <h2 className="font-semibold">Callers</h2>
        <p className="text-muted">
          A call is one run of one of your site&apos;s actions by a caller. Through W3GENT, that&apos;s a share link or embed run of a read, and a write outcome (confirmed, cancelled or unknown) from a share link, an embed or a watch alert. Starting a watch, or an alert firing, isn&apos;t a call. Calls are kept as daily totals for 90 days, never one row per call, and a calling site with fewer than 3 calls in the period is folded into &quot;Other sites&quot;. W3GENT can count only what passes through it; calls made straight to your bridge from other sites are counted only with the call hook.
        </p>
      </section>
      <section id="kit" className="space-y-2">
        <h2 className="font-semibold">Export kit and call hook</h2>
        <p className="text-muted">
          Actions &amp; kit builds files in your browser from the actions your bridge shares: a SKILL.md with exact schemas for coding agents, the WebMCP snippet from upstream pull request #107 (Chromium only, behind a trial or a flag), an MCP server starter whose reads you fill in and whose writes only link to your page, and a w3gent.json you can adjust. Every site you added can preview them.
        </p>
        <p className="text-muted">
          A verified site also gets <span className="font-mono">bridge/w3gent-calls.js</span>. It wraps your bridge actions and sends totals to W3GENT: calling origin, action, effect, outcome and a duration bucket, never arguments or results. Its key is public and counts only reports from your site&apos;s own origin, so treat the numbers like any browser analytics. A site&apos;s reports are capped at 500 a day; over a limit they are dropped and Callers says so. If your bridge pages send a Content-Security-Policy, add https://w3gent.vercel.app to <span className="font-mono">connect-src</span>.
        </p>
      </section>
      <section id="callbacks" className="space-y-2">
        <h2 className="font-semibold">Hearing back when your watch fires</h2>
        <p className="text-muted">
          If your site starts watches on W3GENT, add <span className="font-mono">{'"events": { "endpoint": "https://your.site/…" }'}</span> to your <span className="font-mono">/.well-known/w3gent.json</span> (your own origin). W3GENT&apos;s window then asks the visitor, unticked, whether to tell you. If they tick it, <span className="font-mono">start_watch</span> answers with a random <span className="font-mono">callbackRef</span>, and when the watch fires W3GENT posts one event with that reference, the item, the numbers and the follow-up action. No personal data. It is signed with Ed25519 over the RFC 8785 canonical body (headers <span className="font-mono">w3gent-signature</span>, <span className="font-mono">w3gent-key</span>); the key is at <a className="underline" href="/events.pub.pem">/events.pub.pem</a>. Answer 2xx; 410 stops it. Check <span className="font-mono">sentAt</span> and ignore ids you&apos;ve seen.
        </p>
      </section>
      <section id="events" className="space-y-2">
        <h2 className="font-semibold">Events for your agents (experimental)</h2>
        <p className="text-muted">
          W3GENT serves MCP Events (<span className="font-mono">io.modelcontextprotocol/events</span>, SEP-3415, protocol 2026-07-28) at <span className="font-mono">/mcp</span>. Each listed site&apos;s declared watchable feed is one event type, named <span className="font-mono">w3gent.&lt;host&gt;.&lt;action&gt;</span>; <span className="font-mono">events/list</span> shows them. An event says an item was added, changed or removed, with the site&apos;s declared safe fields now and the ones that changed before. W3GENT reads a feed only while someone listens, and never faster than the site declares. A poll reads the site right away when that&apos;s allowed, so a change made a moment ago shows on the first ask.
        </p>
        <p className="text-muted">
          <strong>Poll</strong> with no sign-in: <span className="font-mono">events/poll</span> with <span className="font-mono">cursor: null</span> starts from now (add <span className="font-mono">maxAgeMs</span> to replay up to 7 days), then pass back the cursor you get. At most 50 events a time; <span className="font-mono">truncated</span> says you missed some. Filter with <span className="font-mono">arguments</span>: <span className="font-mono">kinds</span>, one <span className="font-mono">item</span>, or a <span className="font-mono">condition</span> (field, op, value), which fires when it becomes true, like a watch.
        </p>
        <p className="text-muted">
          <strong>Webhooks</strong> need sign-in: an API key from Settings, Developer access (<span className="font-mono">Authorization: Bearer w3k_…</span>), or OAuth, which apps like ChatGPT start on their own and you approve in this browser. <span className="font-mono">events/subscribe</span> takes <span className="font-mono">{'delivery: { mode: "webhook", url, secret }'}</span> with an https address and a <span className="font-mono">whsec_</span> secret. W3GENT first posts a signed challenge your endpoint must echo, then each matching event, signed with Standard Webhooks (<span className="font-mono">webhook-id</span>, <span className="font-mono">webhook-timestamp</span>, <span className="font-mono">webhook-signature</span>). Answer 2xx; 410 ends the subscription. A failed send is retried 5 times over about 8 minutes; after that, poll from the event&apos;s cursor. Subscribe again before <span className="font-mono">refreshBefore</span> (at most 30 days) to keep it. Up to 10 webhooks per workspace, and 20 new ones a day. Push delivery (<span className="font-mono">events/stream</span>) isn&apos;t offered.
        </p>
        <p className="text-muted">
          <strong>Chat apps</strong> that call only tools, like ChatGPT, get the same as four tools: <span className="font-mono">list_events</span>, <span className="font-mono">poll_events</span> (the last 24 hours without a cursor, or <span className="font-mono">sinceHours</span> up to 168), <span className="font-mono">subscribe_webhook</span> and <span className="font-mono">unsubscribe_webhook</span>. Same events, filters, limits and sign-in.
        </p>
      </section>
      <section id="pairs" className="space-y-2">
        <h2 className="font-semibold">Watching two things together</h2>
        <p className="text-muted">
          When two sites in your workspace publish watchable feeds, Watches offers &quot;Watch two things together&quot;: for example a part in stock at one and a repair slot within 2 days at another. You get one alert, only when both are true at once, with a two-step plan. Each step is rechecked and confirmed in that site&apos;s own window, and each keeps its own receipt. A side that is paused, failing or out of date counts as not true.
        </p>
      </section>
      <section id="owner-alerts" className="space-y-2">
        <h2 className="font-semibold">Owner alerts</h2>
        <p className="text-muted">
          Every hour W3GENT&apos;s server re-checks the files of verified sites whose last check is older than 20 hours, and notes what changed: a check that started failing, files that changed, an item reaching 3, 10, 25, 50 or 100 people waiting, a new calling site. If notifications are on in this browser, you get at most one a day per site, bundling them; the Overview lists them under &quot;Since your last visit&quot;. Turn them off per site in Settings, Notifications.
        </p>
      </section>
      <section id="inbox" className="space-y-2">
        <h2 className="font-semibold">Inbox and the installable app</h2>
        <p className="text-muted">
          The Inbox is where W3GENT&apos;s background agents report: alerts, the alerts still waiting for you (7 days, until you act or choose &quot;Not now&quot;), and provider receipts. W3GENT installs as an app on Android and desktop Chrome (and on iPhone or iPad from Safari&apos;s Share menu), opens on the Inbox, and shows an offline page when there&apos;s no connection. It keeps only that page and one icon on your device, never your data.
        </p>
      </section>
      <section id="receipts" className="space-y-2">
        <h2 className="font-semibold">Receipts and check links</h2>
        <p className="text-muted">
          Receipts lists every provider receipt you got through W3GENT, from watch alerts and share links. W3GENT never holds the booking or order; it can ask the provider&apos;s own check link whether the receipt stands, and keeps only the provider&apos;s status word. A receipt from an alert also keeps what was true when you confirmed: the value, its revision and source time, and the hash of the provider&apos;s declaration. Export saves them all as JSON, anchored to your activity log.
        </p>
        <p className="text-muted">
          Providers: your window&apos;s success result may include <span className="font-mono">verifyUrl</span>, on your own origin over HTTPS, at most 500 characters. W3GENT reads it from its server (8 seconds, 4 KB, no redirects) and expects <span className="font-mono">{"{ \"ok\": true, \"reference\": \"<the same reference>\", \"status\": \"<40 chars or fewer>\" }"}</span>, or <span className="font-mono">{"{ \"ok\": false }"}</span> when you have no such receipt. Answer status only: no names, emails or amounts.
        </p>
      </section>
      <section id="drift-guard" className="space-y-2">
        <h2 className="font-semibold">Drift Guard</h2>
        <p className="text-muted">
          When a watch starts, W3GENT saves fingerprints of the provider&apos;s manifest, network file and declaration. When you open its alert, your browser reads them again and compares. If anything changed, the alert lists what, and the provider&apos;s window opens only after you tick &quot;I&apos;ve reviewed these changes&quot;. If the files can&apos;t be read, you&apos;re told and asked the same.
        </p>
      </section>
      <section id="reuse" className="space-y-2">
        <h2 className="font-semibold">Share links and embeds</h2>
        <p className="text-muted">
          On a site&apos;s Actions &amp; kit page, read which actions a site&apos;s bridge shares (W3GENT asks first, and asks in your browser). Each one shows what its provider allows: reuse as a read, as a write, or not at all, and on which host pages. Create a share to get a link, an iframe and a small snippet for another site. A read embed asks the provider&apos;s own bridge for live data every time it opens; a write embed opens the provider&apos;s own window, where the visitor confirms and the provider keeps the receipt. W3GENT never sees what the visitor types there.
        </p>
        <ul className="list-disc space-y-1 pl-5 text-muted">
          <li>W3GENT re-reads the provider&apos;s declaration every time a share is made or an embed opens. If it can&apos;t, the embed is off until it can.</li>
          <li>An embed frames only on the host pages both the share and the provider allow; anywhere else the browser refuses it.</li>
          <li>The share&apos;s owner can pause or revoke it. So can the site&apos;s verified owner, whoever made the share. A revoked link says so and does nothing.</li>
          <li>An embed on another site has no W3GENT workspace. Its viewer sees their own reference only on that page; the share&apos;s owner sees counts only, as reported by viewers&apos; browsers.</li>
        </ul>
      </section>
      <section id="declaration" className="space-y-2">
        <h2 className="font-semibold">Declaring what may be reused</h2>
        <p className="text-muted">
          A provider publishes <span className="font-mono">/.well-known/w3gent.json</span> on its own origin, with CORS <span className="font-mono">*</span>, following the open schema in W3GENT&apos;s <a className="underline" href="https://github.com/ShaikSameerAhamad/W3GENT/blob/main/community/README.md">community pieces</a> (Apache-2.0). For each action: <span className="font-mono">reuse</span> (none, read or write) and <span className="font-mono">embed_origins</span> (exact host pages, or <span className="font-mono">*</span> for reads). Once a declaration is published, actions it doesn&apos;t list aren&apos;t reusable. With no declaration, a site&apos;s shared reads may be reused anywhere and its writes never. Edit the file and every share follows; no W3GENT account is needed.
        </p>
      </section>
      <section id="watches" className="space-y-2">
        <h2 className="font-semibold">Watches: agents need not be chatbots</h2>
        <p className="text-muted">
          An agent doesn&apos;t have to be something you chat with. A watch is an agent that works while you&apos;re away: you tell it once what you&apos;re waiting for, and it asks you before anything happens.
        </p>
        <ul className="list-disc space-y-1 pl-5 text-muted">
          <li>You pick an item of a feed a provider declares, a number field, a comparison such as stock &gt; 0, and how often to check (never more often than the provider allows).</li>
          <li>W3GENT&apos;s server reads only that public feed, on that schedule, even with every W3GENT tab closed. It never runs agents and never holds your keys.</li>
          <li>Activating a watch records how things are now; you&apos;re alerted only when the condition becomes true after being false, once per change.</li>
          <li>Alerts arrive as a browser notification (turn it on in Settings) and always appear on Watches. A notification says what changed and when; it never reserves anything.</li>
          <li>Opening an alert rechecks the feed in your browser. If the condition no longer holds, W3GENT says so and offers nothing. If it still holds, the provider&apos;s own window opens for its follow-up action, where you confirm; the provider keeps the receipt. A lost answer is &quot;unknown&quot; and is never retried.</li>
          <li>When W3GENT can&apos;t read a feed it retries less often and marks the watch stale after three missed checks. Email alerts aren&apos;t available yet.</li>
        </ul>
      </section>
      <section id="watchable" className="space-y-2">
        <h2 className="font-semibold">Making a feed watchable</h2>
        <p className="text-muted">
          Add a <span className="font-mono">watch</span> block to a read action in your <span className="font-mono">/.well-known/w3gent.json</span> declaration: the feed&apos;s URL on your own origin, the item key, the safe fields with their types, the minimum time between checks (at least 60 seconds), and optionally the action to offer on a match. The feed is public JSON with CORS <span className="font-mono">*</span>: an array of items, <span className="font-mono">{"{ items, revision, updatedAt }"}</span>, or a <a className="underline" href="https://jsonfeed.org">JSON Feed</a> (the item key is <span className="font-mono">id</span> and the numbers go in each item&apos;s <span className="font-mono">_w3gent</span> object). See the <a className="underline" href="https://github.com/ShaikSameerAhamad/W3GENT/blob/main/community/README.md">community pieces</a> and the <a className="underline" href="https://github.com/ShaikSameerAhamad/W3GENT/blob/main/community/schemas/watch-condition.v1.schema.json">condition schema</a>.
        </p>
        <p className="text-muted">
          <Link className="underline" href="/watchable">Make your site watchable</Link> writes the file for you and tests it, with no account. The same test runs from a terminal with <span className="font-mono">community/watchable/cli.mjs</span>. The optional <span className="font-mono">{"<w3gent-watch>"}</span> button opens W3GENT, where the visitor confirms the watch; your site gets no visitor details.
        </p>
      </section>
      <section id="shop-watches" className="space-y-2">
        <h2 className="font-semibold">Watching a shop that declared nothing</h2>
        <p className="text-muted">
          You can paste a product page from a WooCommerce shop and watch its price or whether it&apos;s in stock. W3GENT&apos;s server reads only that one product from the shop&apos;s public Store API, at most every 15 minutes. These watches are labelled &quot;Not declared by this shop&quot;: the shop didn&apos;t publish this data for W3GENT. An alert links to the shop&apos;s own page, where you check it and finish. There is no action and no receipt. W3GENT refuses products with options or price ranges, and anything it can&apos;t read clearly. A shop that declares itself is always watched through its own file instead.
        </p>
        <p className="text-muted">
          Run a shop and don&apos;t want this? <a className="underline" href="https://github.com/ShaikSameerAhamad/W3GENT/issues/new?title=Block%20my%20shop">Open an issue</a> with your shop&apos;s address; once it&apos;s blocked, every watch of it is withdrawn and no new one can start. Or publish <span className="font-mono">/.well-known/w3gent.json</span> (see <a className="underline" href="#watchable">Making a feed watchable</a>): then W3GENT uses only what you declare.
        </p>
      </section>
      <section id="called-by-others" className="space-y-2">
        <h2 className="font-semibold">Calling W3GENT from your site</h2>
        <p className="text-muted">
          W3GENT is an agentic site other sites can call. Add the partner network <span className="font-mono">https://w3gent.vercel.app/w3gent</span> to your agent&apos;s tools and its origin to your <span className="font-mono">allowed_peers</span>. After your visitor allows it on the consent card, W3GENT&apos;s bridge shares two actions with your page:
        </p>
        <ul className="list-disc space-y-1 pl-5 text-muted">
          <li>
            <span className="font-mono">list_public_watchable</span>, for every site: what a provider lets people watch, read only from the provider&apos;s own public declaration.
          </li>
          <li>
            <span className="font-mono">start_watch</span>, only for the sites W3GENT lists (Mendwell and VoltParts today; adding one is a configuration change). It opens in W3GENT&apos;s own window, which names your site, shows what will be checked and asks the visitor to confirm. Your agent gets back only the watch&apos;s id and a summary, never the visitor&apos;s W3GENT workspace, and nothing is reserved.
          </li>
        </ul>
        <p className="text-muted">The watch then works like any other: W3GENT&apos;s server checks it with every tab closed, and the visitor&apos;s alert opens in W3GENT, where it rechecks before anything is offered.</p>
      </section>
      <section id="agents" className="space-y-2">
        <h2 className="font-semibold">For other agents: MCP, A2A, check API and badge</h2>
        <p className="text-muted">
          Any agent can use W3GENT&apos;s public abilities without an account: search the open index, check a site&apos;s agent files, list what a provider lets people watch, and prepare a watch. Preparing a watch creates nothing: it returns a link to W3GENT&apos;s page where a person confirms. No model runs behind these addresses, and none of them can reach a workspace.
        </p>
        <p className="text-muted">MCP (Streamable HTTP, no login):</p>
        <pre className="overflow-x-auto rounded-lg border border-white/10 p-3 text-xs"><code>{"claude mcp add --transport http w3gent https://w3gent.vercel.app/mcp"}</code></pre>
        <p className="text-muted">
          A2A 1.0 (JSON-RPC): the card is at <a className="underline" href="/.well-known/agent-card.json"><span className="font-mono">/.well-known/agent-card.json</span></a>. Send <span className="font-mono">search &lt;words&gt;</span>, <span className="font-mono">check &lt;address&gt;</span>, <span className="font-mono">watchable &lt;origin&gt;</span>, or a data part with a skill and its input.
        </p>
        <p className="text-muted">The file check as JSON, and as a badge for a README:</p>
        <pre className="overflow-x-auto rounded-lg border border-white/10 p-3 text-xs"><code>{"https://w3gent.vercel.app/api/v1/check?site=https://your.site\n![W3GENT files check](https://w3gent.vercel.app/badge.svg?site=https://your.site)"}</code></pre>
        <p className="text-muted">
          The check reads a site&apos;s public agent files and nothing else. It does not run the site&apos;s agents, and a pass is not a certification. A pass is reused for 6 hours and a fail for 10 minutes; the badge reuses a pass for up to a day and shows its date; when no fresh check is allowed it shows the last one it has, however old, still dated. Requests are limited per caller, per checked site and per day. W3GENT&apos;s manifest says <span className="font-mono">agent_mcp.available: true</span> for these tools only: there is no remote chat with W3GENT&apos;s agents, and no authenticated MCP yet.
        </p>
      </section>
      <section className="space-y-2">
        <h2 className="font-semibold">Security model, in brief</h2>
        <ul className="list-disc space-y-1 pl-5 text-muted">
          <li>Your workspace is identified by a random cookie that page scripts can&apos;t read; the server stores only its hash.</li>
          <li>The free AI key stays on W3GENT&apos;s server. A key you bring stays in your browser and goes only to your chosen provider.</li>
          <li>W3GENT asks before contacting any other site, including a redirect or a network file hosted elsewhere, and its pages use a strict content-security policy.</li>
          <li>Live tests give the tested site a private field; if it reaches a partner, the test fails.</li>
          <li>Embeds run in an isolated frame on W3GENT&apos;s origin and talk to the host page only through a versioned message envelope with an origin and nonce check, carrying status words, never references or inputs.</li>
        </ul>
      </section>
      <section id="interop" className="space-y-2">
        <h2 className="font-semibold">Credits and interoperability</h2>
        <p data-testid="webagentica-credit" className="text-muted">
          W3GENT reads WebAgentica agent packages (format 0.1) and publishes a WebAgentica signed agent index. WebAgentica is a research prototype by MIT Media Lab&apos;s Project NANDA and USI (Apache-2.0,{" "}
          <a href="https://github.com/projnanda/webagentica" className="underline" rel="noopener">
            github.com/projnanda/webagentica
          </a>
          ). W3GENT is independent: not official, not partnered, and it runs no packages. Concepts such as signed packages, run plans and &apos;requirements are not permissions&apos; are theirs.
        </p>
        <p className="text-muted">W3GENT runs on Cognizant&apos;s Open Agentic Web runtime and cross-references the NANDA Index. Third-party notices are in the repository&apos;s NOTICE file.</p>
      </section>
      <section id="specs" className="space-y-2">
        <h2 className="font-semibold">Specifications</h2>
        <ul className="list-disc space-y-1 pl-5 text-muted">
          <li>
            <a className="underline" href="https://github.com/cognizant-ai-labs/agentic-web">The Open Agentic Web specification and runtime</a> (W3GENT runs the pinned runtime)
          </li>
          <li>
            <a className="underline" href="https://github.com/ShaikSameerAhamad/W3GENT/blob/main/docs/superpowers/specs/2026-11-23-w3gent-design.md">W3GENT&apos;s product design</a>
          </li>
          <li>
            <a className="underline" href="https://github.com/ShaikSameerAhamad/W3GENT/blob/main/community/schemas/capabilities.v1.schema.json">The reuse declaration schema</a>
          </li>
        </ul>
      </section>
      </DocsSearch>
    </article>
  );
}

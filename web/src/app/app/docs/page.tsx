export default function Docs() {
  return (
    <article className="space-y-5 text-sm leading-relaxed">
      <h1 className="text-2xl font-semibold tracking-tight">Docs</h1>
      <section className="space-y-2">
        <h2 className="font-semibold">What works today</h2>
        <ul className="list-disc space-y-1 pl-5 text-muted">
          <li>W3GENT is itself an Open Agentic Web site: its manifest, network and links are public, and its agents run in your browser.</li>
          <li>Import any agentic site by address, from the official directory or from NANDA Index. W3GENT asks before contacting each site, validates its files with the official runtime, and runs a live test in your browser with a step-by-step trace.</li>
          <li>Save which sites may call which, and copy the settings to paste into your own site.</li>
          <li>A free, limited demo AI works without a key, and you can bring your own key in AI model settings.</li>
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
          <li>The whole index is public at <a href="/index.json" className="font-mono text-vermilion underline underline-offset-4">/index.json</a> under CC0: anyone may copy, filter or rank it their own way.</li>
          <li>There is no paid placement, ever.</li>
        </ul>
      </section>
      <section id="nanda" className="space-y-2">
        <h2 className="font-semibold">Registering in NANDA Index</h2>
        <p className="text-muted">
          NANDA Index is an open registry of agents. To be listed there, create an account at nandaindex.org, register your organization, and prove your domain with NANDA&apos;s DNS TXT challenge (or verify by email for a personal organization). W3GENT can&apos;t do this for you: it needs your own account and your domain. Once your domain is in NANDA Index, W3GENT shows &quot;also in NANDA Index&quot; on your entry.
        </p>
      </section>
      <section className="space-y-2">
        <h2 className="font-semibold">Security model, in brief</h2>
        <ul className="list-disc space-y-1 pl-5 text-muted">
          <li>Your workspace is identified by a random cookie that page scripts can&apos;t read; the server stores only its hash.</li>
          <li>The free AI key stays on W3GENT&apos;s server. A key you bring stays in your browser and goes only to your chosen provider.</li>
          <li>W3GENT asks before contacting any other site, including a redirect or a network file hosted elsewhere, and its pages use a strict content-security policy.</li>
          <li>Live tests give the tested site a private field; if it reaches a partner, the test fails.</li>
        </ul>
      </section>
      <section className="space-y-2">
        <h2 className="font-semibold">Coming next</h2>
        <p className="text-muted">An open, neutral index of agentic sites with published ordering rules, comparing answers across sites, reusable capabilities, and watches that end in an approved action.</p>
      </section>
    </article>
  );
}

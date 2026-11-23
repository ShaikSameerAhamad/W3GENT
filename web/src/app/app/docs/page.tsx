export default function Docs() {
  return (
    <article className="space-y-5 text-sm leading-relaxed">
      <h1 className="text-2xl font-semibold tracking-tight">Docs</h1>
      <section className="space-y-2">
        <h2 className="font-semibold">What works today</h2>
        <ul className="list-disc space-y-1 pl-5 text-muted">
          <li>W3GENT is itself an Open Agentic Web site: its manifest, network and links are public, and its agents run in your browser.</li>
          <li>The W3GENT agent hands your request to a specialist that reads this browser&apos;s workspace and its activity.</li>
          <li>A free, limited demo AI works without a key, and you can bring your own key in AI model settings.</li>
        </ul>
      </section>
      <section className="space-y-2">
        <h2 className="font-semibold">Security model, in brief</h2>
        <ul className="list-disc space-y-1 pl-5 text-muted">
          <li>Your workspace is identified by a random cookie that page scripts can&apos;t read; the server stores only its hash.</li>
          <li>The free AI key stays on W3GENT&apos;s server. A key you bring stays in your browser and goes only to your chosen provider.</li>
          <li>W3GENT asks before contacting any other site, and its pages use a strict content-security policy.</li>
        </ul>
      </section>
      <section className="space-y-2">
        <h2 className="font-semibold">Coming next</h2>
        <p className="text-muted">Discovering and verifying agentic sites, reusable capabilities, and watches that end in an approved action.</p>
      </section>
    </article>
  );
}

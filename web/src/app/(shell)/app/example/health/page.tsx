"use client";
import ExampleFrame from "@/components/example/ExampleFrame";
import { checkTitle } from "@/lib/app/site-health.js";
import { SectionHead } from "@/components/ui/Panel";
import Status from "@/components/ui/Status";

export default function ExampleHealth() {
  return (
    <ExampleFrame page="Health">
      {(x) => (
        <div className="space-y-6">
          <div className="grid gap-3 tab:grid-cols-3">
            <div className="u-pn p-4">
              <p className="text-xs text-faint">Files other sites read</p>
              <p className="mt-1.5 text-lg font-semibold">{x.checks.length ? `${x.checks.filter((c) => c.status === "passed").length} of ${x.checks.length} pass` : "Not checked yet"}</p>
            </div>
            <div className="u-pn p-4">
              <p className="text-xs text-faint">Owner</p>
              <p className="mt-1.5 text-lg font-semibold">{x.verified ? "Verified owner" : "Not verified"}</p>
            </div>
            <div className="u-pn p-4">
              <p className="text-xs text-faint">Open index</p>
              <p className="mt-1.5 text-lg font-semibold">{x.listed ? "Listed in the open index" : "Not listed"}</p>
            </div>
          </div>
          {x.checks.length ? (
            <section>
              <SectionHead title="The checks" />
              <ul className="u-pn u-rows">
                {x.checks.map((c) => (
                  <li key={c.id} data-testid="example-check" className="u-r">
                    <span className="min-w-0 flex-1">{checkTitle(c.id)}</span>
                    <Status tone={c.status === "passed" ? "ok" : "warn"}>{c.status === "passed" ? "Passes" : "Fails"}</Status>
                  </li>
                ))}
              </ul>
            </section>
          ) : null}
          {x.checkedAt ? <p className="text-xs text-faint">Checked by W3GENT&apos;s server on {new Date(x.checkedAt).toLocaleString()}. W3GENT checks files; it doesn&apos;t vouch for the site.</p> : null}
        </div>
      )}
    </ExampleFrame>
  );
}

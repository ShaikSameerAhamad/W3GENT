"use client";
import { useState } from "react";
import { Button } from "@/components/ui/Button";
import { Tabs } from "@/components/ui/Tabs";
import Sheet from "@/components/ui/Sheet";
import Menu from "@/components/ui/Menu";
import Toggle from "@/components/ui/Toggle";
import RelTime from "@/components/ui/RelTime";

export default function KitPreview() {
  const [tab, setTab] = useState("one");
  const [sheet, setSheet] = useState(false);
  const [on, setOn] = useState(false);
  const [at] = useState(() => new Date(Date.now() - 6 * 60_000).toISOString());
  return (
    <main className="u-app space-y-8 p-8">
      <Tabs label="Kit tabs" value={tab} onChange={setTab} items={[{ key: "one", label: "One" }, { key: "two", label: "Two" }, { key: "three", label: "Three" }]}>
        {tab === "one" ? "Panel one" : tab === "two" ? "Panel two" : "Panel three"}
      </Tabs>
      <Button onClick={() => setSheet(true)}>Open sheet</Button>
      <Sheet open={sheet} onClose={() => setSheet(false)} title="Kit sheet">
        <Button>Inside</Button>
      </Sheet>
      <Menu label="Open menu" trigger="Menu" triggerClass="u-b">
        <button type="button" role="menuitem">First</button>
        <button type="button" role="menuitem">Second</button>
      </Menu>
      <Toggle label="Kit toggle" checked={on} onChange={setOn} />
      <RelTime at={at} testId="kit-time" />
    </main>
  );
}

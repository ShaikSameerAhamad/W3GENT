"use client";
import { TOUR_EVENT } from "@/components/shell/Tutorial";

export default function TutorialAgain() {
  return (
    <button type="button" onClick={() => window.dispatchEvent(new Event(TOUR_EVENT))} className="u-b">
      Replay the tutorial
    </button>
  );
}

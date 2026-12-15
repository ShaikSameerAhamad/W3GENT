"use client";
// Temporary until the Waits redesign (refine Task 12): /app/wait (the picks) and /app/wait/new (the
// confirm screen, which needs ?pick= or ?site=) both live here now.
import { Suspense } from "react";
import { useSearchParams } from "next/navigation";
import WaitDoor from "@/components/wait/WaitDoor";
import Confirm from "../../wait/new/page";

function Pick() {
  const params = useSearchParams();
  return params.get("pick") || params.get("site") ? <Confirm /> : <WaitDoor />;
}

export default function NewWait() {
  return (
    <Suspense>
      <Pick />
    </Suspense>
  );
}

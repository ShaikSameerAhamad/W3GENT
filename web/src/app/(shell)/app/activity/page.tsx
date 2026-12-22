"use client";
import { useEffect } from "react";
import { useRouter } from "next/navigation";
import Skeleton from "@/components/app/Skeleton";

// Activity moved into Settings.
export default function ActivityMoved() {
  const router = useRouter();
  useEffect(() => router.replace("/app/settings#activity"), [router]);
  return <Skeleton lines={3} className="mt-6" />;
}

import type { Metadata } from "next";
import { Suspense } from "react";
import { getCharts } from "@/lib/charts";
import { FindClient } from "./FindClient";

export const metadata: Metadata = { title: "Find music for my reel · ClearCue" };

export default async function FindPage() {
  const [india, us] = await Promise.all([getCharts("in"), getCharts("us")]);
  return (
    <Suspense>
      <FindClient charts={{ in: india, us }} />
    </Suspense>
  );
}

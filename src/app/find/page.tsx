import type { Metadata } from "next";
import { getCharts } from "@/lib/charts";
import { FindClient } from "./FindClient";

export const metadata: Metadata = { title: "Find music for my reel · ClearCue" };

export default async function FindPage() {
  const [india, us] = await Promise.all([getCharts("in"), getCharts("us")]);
  return <FindClient charts={{ in: india, us }} />;
}

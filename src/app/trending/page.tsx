import type { Metadata } from "next";
import { getCharts } from "@/lib/charts";
import { trend } from "@/lib/insights";
import { chartsUpdated } from "@/lib/sound";
import { TrendingClient } from "./TrendingClient";

export const metadata: Metadata = { title: "Trending · ClearCue" };

export default async function TrendingPage() {
  const [india, us] = await Promise.all([getCharts("in"), getCharts("us")]);
  return (
    <TrendingClient
      data={{ in: trend("in", india, us), us: trend("us", us, india) }}
      updated={chartsUpdated()}
    />
  );
}

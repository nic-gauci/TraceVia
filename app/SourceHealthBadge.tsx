"use client";

import { useSourceHealth } from "./lib/use-source-health";

export default function SourceHealthBadge() {
  const { sourceHealth: health } = useSourceHealth();
  const state = !health ? "checking" : health.status === "ok" ? "available" : health.status === "attention" ? "attention" : "degraded";
  const label = state === "checking" ? "Checking sources" : state === "available" ? "Official sources available" : state === "attention" ? "Refresh check due" : "Source issue detected";
  return <span className={`liveBadge ${state}`}><i/> {label}</span>;
}

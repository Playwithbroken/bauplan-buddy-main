import { useState } from "react";

export function useAnalyticsPageState() {
  const [timeRange, setTimeRange] = useState("6months");

  return {
    timeRange,
    setTimeRange,
  };
}

import { Waypoints } from "lucide-react";

import { ComingSoon } from "@/components/coming-soon";

export default function TrafficPoliciesPage() {
  return (
    <ComingSoon
      icon={Waypoints}
      title="Traffic policies"
      description="Traffic policies let you configure complex routing rules — like weighted, latency-based, or geolocation routing — through a visual policy editor, then apply them across multiple records at once."
    />
  );
}

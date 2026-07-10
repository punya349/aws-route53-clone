import { HeartPulse } from "lucide-react";

import { ComingSoon } from "@/components/coming-soon";

export default function HealthChecksPage() {
  return (
    <ComingSoon
      icon={HeartPulse}
      title="Health checks"
      description="Health checks monitor the health and performance of your endpoints, and can automatically fail over DNS traffic away from unhealthy resources."
    />
  );
}

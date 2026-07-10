import { LayoutDashboard } from "lucide-react";

import { ComingSoon } from "@/components/coming-soon";

export default function DashboardPage() {
  return (
    <ComingSoon
      icon={LayoutDashboard}
      title="Dashboard"
      description="Route 53's dashboard gives you an at-a-glance view of your hosted zones, health checks, and any active DNS issues across your AWS account."
    />
  );
}

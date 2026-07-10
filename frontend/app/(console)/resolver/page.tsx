import { Radar } from "lucide-react";

import { ComingSoon } from "@/components/coming-soon";

export default function ResolverPage() {
  return (
    <ComingSoon
      icon={Radar}
      title="Resolver"
      description="Route 53 Resolver enables DNS resolution between your VPCs and on-premises networks, including custom forwarding rules for hybrid environments."
    />
  );
}

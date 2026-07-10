import { UserRound } from "lucide-react";

import { ComingSoon } from "@/components/coming-soon";

export default function ProfilesPage() {
  return (
    <ComingSoon
      icon={UserRound}
      title="Profiles"
      description="Profiles let you associate a consistent set of Resolver rules and DNS Firewall configurations across multiple VPCs in your account."
    />
  );
}

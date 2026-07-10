"use client";

import { useQuery } from "@tanstack/react-query";
import { checkHealth } from "@/lib/api";

export default function Home() {
  const { data, isError } = useQuery({
    queryKey: ["health"],
    queryFn: checkHealth,
  });

  const connected = data?.status === "ok";

  return (
    <div className="flex flex-1 items-center justify-center">
      <p className="text-lg font-medium">
        Backend: {isError ? "unreachable" : connected ? "connected" : "checking..."}
      </p>
    </div>
  );
}

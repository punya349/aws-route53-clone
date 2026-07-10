"use client";

import { useQuery } from "@tanstack/react-query";
import { getMe } from "@/lib/api";

export const authQueryKey = ["auth", "me"] as const;

export function useAuth() {
  const { data, isLoading, isError } = useQuery({
    queryKey: authQueryKey,
    queryFn: getMe,
    retry: false,
  });

  return {
    user: data ?? null,
    isAuthenticated: Boolean(data),
    isLoading,
    isError,
  };
}

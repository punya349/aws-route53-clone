import type { HostedZone, PaginatedResponse, Record, User } from "@/lib/types";

const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8000";

async function fetchJson<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${API_BASE_URL}${path}`, {
    credentials: "include",
    headers: { "Content-Type": "application/json" },
    ...init,
  });

  if (!res.ok) {
    const body = await res.json().catch(() => null);
    throw new Error(body?.detail ?? `Request failed: ${res.status}`);
  }

  if (res.status === 204) {
    return undefined as T;
  }

  return res.json() as Promise<T>;
}

export function checkHealth(): Promise<{ status: string }> {
  return fetchJson<{ status: string }>("/health");
}

export function login(email: string, password: string): Promise<User> {
  return fetchJson<User>("/api/auth/login", {
    method: "POST",
    body: JSON.stringify({ email, password }),
  });
}

export function logout(): Promise<void> {
  return fetchJson<void>("/api/auth/logout", { method: "POST" });
}

export function getMe(): Promise<User> {
  return fetchJson<User>("/api/auth/me");
}

// Minimal typed placeholders — Phase 4/5 extend these with search/pagination
// params and add the create/update/delete mutations.
export function getHostedZones(): Promise<PaginatedResponse<HostedZone>> {
  return fetchJson<PaginatedResponse<HostedZone>>("/api/hosted-zones");
}

export function getRecords(zoneId: string): Promise<PaginatedResponse<Record>> {
  return fetchJson<PaginatedResponse<Record>>(`/api/hosted-zones/${zoneId}/records`);
}

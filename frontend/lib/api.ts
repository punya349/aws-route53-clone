import type {
  HostedZone,
  ImportSummary,
  PaginatedResponse,
  Record,
  RecordType,
  User,
  ZoneType,
} from "@/lib/types";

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

export interface GetHostedZonesParams {
  search?: string;
  page?: number;
  page_size?: number;
}

export function getHostedZones(
  params: GetHostedZonesParams = {}
): Promise<PaginatedResponse<HostedZone>> {
  const query = new URLSearchParams();
  if (params.search) query.set("search", params.search);
  if (params.page) query.set("page", String(params.page));
  if (params.page_size) query.set("page_size", String(params.page_size));

  const qs = query.toString();
  return fetchJson<PaginatedResponse<HostedZone>>(`/api/hosted-zones${qs ? `?${qs}` : ""}`);
}

export interface CreateHostedZoneInput {
  name: string;
  type: ZoneType;
  comment?: string | null;
}

export function createHostedZone(input: CreateHostedZoneInput): Promise<HostedZone> {
  return fetchJson<HostedZone>("/api/hosted-zones", {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export interface UpdateHostedZoneInput {
  type?: ZoneType;
  comment?: string | null;
}

export function updateHostedZone(
  zoneId: string,
  input: UpdateHostedZoneInput
): Promise<HostedZone> {
  return fetchJson<HostedZone>(`/api/hosted-zones/${zoneId}`, {
    method: "PATCH",
    body: JSON.stringify(input),
  });
}

export function deleteHostedZone(zoneId: string): Promise<void> {
  return fetchJson<void>(`/api/hosted-zones/${zoneId}`, { method: "DELETE" });
}

export function getHostedZone(zoneId: string): Promise<HostedZone> {
  return fetchJson<HostedZone>(`/api/hosted-zones/${zoneId}`);
}

export type ExportFormat = "bind" | "json";

// Returns the raw response body — export content isn't JSON-enveloped like
// the rest of the API, so this bypasses fetchJson's res.json() parsing.
export async function exportHostedZone(zoneId: string, format: ExportFormat): Promise<Blob> {
  const res = await fetch(`${API_BASE_URL}/api/hosted-zones/${zoneId}/export?format=${format}`, {
    credentials: "include",
  });

  if (!res.ok) {
    const body = await res.json().catch(() => null);
    throw new Error(body?.detail ?? `Request failed: ${res.status}`);
  }

  return res.blob();
}

// Multipart upload — must not set a JSON Content-Type header (the browser
// sets the correct multipart boundary automatically for FormData), so this
// bypasses fetchJson too.
export async function importHostedZone(zoneId: string, file: File): Promise<ImportSummary> {
  const formData = new FormData();
  formData.append("file", file);

  const res = await fetch(`${API_BASE_URL}/api/hosted-zones/${zoneId}/import`, {
    method: "POST",
    credentials: "include",
    body: formData,
  });

  if (!res.ok) {
    const body = await res.json().catch(() => null);
    throw new Error(body?.detail ?? `Request failed: ${res.status}`);
  }

  return res.json() as Promise<ImportSummary>;
}

export interface GetRecordsParams {
  search?: string;
  type?: string;
  page?: number;
  page_size?: number;
}

export function getRecords(
  zoneId: string,
  params: GetRecordsParams = {}
): Promise<PaginatedResponse<Record>> {
  const query = new URLSearchParams();
  if (params.search) query.set("search", params.search);
  if (params.type) query.set("type", params.type);
  if (params.page) query.set("page", String(params.page));
  if (params.page_size) query.set("page_size", String(params.page_size));

  const qs = query.toString();
  return fetchJson<PaginatedResponse<Record>>(
    `/api/hosted-zones/${zoneId}/records${qs ? `?${qs}` : ""}`
  );
}

export interface CreateRecordInput {
  name: string;
  type: RecordType;
  ttl: number;
  value: string;
  priority?: number | null;
  weight?: number | null;
  port?: number | null;
}

export function createRecord(zoneId: string, input: CreateRecordInput): Promise<Record> {
  return fetchJson<Record>(`/api/hosted-zones/${zoneId}/records`, {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export interface UpdateRecordInput {
  name?: string;
  ttl?: number;
  value?: string;
  priority?: number | null;
  weight?: number | null;
  port?: number | null;
}

export function updateRecord(
  zoneId: string,
  recordId: string,
  input: UpdateRecordInput
): Promise<Record> {
  return fetchJson<Record>(`/api/hosted-zones/${zoneId}/records/${recordId}`, {
    method: "PATCH",
    body: JSON.stringify(input),
  });
}

export function deleteRecord(zoneId: string, recordId: string): Promise<void> {
  return fetchJson<void>(`/api/hosted-zones/${zoneId}/records/${recordId}`, { method: "DELETE" });
}

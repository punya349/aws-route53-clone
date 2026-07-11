export interface User {
  email: string;
}

export type ZoneType = "public" | "private";

export interface HostedZone {
  id: string;
  name: string;
  type: ZoneType;
  comment: string | null;
  created_at: string;
  record_count: number;
}

export type RecordType =
  | "A"
  | "AAAA"
  | "CNAME"
  | "TXT"
  | "MX"
  | "NS"
  | "PTR"
  | "SRV"
  | "CAA";

export interface Record {
  id: string;
  zone_id: string;
  name: string;
  // SOA is auto-created per zone and returned by the API, but isn't one of
  // the 9 user-creatable types accepted by POST/PATCH (see RecordType).
  type: RecordType | "SOA";
  ttl: number;
  value: string;
  priority: number | null;
  weight: number | null;
  port: number | null;
  created_at: string;
  updated_at: string;
}

export interface PaginatedResponse<T> {
  items: T[];
  total: number;
  page: number;
  page_size: number;
}

export interface ImportLineError {
  line: number;
  reason: string;
}

export interface ImportSummary {
  created: number;
  skipped: number;
  errors: ImportLineError[];
}

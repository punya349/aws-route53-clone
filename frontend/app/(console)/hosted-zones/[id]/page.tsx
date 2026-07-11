"use client";

import { useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { ChevronLeft, ChevronRight, Download, Plus, RefreshCw, Upload } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { useDebouncedValue } from "@/hooks/useDebouncedValue";
import { exportHostedZone, getHostedZone, getRecords, type ExportFormat } from "@/lib/api";
import type { Record as DnsRecord, RecordType } from "@/lib/types";
import { cn, downloadBlob } from "@/lib/utils";

import { DeleteRecordDialog } from "./delete-record-dialog";
import { ImportZoneDialog } from "./import-zone-dialog";
import { RecordFormDialog } from "./record-form-dialog";

const PAGE_SIZE = 10;
const RECORD_TYPES: RecordType[] = ["A", "AAAA", "CNAME", "TXT", "MX", "NS", "PTR", "SRV", "CAA"];
const FILTER_TYPES = [...RECORD_TYPES, "SOA"] as const;

function RecordRadio({
  checked,
  onClick,
  label,
}: {
  checked: boolean;
  onClick: () => void;
  label: string;
}) {
  return (
    <span
      role="radio"
      aria-checked={checked}
      aria-label={label}
      tabIndex={0}
      onClick={(event) => {
        event.stopPropagation();
        onClick();
      }}
      onKeyDown={(event) => {
        if (event.key === "Enter" || event.key === " ") {
          event.preventDefault();
          event.stopPropagation();
          onClick();
        }
      }}
      className={cn(
        "flex size-4 shrink-0 cursor-pointer items-center justify-center rounded-full border transition-colors outline-none focus-visible:ring-3 focus-visible:ring-ring/50",
        checked ? "border-primary" : "border-input"
      )}
    >
      {checked && <span className="size-2 rounded-full bg-primary" />}
    </span>
  );
}

function formatRoutingValue(record: DnsRecord): string {
  if (record.type === "MX") return `${record.priority} ${record.value}`;
  if (record.type === "SRV") return `${record.priority} ${record.weight} ${record.port} ${record.value}`;
  return record.value;
}

export default function HostedZoneDetailPage() {
  const { id: zoneId } = useParams<{ id: string }>();

  const [search, setSearch] = useState("");
  const [typeFilter, setTypeFilter] = useState("all");
  const [page, setPage] = useState(1);
  const [selectedRecordId, setSelectedRecordId] = useState<string | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [formRecord, setFormRecord] = useState<DnsRecord | null>(null);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [importOpen, setImportOpen] = useState(false);

  const debouncedSearch = useDebouncedValue(search, 300);

  const [lastFilters, setLastFilters] = useState({ search: debouncedSearch, type: typeFilter });
  if (lastFilters.search !== debouncedSearch || lastFilters.type !== typeFilter) {
    setLastFilters({ search: debouncedSearch, type: typeFilter });
    setPage(1);
    setSelectedRecordId(null);
  }

  const {
    data: zone,
    isLoading: isZoneLoading,
    isError: isZoneError,
  } = useQuery({
    queryKey: ["hosted-zones", zoneId],
    queryFn: () => getHostedZone(zoneId),
    // A missing/not-owned zone 404s deterministically — retrying just delays
    // showing the "not found" state.
    retry: false,
  });

  const { data, isLoading, isFetching, isPlaceholderData, refetch } = useQuery({
    queryKey: [
      "hosted-zones",
      zoneId,
      "records",
      { search: debouncedSearch, type: typeFilter, page, pageSize: PAGE_SIZE },
    ],
    queryFn: () =>
      getRecords(zoneId, {
        search: debouncedSearch,
        type: typeFilter === "all" ? undefined : typeFilter,
        page,
        page_size: PAGE_SIZE,
      }),
    placeholderData: keepPreviousData,
    retry: false,
  });

  const records = data?.items ?? [];
  const total = data?.total ?? 0;
  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const rangeStart = total === 0 ? 0 : (page - 1) * PAGE_SIZE + 1;
  const rangeEnd = Math.min(page * PAGE_SIZE, total);
  const selectedRecord = records.find((record) => record.id === selectedRecordId) ?? null;

  function goToPage(nextPage: number) {
    setPage(nextPage);
    setSelectedRecordId(null);
  }

  function handleSelectRecord(recordId: string) {
    setSelectedRecordId((current) => (current === recordId ? null : recordId));
  }

  function openCreateForm() {
    setFormRecord(null);
    setFormOpen(true);
  }

  function openEditForm() {
    if (selectedRecord) {
      setFormRecord(selectedRecord);
      setFormOpen(true);
    }
  }

  async function handleExport(format: ExportFormat) {
    if (!zone) return;
    try {
      const blob = await exportHostedZone(zone.id, format);
      const stem = zone.name.replace(/\.$/, "");
      downloadBlob(blob, `${stem}.${format === "bind" ? "zone" : "json"}`);
    } catch (error) {
      toast.error((error as Error).message);
    }
  }

  if (isZoneLoading) {
    return (
      <div className="flex flex-col gap-3">
        <Skeleton className="h-4 w-64" />
        <Skeleton className="h-8 w-96" />
      </div>
    );
  }

  if (isZoneError || !zone) {
    return (
      <div className="rounded-lg border border-neutral-200 bg-white p-12 text-center dark:border-neutral-800 dark:bg-neutral-900">
        <p className="font-medium text-neutral-700 dark:text-neutral-200">Hosted zone not found</p>
        <Link
          href="/hosted-zones"
          className="mt-2 inline-block text-sm text-[#0972d3] hover:underline dark:text-sky-400"
        >
          Back to hosted zones
        </Link>
      </div>
    );
  }

  return (
    <div>
      <nav className="mb-1 flex items-center gap-1.5 text-sm text-neutral-500 dark:text-neutral-400">
        <Link
          href="/hosted-zones"
          className="hover:text-neutral-700 hover:underline dark:hover:text-neutral-200"
        >
          Route 53
        </Link>
        <ChevronRight className="size-3.5" />
        <Link
          href="/hosted-zones"
          className="hover:text-neutral-700 hover:underline dark:hover:text-neutral-200"
        >
          Hosted zones
        </Link>
        <ChevronRight className="size-3.5" />
        <span className="text-neutral-700 dark:text-neutral-200">{zone.name}</span>
      </nav>

      <div className="mb-4 flex items-start justify-between">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-2xl font-semibold text-neutral-900 dark:text-neutral-50">
              {zone.name}
            </h1>
            <span className="rounded-full bg-neutral-100 px-2 py-0.5 text-xs font-medium text-neutral-700 dark:bg-neutral-800 dark:text-neutral-300">
              {zone.type === "public" ? "Public" : "Private"}
            </span>
          </div>
          <p className="mt-1 font-mono text-xs text-neutral-500 dark:text-neutral-400">{zone.id}</p>
        </div>
        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            disabled={!selectedRecordId}
            onClick={() => setDeleteOpen(true)}
          >
            Delete
          </Button>
          <Button variant="outline" disabled={!selectedRecordId} onClick={openEditForm}>
            Edit
          </Button>
          <DropdownMenu>
            <DropdownMenuTrigger render={<Button variant="outline" />}>
              <Download className="size-4" />
              Export
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuGroup>
                <DropdownMenuItem onClick={() => handleExport("bind")}>
                  Export as BIND file
                </DropdownMenuItem>
                <DropdownMenuItem onClick={() => handleExport("json")}>
                  Export as JSON
                </DropdownMenuItem>
              </DropdownMenuGroup>
            </DropdownMenuContent>
          </DropdownMenu>
          <Button variant="outline" onClick={() => setImportOpen(true)}>
            <Upload className="size-4" />
            Import
          </Button>
          <Button
            variant="outline"
            size="icon"
            onClick={() => refetch()}
            aria-label="Refresh records"
          >
            <RefreshCw className={cn("size-4", isFetching && "animate-spin")} />
          </Button>
          <Button onClick={openCreateForm}>
            <Plus className="size-4" />
            Create record
          </Button>
        </div>
      </div>

      <div className="rounded-lg border border-neutral-200 bg-white dark:border-neutral-800 dark:bg-neutral-900">
        <div className="flex items-center gap-2 border-b border-neutral-200 p-4 dark:border-neutral-800">
          <Input
            placeholder="Filter records by name"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            className="max-w-sm"
          />
          <Select value={typeFilter} onValueChange={(value) => setTypeFilter(value ?? "all")}>
            <SelectTrigger className="w-40">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All types</SelectItem>
              {FILTER_TYPES.map((type) => (
                <SelectItem key={type} value={type}>
                  {type}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <div className={cn(isPlaceholderData && "opacity-60 transition-opacity")}>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="w-10" />
                <TableHead>Record name</TableHead>
                <TableHead>Type</TableHead>
                <TableHead>TTL</TableHead>
                <TableHead>Value/Routing</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {isLoading ? (
                Array.from({ length: 5 }).map((_, index) => (
                  <TableRow key={index}>
                    <TableCell>
                      <Skeleton className="size-4" />
                    </TableCell>
                    <TableCell>
                      <Skeleton className="h-4 w-48" />
                    </TableCell>
                    <TableCell>
                      <Skeleton className="h-4 w-14" />
                    </TableCell>
                    <TableCell>
                      <Skeleton className="h-4 w-12" />
                    </TableCell>
                    <TableCell>
                      <Skeleton className="h-4 w-56" />
                    </TableCell>
                  </TableRow>
                ))
              ) : records.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={5} className="h-64 text-center">
                    {debouncedSearch || typeFilter !== "all" ? (
                      <div className="flex flex-col items-center gap-1 py-8">
                        <p className="font-medium text-neutral-700 dark:text-neutral-200">
                          No records match your search
                        </p>
                        <p className="text-sm text-neutral-500 dark:text-neutral-400">
                          Try a different name or type filter.
                        </p>
                      </div>
                    ) : (
                      <div className="flex flex-col items-center gap-3 py-8">
                        <p className="font-medium text-neutral-700 dark:text-neutral-200">
                          No records yet
                        </p>
                        <p className="text-sm text-neutral-500 dark:text-neutral-400">
                          Create a record to start routing traffic for this zone.
                        </p>
                        <Button onClick={openCreateForm}>
                          <Plus className="size-4" />
                          Create record
                        </Button>
                      </div>
                    )}
                  </TableCell>
                </TableRow>
              ) : (
                records.map((record) => (
                  <TableRow
                    key={record.id}
                    data-state={selectedRecordId === record.id ? "selected" : undefined}
                    onClick={() => handleSelectRecord(record.id)}
                    className="cursor-pointer"
                  >
                    <TableCell>
                      <RecordRadio
                        checked={selectedRecordId === record.id}
                        onClick={() => handleSelectRecord(record.id)}
                        label={`Select ${record.name}`}
                      />
                    </TableCell>
                    <TableCell className="font-medium text-neutral-900 dark:text-neutral-100">
                      {record.name}
                    </TableCell>
                    <TableCell>
                      <span className="inline-flex items-center gap-1.5">
                        {record.type}
                        {(record.type === "NS" || record.type === "SOA") && (
                          <span className="rounded bg-neutral-100 px-1.5 py-0.5 text-[10px] font-medium text-neutral-500 dark:bg-neutral-800 dark:text-neutral-400">
                            System
                          </span>
                        )}
                      </span>
                    </TableCell>
                    <TableCell>{record.ttl}</TableCell>
                    <TableCell className="max-w-md truncate font-mono text-xs text-neutral-600 dark:text-neutral-400">
                      {formatRoutingValue(record)}
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </div>

        {!isLoading && records.length > 0 && (
          <div className="flex items-center justify-between border-t border-neutral-200 px-4 py-3 text-sm text-neutral-600 dark:border-neutral-800 dark:text-neutral-400">
            <span>
              {rangeStart}-{rangeEnd} of {total}
            </span>
            {totalPages > 1 && (
              <div className="flex items-center gap-1">
                <Button
                  variant="outline"
                  size="icon-sm"
                  disabled={page <= 1}
                  onClick={() => goToPage(page - 1)}
                >
                  <ChevronLeft className="size-4" />
                </Button>
                {Array.from({ length: totalPages }, (_, i) => i + 1).map((pageNumber) => (
                  <Button
                    key={pageNumber}
                    variant={pageNumber === page ? "default" : "outline"}
                    size="icon-sm"
                    onClick={() => goToPage(pageNumber)}
                  >
                    {pageNumber}
                  </Button>
                ))}
                <Button
                  variant="outline"
                  size="icon-sm"
                  disabled={page >= totalPages}
                  onClick={() => goToPage(page + 1)}
                >
                  <ChevronRight className="size-4" />
                </Button>
              </div>
            )}
          </div>
        )}
      </div>

      <RecordFormDialog zone={zone} record={formRecord} open={formOpen} onOpenChange={setFormOpen} />
      <DeleteRecordDialog
        zone={zone}
        record={selectedRecord}
        open={deleteOpen}
        onOpenChange={setDeleteOpen}
        onDeleted={() => setSelectedRecordId(null)}
      />
      <ImportZoneDialog zone={zone} open={importOpen} onOpenChange={setImportOpen} />
    </div>
  );
}

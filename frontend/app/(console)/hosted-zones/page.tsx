"use client";

import { useState } from "react";
import Link from "next/link";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { ChevronLeft, ChevronRight, Plus, RefreshCw } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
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
import { getHostedZones } from "@/lib/api";
import { cn } from "@/lib/utils";

import { CreateZoneDialog } from "./create-zone-dialog";
import { DeleteZoneDialog } from "./delete-zone-dialog";
import { EditZoneDialog } from "./edit-zone-dialog";
import { ZoneDetailsPanel } from "./zone-details-panel";

const PAGE_SIZE = 10;

function formatDate(iso: string): string {
  return new Date(iso).toLocaleDateString(undefined, {
    year: "numeric",
    month: "short",
    day: "numeric",
  });
}

function ZoneRadio({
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

export default function HostedZonesPage() {
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [selectedZoneId, setSelectedZoneId] = useState<string | null>(null);
  const [createOpen, setCreateOpen] = useState(false);
  const [editOpen, setEditOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [detailsOpen, setDetailsOpen] = useState(false);

  const debouncedSearch = useDebouncedValue(search, 300);

  const [lastSearch, setLastSearch] = useState(debouncedSearch);
  if (debouncedSearch !== lastSearch) {
    setLastSearch(debouncedSearch);
    setPage(1);
    setSelectedZoneId(null);
    setDetailsOpen(false);
  }

  const { data, isLoading, isFetching, isPlaceholderData, refetch } = useQuery({
    queryKey: ["hosted-zones", { search: debouncedSearch, page, pageSize: PAGE_SIZE }],
    queryFn: () => getHostedZones({ search: debouncedSearch, page, page_size: PAGE_SIZE }),
    placeholderData: keepPreviousData,
  });

  const zones = data?.items ?? [];
  const total = data?.total ?? 0;
  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const rangeStart = total === 0 ? 0 : (page - 1) * PAGE_SIZE + 1;
  const rangeEnd = Math.min(page * PAGE_SIZE, total);
  const selectedZone = zones.find((zone) => zone.id === selectedZoneId) ?? null;

  function goToPage(nextPage: number) {
    setPage(nextPage);
    setSelectedZoneId(null);
    setDetailsOpen(false);
  }

  function handleSelectZone(zoneId: string) {
    setSelectedZoneId((current) => (current === zoneId ? null : zoneId));
    setDetailsOpen(false);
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
        <span className="text-neutral-700 dark:text-neutral-200">Hosted zones</span>
      </nav>

      <div className="mb-4 flex items-center justify-between">
        <h1 className="text-2xl font-semibold text-neutral-900 dark:text-neutral-50">
          Hosted zones {!isLoading && `(${total})`}
        </h1>
        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            disabled={!selectedZoneId}
            onClick={() => setDeleteOpen(true)}
          >
            Delete
          </Button>
          {selectedZoneId && (
            <Button variant="outline" onClick={() => setDetailsOpen(true)}>
              View details
            </Button>
          )}
          <Button variant="outline" disabled={!selectedZoneId} onClick={() => setEditOpen(true)}>
            Edit
          </Button>
          <Button
            variant="outline"
            size="icon"
            onClick={() => refetch()}
            aria-label="Refresh hosted zones"
          >
            <RefreshCw className={cn("size-4", isFetching && "animate-spin")} />
          </Button>
          <Button onClick={() => setCreateOpen(true)}>
            <Plus className="size-4" />
            Create hosted zone
          </Button>
        </div>
      </div>

      <div className="rounded-lg border border-neutral-200 bg-white dark:border-neutral-800 dark:bg-neutral-900">
        <div className="border-b border-neutral-200 p-4 dark:border-neutral-800">
          <Input
            placeholder="Filter hosted zones by name"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            className="max-w-sm"
          />
        </div>

        <div className={cn(isPlaceholderData && "opacity-60 transition-opacity")}>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="w-10" />
                <TableHead>Hosted zone name</TableHead>
                <TableHead>Type</TableHead>
                <TableHead>Created</TableHead>
                <TableHead>Record count</TableHead>
                <TableHead>Hosted zone ID</TableHead>
                <TableHead>Comment</TableHead>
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
                      <Skeleton className="h-4 w-40" />
                    </TableCell>
                    <TableCell>
                      <Skeleton className="h-4 w-16" />
                    </TableCell>
                    <TableCell>
                      <Skeleton className="h-4 w-24" />
                    </TableCell>
                    <TableCell>
                      <Skeleton className="h-4 w-10" />
                    </TableCell>
                    <TableCell>
                      <Skeleton className="h-4 w-28" />
                    </TableCell>
                    <TableCell>
                      <Skeleton className="h-4 w-32" />
                    </TableCell>
                  </TableRow>
                ))
              ) : zones.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={7} className="h-64 text-center">
                    {debouncedSearch ? (
                      <div className="flex flex-col items-center gap-1 py-8">
                        <p className="font-medium text-neutral-700 dark:text-neutral-200">
                          No hosted zones match your search
                        </p>
                        <p className="text-sm text-neutral-500 dark:text-neutral-400">
                          Try a different domain name.
                        </p>
                      </div>
                    ) : (
                      <div className="flex flex-col items-center gap-3 py-8">
                        <p className="font-medium text-neutral-700 dark:text-neutral-200">
                          No hosted zones yet
                        </p>
                        <p className="text-sm text-neutral-500 dark:text-neutral-400">
                          Create a hosted zone to start managing DNS records.
                        </p>
                        <Button onClick={() => setCreateOpen(true)}>
                          <Plus className="size-4" />
                          Create hosted zone
                        </Button>
                      </div>
                    )}
                  </TableCell>
                </TableRow>
              ) : (
                zones.map((zone) => (
                  <TableRow
                    key={zone.id}
                    data-state={selectedZoneId === zone.id ? "selected" : undefined}
                    onClick={() => handleSelectZone(zone.id)}
                    className="cursor-pointer"
                  >
                    <TableCell>
                      <ZoneRadio
                        checked={selectedZoneId === zone.id}
                        onClick={() => handleSelectZone(zone.id)}
                        label={`Select ${zone.name}`}
                      />
                    </TableCell>
                    <TableCell>
                      <Link
                        href={`/hosted-zones/${zone.id}`}
                        onClick={(event) => event.stopPropagation()}
                        className="font-medium text-[#0972d3] hover:underline dark:text-sky-400"
                      >
                        {zone.name}
                      </Link>
                    </TableCell>
                    <TableCell>{zone.type === "public" ? "Public" : "Private"}</TableCell>
                    <TableCell>{formatDate(zone.created_at)}</TableCell>
                    <TableCell>{zone.record_count}</TableCell>
                    <TableCell className="font-mono text-xs text-neutral-500 dark:text-neutral-400">
                      {zone.id}
                    </TableCell>
                    <TableCell className="max-w-xs truncate text-neutral-500 dark:text-neutral-400">
                      {zone.comment || "—"}
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </div>

        {!isLoading && zones.length > 0 && (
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

      <CreateZoneDialog open={createOpen} onOpenChange={setCreateOpen} />
      <EditZoneDialog zone={selectedZone} open={editOpen} onOpenChange={setEditOpen} />
      <DeleteZoneDialog
        zone={selectedZone}
        open={deleteOpen}
        onOpenChange={setDeleteOpen}
        onDeleted={() => {
          setSelectedZoneId(null);
          setDetailsOpen(false);
        }}
      />
      <ZoneDetailsPanel
        zone={selectedZone}
        open={detailsOpen && Boolean(selectedZone)}
        onClose={() => setDetailsOpen(false)}
      />
    </div>
  );
}

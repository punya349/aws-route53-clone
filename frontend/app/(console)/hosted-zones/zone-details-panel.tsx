"use client";

import { useQuery } from "@tanstack/react-query";
import { Settings, X } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { getRecords } from "@/lib/api";
import type { HostedZone } from "@/lib/types";
import { cn } from "@/lib/utils";

interface ZoneDetailsPanelProps {
  zone: HostedZone | null;
  open: boolean;
  onClose: () => void;
}

export function ZoneDetailsPanel({ zone, open, onClose }: ZoneDetailsPanelProps) {
  const { data, isLoading: isLoadingNameServers } = useQuery({
    queryKey: ["hosted-zones", zone?.id, "records", { type: "NS" }],
    queryFn: () => getRecords(zone!.id, { type: "NS" }),
    enabled: open && Boolean(zone),
  });

  const nameServers = data?.items[0]?.value.split("\n") ?? [];

  return (
    <aside
      className={cn(
        "fixed top-12 right-0 bottom-0 z-40 flex w-96 flex-col border-l border-neutral-200 bg-white shadow-xl transition-transform duration-200 ease-out",
        open && zone ? "translate-x-0" : "translate-x-full"
      )}
      aria-hidden={!open}
    >
      {zone && (
        <>
          <div className="flex items-center justify-between border-b border-neutral-200 px-4 py-3">
            <div className="flex items-center gap-2">
              <h2 className="text-base font-semibold text-neutral-900">{zone.name}</h2>
              <button
                type="button"
                aria-label="Hosted zone settings"
                className="flex size-6 items-center justify-center rounded-md text-neutral-400 hover:bg-neutral-100 hover:text-neutral-600"
              >
                <Settings className="size-4" />
              </button>
            </div>
            <Button variant="ghost" size="icon-sm" onClick={onClose} aria-label="Close">
              <X className="size-4" />
            </Button>
          </div>

          <div className="flex-1 overflow-y-auto p-4">
            <dl className="grid grid-cols-1 gap-4 text-sm">
              <div>
                <dt className="text-neutral-500">Hosted zone ID</dt>
                <dd className="font-mono text-neutral-900">{zone.id}</dd>
              </div>
              <div>
                <dt className="text-neutral-500">Description</dt>
                <dd className="text-neutral-900">{zone.comment || "—"}</dd>
              </div>
              <div>
                <dt className="text-neutral-500">Type</dt>
                <dd className="text-neutral-900">
                  {zone.type === "public" ? "Public" : "Private"}
                </dd>
              </div>
              <div>
                <dt className="text-neutral-500">Record count</dt>
                <dd className="text-neutral-900">{zone.record_count}</dd>
              </div>
            </dl>

            <div className="mt-6">
              <h3 className="mb-2 text-sm font-medium text-neutral-700">Name servers</h3>
              {isLoadingNameServers ? (
                <div className="flex flex-col gap-2">
                  {Array.from({ length: 4 }).map((_, index) => (
                    <Skeleton key={index} className="h-4 w-full" />
                  ))}
                </div>
              ) : (
                <ul className="flex flex-col gap-1">
                  {nameServers.map((ns) => (
                    <li key={ns} className="font-mono text-sm text-neutral-900">
                      {ns}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        </>
      )}
    </aside>
  );
}

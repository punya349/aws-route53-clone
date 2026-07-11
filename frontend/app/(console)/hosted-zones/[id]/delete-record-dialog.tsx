"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { TriangleAlert } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { deleteRecord, getRecords } from "@/lib/api";
import type { HostedZone, Record as DnsRecord } from "@/lib/types";

interface DeleteRecordDialogProps {
  zone: HostedZone;
  record: DnsRecord | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onDeleted: () => void;
}

export function DeleteRecordDialog({
  zone,
  record,
  open,
  onOpenChange,
  onDeleted,
}: DeleteRecordDialogProps) {
  const queryClient = useQueryClient();
  const isSystemManaged = record?.type === "NS" || record?.type === "SOA";

  const { data: sameTypeCount } = useQuery({
    queryKey: ["hosted-zones", zone.id, "records", "count", record?.type],
    queryFn: () => getRecords(zone.id, { type: record!.type, page_size: 1 }),
    enabled: open && isSystemManaged,
  });
  const isLastOfType = isSystemManaged && sameTypeCount?.total === 1;

  const mutation = useMutation({
    mutationFn: () => {
      if (!record) throw new Error("No record selected");
      return deleteRecord(zone.id, record.id);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["hosted-zones"] });
      toast.success("Record deleted");
      onOpenChange(false);
      onDeleted();
    },
    onError: (error: Error) => {
      toast.error(error.message);
    },
  });

  if (!record) return null;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Delete record</DialogTitle>
          <DialogDescription>
            This will permanently delete the <strong className="text-foreground">{record.type}</strong>{" "}
            record <strong className="text-foreground">{record.name}</strong>. This action cannot be
            undone.
          </DialogDescription>
        </DialogHeader>

        {isLastOfType && (
          <div className="flex gap-2 rounded-md border border-amber-200 bg-amber-50 p-3 text-sm text-amber-800 dark:border-amber-900 dark:bg-amber-950 dark:text-amber-300">
            <TriangleAlert className="mt-0.5 size-4 shrink-0" />
            <p>
              This is the last {record.type} record in this hosted zone. Deleting it may not match
              real DNS resolution expectations for this demo zone.
            </p>
          </div>
        )}

        <DialogFooter>
          <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button
            type="button"
            variant="destructive"
            disabled={mutation.isPending}
            onClick={() => mutation.mutate()}
          >
            {mutation.isPending ? "Deleting..." : "Delete"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

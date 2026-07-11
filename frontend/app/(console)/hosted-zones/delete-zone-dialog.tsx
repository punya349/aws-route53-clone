"use client";

import { useState, type FormEvent } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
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
import { Input } from "@/components/ui/input";
import { deleteHostedZone } from "@/lib/api";
import type { HostedZone } from "@/lib/types";

interface DeleteZoneDialogProps {
  zone: HostedZone | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onDeleted: () => void;
}

export function DeleteZoneDialog({ zone, open, onOpenChange, onDeleted }: DeleteZoneDialogProps) {
  const queryClient = useQueryClient();
  const [confirmText, setConfirmText] = useState("");

  const [prevOpen, setPrevOpen] = useState(open);
  if (open !== prevOpen) {
    setPrevOpen(open);
    if (open) setConfirmText("");
  }

  const mutation = useMutation({
    mutationFn: () => {
      if (!zone) throw new Error("No zone selected");
      return deleteHostedZone(zone.id);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["hosted-zones"] });
      toast.success("Hosted zone deleted");
      onOpenChange(false);
      onDeleted();
    },
    onError: (error: Error) => {
      toast.error(error.message);
    },
  });

  if (!zone) return null;

  const canDelete = confirmText === zone.name;

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    if (canDelete) mutation.mutate();
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Delete hosted zone</DialogTitle>
          <DialogDescription>
            This will permanently delete <strong className="text-foreground">{zone.name}</strong>{" "}
            and all {zone.record_count} record{zone.record_count === 1 ? "" : "s"} in it. This
            action cannot be undone.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="flex flex-col gap-4">
          <div className="flex flex-col gap-1.5">
            <label htmlFor="confirm-zone-name" className="text-sm font-medium text-neutral-700 dark:text-neutral-300">
              Type <span className="font-mono">{zone.name}</span> to confirm
            </label>
            <Input
              id="confirm-zone-name"
              value={confirmText}
              onChange={(event) => setConfirmText(event.target.value)}
              autoComplete="off"
            />
          </div>

          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button
              type="submit"
              variant="destructive"
              disabled={!canDelete || mutation.isPending}
            >
              {mutation.isPending ? "Deleting..." : "Delete"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

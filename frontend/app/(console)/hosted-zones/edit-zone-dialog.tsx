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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { updateHostedZone } from "@/lib/api";
import type { HostedZone, ZoneType } from "@/lib/types";

interface EditZoneDialogProps {
  zone: HostedZone | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function EditZoneDialog({ zone, open, onOpenChange }: EditZoneDialogProps) {
  const queryClient = useQueryClient();
  const [type, setType] = useState<ZoneType>("public");
  const [comment, setComment] = useState("");

  // Re-sync the form fields from the zone every time the dialog transitions
  // from closed to open, so stale edits from a cancelled previous open don't linger.
  const [prevOpen, setPrevOpen] = useState(open);
  if (open !== prevOpen) {
    setPrevOpen(open);
    if (open && zone) {
      setType(zone.type);
      setComment(zone.comment ?? "");
    }
  }

  const mutation = useMutation({
    mutationFn: () => {
      if (!zone) throw new Error("No zone selected");
      return updateHostedZone(zone.id, { type, comment: comment.trim() || null });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["hosted-zones"] });
      toast.success("Hosted zone updated");
      onOpenChange(false);
    },
    onError: (error: Error) => {
      toast.error(error.message);
    },
  });

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    mutation.mutate();
  }

  if (!zone) return null;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Edit hosted zone</DialogTitle>
          <DialogDescription>Update the type or comment for this hosted zone.</DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="flex flex-col gap-4">
          <div className="flex flex-col gap-1.5">
            <label htmlFor="edit-zone-name" className="text-sm font-medium text-neutral-700 dark:text-neutral-300">
              Domain name
            </label>
            <Input id="edit-zone-name" value={zone.name} disabled />
            <p className="text-xs text-muted-foreground">Zone name cannot be changed</p>
          </div>

          <div className="flex flex-col gap-1.5">
            <label className="text-sm font-medium text-neutral-700 dark:text-neutral-300">Type</label>
            <Select value={type} onValueChange={(value) => setType(value as ZoneType)}>
              <SelectTrigger className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="public">Public hosted zone</SelectItem>
                <SelectItem value="private">Private hosted zone</SelectItem>
              </SelectContent>
            </Select>
          </div>

          <div className="flex flex-col gap-1.5">
            <label htmlFor="edit-zone-comment" className="text-sm font-medium text-neutral-700 dark:text-neutral-300">
              Comment <span className="font-normal text-muted-foreground">(optional)</span>
            </label>
            <Textarea
              id="edit-zone-comment"
              value={comment}
              onChange={(event) => setComment(event.target.value)}
              rows={3}
            />
          </div>

          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={mutation.isPending}>
              {mutation.isPending ? "Saving..." : "Save changes"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

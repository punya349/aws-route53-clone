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
import { createHostedZone } from "@/lib/api";
import type { ZoneType } from "@/lib/types";

interface CreateZoneDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function CreateZoneDialog({ open, onOpenChange }: CreateZoneDialogProps) {
  const queryClient = useQueryClient();
  const [name, setName] = useState("");
  const [type, setType] = useState<ZoneType>("public");
  const [comment, setComment] = useState("");
  const [nameError, setNameError] = useState<string | null>(null);

  const mutation = useMutation({
    mutationFn: () =>
      createHostedZone({
        name: name.trim().endsWith(".") ? name.trim() : `${name.trim()}.`,
        type,
        comment: comment.trim() || null,
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["hosted-zones"] });
      toast.success("Hosted zone created");
      resetAndClose();
    },
    onError: (error: Error) => {
      toast.error(error.message);
    },
  });

  function resetAndClose() {
    setName("");
    setType("public");
    setComment("");
    setNameError(null);
    mutation.reset();
    onOpenChange(false);
  }

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    if (!name.trim()) {
      setNameError("Domain name is required");
      return;
    }
    setNameError(null);
    mutation.mutate();
  }

  return (
    <Dialog open={open} onOpenChange={(next) => (next ? onOpenChange(next) : resetAndClose())}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Create hosted zone</DialogTitle>
          <DialogDescription>
            A hosted zone is a container that holds information about how you want to route
            traffic for a domain, such as example.com, and its subdomains.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="flex flex-col gap-4">
          <div className="flex flex-col gap-1.5">
            <label htmlFor="zone-name" className="text-sm font-medium text-neutral-700 dark:text-neutral-300">
              Domain name
            </label>
            <Input
              id="zone-name"
              placeholder="example.com"
              value={name}
              onChange={(event) => setName(event.target.value)}
              aria-invalid={Boolean(nameError)}
            />
            <p className="text-xs text-muted-foreground">
              This is the name of the domain that you want to route traffic for.
            </p>
            <p className="text-xs text-muted-foreground">
              A trailing dot is added automatically — &quot;example.com&quot; is submitted as
              &quot;example.com.&quot;
            </p>
            {nameError && (
              <p role="alert" className="text-xs text-destructive">
                {nameError}
              </p>
            )}
          </div>

          <div className="flex flex-col gap-1.5">
            <label className="text-sm font-medium text-neutral-700 dark:text-neutral-300">Type</label>
            <p className="text-xs text-muted-foreground">
              Public zones are used for internet-facing DNS. Private zones would typically
              associate with a VPC — this clone stores the type but does not implement
              VPC-scoped resolution behavior.
            </p>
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
            <label htmlFor="zone-comment" className="text-sm font-medium text-neutral-700 dark:text-neutral-300">
              Comment <span className="font-normal text-muted-foreground">(optional)</span>
            </label>
            <Textarea
              id="zone-comment"
              value={comment}
              onChange={(event) => setComment(event.target.value)}
              rows={3}
            />
          </div>

          {mutation.isError && (
            <p role="alert" className="text-sm text-destructive">
              {(mutation.error as Error).message}
            </p>
          )}

          <DialogFooter>
            <Button type="button" variant="outline" onClick={resetAndClose}>
              Cancel
            </Button>
            <Button type="submit" disabled={mutation.isPending}>
              {mutation.isPending ? "Creating..." : "Create hosted zone"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

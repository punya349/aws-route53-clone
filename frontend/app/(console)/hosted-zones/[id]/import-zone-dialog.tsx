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
import { importHostedZone } from "@/lib/api";
import type { HostedZone, ImportSummary } from "@/lib/types";

interface ImportZoneDialogProps {
  zone: HostedZone;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function ImportZoneDialog({ zone, open, onOpenChange }: ImportZoneDialogProps) {
  const queryClient = useQueryClient();

  const [file, setFile] = useState<File | null>(null);
  const [fileError, setFileError] = useState<string | null>(null);
  const [summary, setSummary] = useState<ImportSummary | null>(null);
  const [inputKey, setInputKey] = useState(0);

  const [prevOpen, setPrevOpen] = useState(open);
  if (open !== prevOpen) {
    setPrevOpen(open);
    if (open) {
      setFile(null);
      setFileError(null);
      setSummary(null);
      setInputKey((key) => key + 1);
    }
  }

  const mutation = useMutation({
    mutationFn: () => {
      if (!file) throw new Error("Choose a BIND zone file to import");
      return importHostedZone(zone.id, file);
    },
    onSuccess: (result) => {
      queryClient.invalidateQueries({ queryKey: ["hosted-zones"] });
      setSummary(result);
      if (result.errors.length === 0) {
        toast.success(`Imported ${result.created} record${result.created === 1 ? "" : "s"}`);
      } else {
        toast.warning(
          `Imported ${result.created} record${result.created === 1 ? "" : "s"} with ${result.errors.length} error${result.errors.length === 1 ? "" : "s"}`
        );
      }
    },
    onError: (error: Error) => {
      toast.error(error.message);
    },
  });

  function handleFileChange(event: React.ChangeEvent<HTMLInputElement>) {
    setFile(event.target.files?.[0] ?? null);
    setFileError(null);
    setSummary(null);
  }

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    if (!file) {
      setFileError("Choose a BIND zone file to import");
      return;
    }
    if (file.size === 0) {
      setFileError("The selected file is empty");
      return;
    }
    setFileError(null);
    mutation.mutate();
  }

  function handleClose() {
    mutation.reset();
    onOpenChange(false);
  }

  return (
    <Dialog open={open} onOpenChange={(next) => !next && handleClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Import records</DialogTitle>
          <DialogDescription>
            Upload a BIND zone file to create records in {zone.name}. NS and SOA records in the
            file are skipped — this zone already has its own.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="flex flex-col gap-4">
          <div className="flex flex-col gap-1.5">
            <label
              htmlFor="import-file"
              className="text-sm font-medium text-neutral-700 dark:text-neutral-300"
            >
              Zone file
            </label>
            <input
              key={inputKey}
              id="import-file"
              type="file"
              accept=".zone,.txt,text/plain"
              onChange={handleFileChange}
              className="text-sm text-neutral-700 file:mr-3 file:rounded-md file:border file:border-input file:bg-transparent file:px-2.5 file:py-1 file:text-sm file:font-medium file:text-neutral-700 hover:file:bg-muted dark:text-neutral-300 dark:file:text-neutral-300"
            />
            {fileError && (
              <p role="alert" className="text-xs text-destructive">
                {fileError}
              </p>
            )}
          </div>

          {mutation.isError && (
            <p role="alert" className="text-sm text-destructive">
              {(mutation.error as Error).message}
            </p>
          )}

          {summary && (
            <div className="flex flex-col gap-2 rounded-md border border-neutral-200 bg-neutral-50 p-3 text-sm dark:border-neutral-800 dark:bg-neutral-900">
              <p className="text-neutral-700 dark:text-neutral-300">
                <strong className="text-foreground">{summary.created}</strong> created,{" "}
                <strong className="text-foreground">{summary.skipped}</strong> skipped (NS/SOA)
                {summary.errors.length > 0 && (
                  <>
                    , <strong className="text-destructive">{summary.errors.length}</strong> error
                    {summary.errors.length === 1 ? "" : "s"}
                  </>
                )}
                .
              </p>
              {summary.errors.length > 0 && (
                <ul className="flex flex-col gap-1 text-xs text-neutral-600 dark:text-neutral-400">
                  {summary.errors.map((err, index) => (
                    <li key={index}>
                      Line {err.line}: {err.reason}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}

          <DialogFooter>
            <Button type="button" variant="outline" onClick={handleClose}>
              {summary ? "Close" : "Cancel"}
            </Button>
            <Button type="submit" disabled={mutation.isPending}>
              {mutation.isPending ? "Importing..." : "Import"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

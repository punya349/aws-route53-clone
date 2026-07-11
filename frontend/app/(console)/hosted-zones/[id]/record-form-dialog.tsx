"use client";

import { useState, type FormEvent, type ReactNode } from "react";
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
import { createRecord, updateRecord } from "@/lib/api";
import type { HostedZone, Record as DnsRecord, RecordType } from "@/lib/types";

const RECORD_TYPES: RecordType[] = ["A", "AAAA", "CNAME", "TXT", "MX", "NS", "PTR", "SRV", "CAA"];
const CAA_TAGS = ["issue", "issuewild", "iodef"] as const;

interface FormState {
  name: string;
  type: RecordType | "SOA";
  ttl: string;
  value: string;
  priority: string;
  weight: string;
  port: string;
  caaFlag: string;
  caaTag: (typeof CAA_TAGS)[number];
  caaValue: string;
}

interface FormErrors {
  ttl?: string;
  value?: string;
  priority?: string;
  weight?: string;
  port?: string;
  caaFlag?: string;
  caaValue?: string;
}

const BLANK_FORM: FormState = {
  name: "",
  type: "A",
  ttl: "300",
  value: "",
  priority: "",
  weight: "",
  port: "",
  caaFlag: "0",
  caaTag: "issue",
  caaValue: "",
};

function parseCaaValue(composed: string): { flag: string; tag: string; value: string } {
  const match = composed.match(/^(\d+)\s+(issue|issuewild|iodef)\s+"([^"]*)"$/);
  if (!match) return { flag: "0", tag: "issue", value: "" };
  return { flag: match[1], tag: match[2], value: match[3] };
}

function recordToFormState(record: DnsRecord): FormState {
  if (record.type === "CAA") {
    const { flag, tag, value } = parseCaaValue(record.value);
    return {
      ...BLANK_FORM,
      name: record.name,
      type: record.type,
      ttl: String(record.ttl),
      caaFlag: flag,
      caaTag: tag as FormState["caaTag"],
      caaValue: value,
    };
  }
  return {
    ...BLANK_FORM,
    name: record.name,
    type: record.type,
    ttl: String(record.ttl),
    value: record.value,
    priority: record.priority !== null ? String(record.priority) : "",
    weight: record.weight !== null ? String(record.weight) : "",
    port: record.port !== null ? String(record.port) : "",
  };
}

// Auto-appends the zone's suffix to a relative subdomain label, or leaves an
// already fully-qualified name (with or without a trailing dot) untouched.
function buildFqdn(rawInput: string, zoneName: string): string {
  const input = rawInput.trim();
  const zoneApex = zoneName.endsWith(".") ? zoneName.slice(0, -1) : zoneName;

  if (input === "" || input === zoneApex || input === zoneName) {
    return zoneName;
  }

  const withDot = input.endsWith(".") ? input : `${input}.`;
  if (withDot === zoneName || withDot.endsWith(`.${zoneName}`)) {
    return withDot;
  }

  return `${withDot}${zoneName}`;
}

function isValidIPv4(value: string): boolean {
  const parts = value.split(".");
  if (parts.length !== 4) return false;
  return parts.every((part) => {
    if (!/^\d{1,3}$/.test(part)) return false;
    const n = Number(part);
    return n >= 0 && n <= 255 && String(n) === part;
  });
}

const IPV6_REGEX =
  /^(([0-9a-fA-F]{1,4}:){7}[0-9a-fA-F]{1,4}|([0-9a-fA-F]{1,4}:){1,7}:|([0-9a-fA-F]{1,4}:){1,6}:[0-9a-fA-F]{1,4}|([0-9a-fA-F]{1,4}:){1,5}(:[0-9a-fA-F]{1,4}){1,2}|([0-9a-fA-F]{1,4}:){1,4}(:[0-9a-fA-F]{1,4}){1,3}|([0-9a-fA-F]{1,4}:){1,3}(:[0-9a-fA-F]{1,4}){1,4}|([0-9a-fA-F]{1,4}:){1,2}(:[0-9a-fA-F]{1,4}){1,5}|[0-9a-fA-F]{1,4}:((:[0-9a-fA-F]{1,4}){1,6})|:((:[0-9a-fA-F]{1,4}){1,7}|:))$/;

function isValidIPv6(value: string): boolean {
  return IPV6_REGEX.test(value.trim());
}

function isNonNegativeInt(value: string): boolean {
  return value.trim() !== "" && /^\d+$/.test(value.trim());
}

function FormField({
  label,
  htmlFor,
  hint,
  error,
  children,
}: {
  label: string;
  htmlFor?: string;
  hint?: string;
  error?: string;
  children: ReactNode;
}) {
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={htmlFor} className="text-sm font-medium text-neutral-700 dark:text-neutral-300">
        {label}
      </label>
      {children}
      {error ? (
        <p role="alert" className="text-xs text-destructive">
          {error}
        </p>
      ) : (
        hint && <p className="text-xs text-muted-foreground">{hint}</p>
      )}
    </div>
  );
}

interface RecordFormDialogProps {
  zone: HostedZone;
  record: DnsRecord | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function RecordFormDialog({ zone, record, open, onOpenChange }: RecordFormDialogProps) {
  const queryClient = useQueryClient();
  const isEdit = Boolean(record);

  const [form, setForm] = useState<FormState>(BLANK_FORM);
  const [errors, setErrors] = useState<FormErrors>({});

  const [prevOpen, setPrevOpen] = useState(open);
  if (open !== prevOpen) {
    setPrevOpen(open);
    if (open) {
      setForm(record ? recordToFormState(record) : BLANK_FORM);
      setErrors({});
    }
  }

  function setField<K extends keyof FormState>(key: K, value: FormState[K]) {
    setForm((current) => ({ ...current, [key]: value }));
  }

  const mutation = useMutation({
    mutationFn: () => {
      const composedValue =
        form.type === "CAA"
          ? `${form.caaFlag.trim()} ${form.caaTag} "${form.caaValue.trim()}"`
          : form.value.trim();
      const name = buildFqdn(form.name, zone.name);
      const ttl = Number(form.ttl);
      const priority = form.type === "MX" || form.type === "SRV" ? Number(form.priority) : null;
      const weight = form.type === "SRV" ? Number(form.weight) : null;
      const port = form.type === "SRV" ? Number(form.port) : null;

      if (isEdit && record) {
        return updateRecord(zone.id, record.id, {
          name,
          ttl,
          value: composedValue,
          priority,
          weight,
          port,
        });
      }

      return createRecord(zone.id, {
        name,
        type: form.type as RecordType,
        ttl,
        value: composedValue,
        priority,
        weight,
        port,
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["hosted-zones"] });
      toast.success(isEdit ? "Record updated" : "Record created");
      onOpenChange(false);
    },
    onError: (error: Error) => {
      toast.error(error.message);
    },
  });

  function handleClose() {
    mutation.reset();
    onOpenChange(false);
  }

  function validate(): FormErrors {
    const validationErrors: FormErrors = {};

    if (!isNonNegativeInt(form.ttl)) {
      validationErrors.ttl = "TTL must be a non-negative whole number";
    }

    if (form.type === "A") {
      if (!isValidIPv4(form.value.trim())) {
        validationErrors.value = "Enter a valid IPv4 address";
      }
    } else if (form.type === "AAAA") {
      if (!isValidIPv6(form.value.trim())) {
        validationErrors.value = "Enter a valid IPv6 address";
      }
    } else if (form.type === "CAA") {
      if (!isNonNegativeInt(form.caaFlag)) {
        validationErrors.caaFlag = "Flag must be a non-negative whole number";
      }
      if (!form.caaValue.trim()) {
        validationErrors.caaValue = "Value is required";
      } else if (form.caaValue.includes('"')) {
        validationErrors.caaValue = "Value cannot contain quote characters";
      }
    } else if (!form.value.trim()) {
      validationErrors.value = "Value is required";
    }

    if (form.type === "MX" || form.type === "SRV") {
      if (!isNonNegativeInt(form.priority)) {
        validationErrors.priority = "Priority is required";
      }
    }
    if (form.type === "SRV") {
      if (!isNonNegativeInt(form.weight)) {
        validationErrors.weight = "Weight is required";
      }
      if (!isNonNegativeInt(form.port)) {
        validationErrors.port = "Port is required";
      }
    }

    return validationErrors;
  }

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    const validationErrors = validate();
    if (Object.keys(validationErrors).length > 0) {
      setErrors(validationErrors);
      return;
    }
    setErrors({});
    mutation.mutate();
  }

  function renderTypeFields() {
    switch (form.type) {
      case "MX":
        return (
          <>
            <FormField label="Value" htmlFor="record-value" error={errors.value}>
              <Input
                id="record-value"
                placeholder="mail.example.com."
                value={form.value}
                onChange={(event) => setField("value", event.target.value)}
              />
            </FormField>
            <FormField label="Priority" htmlFor="record-priority" error={errors.priority}>
              <Input
                id="record-priority"
                type="number"
                min={0}
                value={form.priority}
                onChange={(event) => setField("priority", event.target.value)}
              />
            </FormField>
          </>
        );
      case "SRV":
        return (
          <>
            <FormField label="Value" htmlFor="record-value" error={errors.value}>
              <Input
                id="record-value"
                placeholder="target.example.com."
                value={form.value}
                onChange={(event) => setField("value", event.target.value)}
              />
            </FormField>
            <div className="grid grid-cols-3 gap-2">
              <FormField label="Priority" htmlFor="record-priority" error={errors.priority}>
                <Input
                  id="record-priority"
                  type="number"
                  min={0}
                  value={form.priority}
                  onChange={(event) => setField("priority", event.target.value)}
                />
              </FormField>
              <FormField label="Weight" htmlFor="record-weight" error={errors.weight}>
                <Input
                  id="record-weight"
                  type="number"
                  min={0}
                  value={form.weight}
                  onChange={(event) => setField("weight", event.target.value)}
                />
              </FormField>
              <FormField label="Port" htmlFor="record-port" error={errors.port}>
                <Input
                  id="record-port"
                  type="number"
                  min={0}
                  value={form.port}
                  onChange={(event) => setField("port", event.target.value)}
                />
              </FormField>
            </div>
          </>
        );
      case "CAA":
        return (
          <div className="grid grid-cols-3 gap-2">
            <FormField label="Flag" htmlFor="record-caa-flag" error={errors.caaFlag}>
              <Input
                id="record-caa-flag"
                type="number"
                min={0}
                value={form.caaFlag}
                onChange={(event) => setField("caaFlag", event.target.value)}
              />
            </FormField>
            <FormField label="Tag">
              <Select
                value={form.caaTag}
                onValueChange={(value) => setField("caaTag", value as FormState["caaTag"])}
              >
                <SelectTrigger className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {CAA_TAGS.map((tag) => (
                    <SelectItem key={tag} value={tag}>
                      {tag}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </FormField>
            <FormField label="Value" htmlFor="record-caa-value" error={errors.caaValue}>
              <Input
                id="record-caa-value"
                placeholder="ca.example.com"
                value={form.caaValue}
                onChange={(event) => setField("caaValue", event.target.value)}
              />
            </FormField>
          </div>
        );
      case "TXT":
        return (
          <FormField label="Value" htmlFor="record-value" error={errors.value}>
            <Textarea
              id="record-value"
              rows={3}
              value={form.value}
              onChange={(event) => setField("value", event.target.value)}
            />
          </FormField>
        );
      case "A":
        return (
          <FormField
            label="Value"
            htmlFor="record-value"
            hint="Enter a valid IPv4 address"
            error={errors.value}
          >
            <Input
              id="record-value"
              placeholder="192.0.2.1"
              value={form.value}
              onChange={(event) => setField("value", event.target.value)}
            />
          </FormField>
        );
      case "AAAA":
        return (
          <FormField
            label="Value"
            htmlFor="record-value"
            hint="Enter a valid IPv6 address"
            error={errors.value}
          >
            <Input
              id="record-value"
              placeholder="2001:db8::1"
              value={form.value}
              onChange={(event) => setField("value", event.target.value)}
            />
          </FormField>
        );
      default:
        // CNAME, NS, PTR, and SOA (edit-only) — a single free-form value field.
        return (
          <FormField label="Value" htmlFor="record-value" error={errors.value}>
            <Input
              id="record-value"
              value={form.value}
              onChange={(event) => setField("value", event.target.value)}
            />
          </FormField>
        );
    }
  }

  return (
    <Dialog open={open} onOpenChange={(next) => !next && handleClose()}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{isEdit ? "Edit record" : "Create record"}</DialogTitle>
          <DialogDescription>
            {isEdit
              ? "Update this record's value. The name and type cannot be changed."
              : `Add a new DNS record to ${zone.name}`}
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="flex flex-col gap-4">
          <FormField
            label="Name"
            htmlFor="record-name"
            hint={`Enter a subdomain (e.g. "www") — "${zone.name}" is appended automatically. Leave blank for a record at the zone apex.`}
          >
            <Input
              id="record-name"
              placeholder="www"
              value={form.name}
              onChange={(event) => setField("name", event.target.value)}
            />
          </FormField>

          <FormField label="Type">
            <Select
              value={form.type}
              onValueChange={(value) => setField("type", value as RecordType)}
              disabled={isEdit}
            >
              <SelectTrigger className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {RECORD_TYPES.map((type) => (
                  <SelectItem key={type} value={type}>
                    {type}
                  </SelectItem>
                ))}
                {isEdit && record?.type === "SOA" && <SelectItem value="SOA">SOA</SelectItem>}
              </SelectContent>
            </Select>
          </FormField>

          <FormField label="TTL (seconds)" htmlFor="record-ttl" error={errors.ttl}>
            <Input
              id="record-ttl"
              type="number"
              min={0}
              value={form.ttl}
              onChange={(event) => setField("ttl", event.target.value)}
            />
          </FormField>

          {renderTypeFields()}

          {mutation.isError && (
            <p role="alert" className="text-sm text-destructive">
              {(mutation.error as Error).message}
            </p>
          )}

          <DialogFooter>
            <Button type="button" variant="outline" onClick={handleClose}>
              Cancel
            </Button>
            <Button type="submit" disabled={mutation.isPending}>
              {mutation.isPending ? "Saving..." : isEdit ? "Save changes" : "Create record"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

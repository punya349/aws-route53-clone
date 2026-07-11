import type { LucideIcon } from "lucide-react";

interface ComingSoonProps {
  icon: LucideIcon;
  title: string;
  description: string;
}

export function ComingSoon({ icon: Icon, title, description }: ComingSoonProps) {
  return (
    <div className="flex h-full flex-col items-center justify-center gap-3 rounded-lg border border-dashed border-neutral-300 bg-white p-16 text-center dark:border-neutral-700 dark:bg-neutral-900">
      <div className="flex size-12 items-center justify-center rounded-full bg-neutral-100 text-neutral-500 dark:bg-neutral-800 dark:text-neutral-400">
        <Icon className="size-6" />
      </div>
      <h1 className="text-lg font-semibold text-neutral-900 dark:text-neutral-50">{title}</h1>
      <p className="max-w-md text-sm text-neutral-500 dark:text-neutral-400">{description}</p>
      <span className="rounded-full bg-neutral-100 px-2.5 py-1 text-xs font-medium text-neutral-500 dark:bg-neutral-800 dark:text-neutral-400">
        Coming soon
      </span>
    </div>
  );
}

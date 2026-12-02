"use client";

import * as DropdownMenu from "@radix-ui/react-dropdown-menu";
import { Check, ChevronDown } from "lucide-react";
import type { ReviewStatus } from "@/lib/mock/data";

export const STATUS_LABELS: Record<ReviewStatus, string> = {
  needs_review: "Needs Review",
  in_progress: "In Progress",
  revisions: "Revisions",
  approved: "Approved",
};

const ALL_STATUSES: ReviewStatus[] = [
  "needs_review",
  "in_progress",
  "revisions",
  "approved",
];

interface StatusPillProps {
  status: ReviewStatus;
  onChange?: (next: ReviewStatus) => void;
  readOnly?: boolean;
}

export function StatusPill({
  status,
  onChange,
  readOnly = false,
}: StatusPillProps) {
  if (readOnly || !onChange) {
    return (
      <span
        className={`status-${status} inline-flex items-center rounded px-2 py-0.5 text-[11px] font-medium`}
      >
        {STATUS_LABELS[status]}
      </span>
    );
  }

  return (
    <DropdownMenu.Root>
      <DropdownMenu.Trigger asChild>
        <button
          type="button"
          onClick={(e) => e.stopPropagation()}
          aria-label={`Change status, current status ${STATUS_LABELS[status]}`}
          className={`status-${status} inline-flex items-center gap-1 rounded px-2 py-0.5 text-[11px] font-medium transition-opacity hover:opacity-90 focus:outline-none focus:ring-1 focus:ring-accent`}
        >
          <span>{STATUS_LABELS[status]}</span>
          <ChevronDown className="h-3 w-3 opacity-70" />
        </button>
      </DropdownMenu.Trigger>

      <DropdownMenu.Portal>
        <DropdownMenu.Content
          align="start"
          sideOffset={4}
          onClick={(e) => e.stopPropagation()}
          className="z-50 min-w-[148px] rounded-lg border border-border-strong bg-surface p-1 shadow-xl"
        >
          {ALL_STATUSES.map((item) => (
            <DropdownMenu.Item
              key={item}
              onSelect={() => onChange(item)}
              className="flex cursor-pointer items-center justify-between rounded-md px-2 py-1.5 text-[12px] text-text-primary outline-none hover:bg-surface-hover focus:bg-surface-hover"
            >
              <span
                className={`status-${item} inline-flex items-center rounded px-1.5 py-0.5 text-[11px] font-medium`}
              >
                {STATUS_LABELS[item]}
              </span>
              {item === status ? (
                <Check className="h-3.5 w-3.5 text-accent" />
              ) : null}
            </DropdownMenu.Item>
          ))}
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  );
}

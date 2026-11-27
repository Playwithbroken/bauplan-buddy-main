import * as React from "react";
import { cn } from "@/lib/utils";

type PageHeaderCardProps = {
  eyebrow?: React.ReactNode;
  title: React.ReactNode;
  description?: React.ReactNode;
  actions?: React.ReactNode;
  className?: string;
  contentClassName?: string;
  actionsClassName?: string;
};

export function PageHeaderCard({
  eyebrow,
  title,
  description,
  actions,
  className,
  contentClassName,
  actionsClassName,
}: PageHeaderCardProps) {
  const id = React.useId();
  const titleId = `${id}-title`;
  const actionsId = `${id}-actions`;
  return (
    <section
      aria-labelledby={titleId}
      className={cn(
        "flex min-w-0 max-w-full flex-wrap items-start justify-between gap-4 rounded-xl border bg-card p-5",
        className,
      )}
    >
      <div className={cn("min-w-0 max-w-3xl flex-1 basis-80 space-y-2 [overflow-wrap:anywhere]", contentClassName)}>
        {eyebrow ? (
          <p className="text-sm font-medium uppercase tracking-[0.2em] text-muted-foreground">
            {eyebrow}
          </p>
        ) : null}
        <h1 id={titleId} className="text-2xl font-semibold tracking-tight sm:text-3xl">
          {title}
        </h1>
        {description ? (
          <p className="text-sm text-muted-foreground sm:text-base">
            {description}
          </p>
        ) : null}
      </div>
      {actions ? (
        <div
          role="group"
          aria-labelledby={`${actionsId} ${titleId}`}
          className={cn(
            "page-header-actions flex min-w-0 max-w-full flex-wrap items-center gap-2",
            actionsClassName,
          )}
        >
          <span id={actionsId} className="sr-only">Aktionen für</span>
          {actions}
        </div>
      ) : null}
    </section>
  );
}

type PageKpiGridProps = React.HTMLAttributes<HTMLDivElement>;

export function PageKpiGrid({ className, ...props }: PageKpiGridProps) {
  return (
    <div
      className={cn(
        "grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-4",
        className,
      )}
      {...props}
    />
  );
}

type PageFilterBarProps = React.HTMLAttributes<HTMLDivElement>;

export function PageFilterBar({ className, ...props }: PageFilterBarProps) {
  return (
    <div
      className={cn(
        "flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between",
        className,
      )}
      {...props}
    />
  );
}

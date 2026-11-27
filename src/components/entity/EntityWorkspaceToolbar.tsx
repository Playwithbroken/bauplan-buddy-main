import { Search } from "lucide-react";
import { useId, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";

export type EntitySortMode = "newest" | "title" | "status";

type Props = {
  title: string;
  placeholder: string;
  addLabel: string;
  draft: string;
  filter: string;
  statusFilter: string;
  sortMode: EntitySortMode;
  statusOptions: readonly string[];
  resultLabel: string;
  hasActiveFilter: boolean;
  onDraftChange: (value: string) => void;
  onSubmitDraft: () => void;
  onFilterChange: (value: string) => void;
  onStatusFilterChange: (value: string) => void;
  onSortModeChange: (value: EntitySortMode) => void;
  onClearFilters: () => void;
  onImportDocument?: () => void;
  onLinkDocument?: () => void;
  creationContext?: ReactNode;
  canSubmit?: boolean;
};

export default function EntityWorkspaceToolbar({
  title,
  placeholder,
  addLabel,
  draft,
  filter,
  statusFilter,
  sortMode,
  statusOptions,
  resultLabel,
  hasActiveFilter,
  onDraftChange,
  onSubmitDraft,
  onFilterChange,
  onStatusFilterChange,
  onSortModeChange,
  onClearFilters,
  onImportDocument,
  onLinkDocument,
  creationContext,
  canSubmit = true,
}: Props) {
  const id = useId();
  const canCreate = canSubmit && draft.trim().length > 0;
  const fieldClassName = "grid min-w-0 gap-1.5 text-xs font-medium text-muted-foreground";
  const selectClassName = "h-11 min-w-0 w-full rounded-[calc(var(--radius)+2px)] border border-border bg-card px-3 text-sm font-normal text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-1 focus-visible:ring-offset-background";
  const actionClassName = "h-auto min-h-11 whitespace-normal [overflow-wrap:anywhere]";

  return (
    <Card className="min-w-0">
      <CardContent className="flex min-w-0 flex-wrap items-start gap-6 p-4 [overflow-wrap:anywhere]">
        <fieldset className="m-0 min-w-0 flex-[1_1_24rem] space-y-3">
          <legend className="mb-3 max-w-full text-sm font-semibold">Neuer Eintrag</legend>
          {creationContext ? <div className="min-w-0 [&_select]:h-11 [&_select]:max-w-full">{creationContext}</div> : null}
          <div className="flex min-w-0 flex-wrap items-end gap-2">
            <label htmlFor={`${id}-draft`} className={`${fieldClassName} flex-[1_1_14rem]`}>
              <span>{placeholder}</span>
              <Input
                id={`${id}-draft`}
                aria-label={placeholder}
                className="min-w-0 font-normal"
                value={draft}
                placeholder={placeholder}
                onChange={(event) => onDraftChange(event.target.value)}
                onKeyDown={(event) => {
                  if (
                    event.key !== "Enter" || event.defaultPrevented ||
                    event.nativeEvent.isComposing || event.nativeEvent.keyCode === 229 ||
                    event.repeat || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey
                  ) return;
                  event.preventDefault();
                  if (canCreate) onSubmitDraft();
                }}
              />
            </label>
            <Button type="button" className={actionClassName} onClick={onSubmitDraft} disabled={!canCreate}>{addLabel}</Button>
          </div>
          {onImportDocument || onLinkDocument ? (
            <div className="flex min-w-0 flex-wrap gap-2">
              {onImportDocument ? <Button type="button" className={actionClassName} variant="outline" onClick={onImportDocument}>Datei importieren</Button> : null}
              {onLinkDocument ? <Button type="button" className={actionClassName} variant="outline" onClick={onLinkDocument}>Datei verlinken</Button> : null}
            </div>
          ) : null}
        </fieldset>
        <fieldset className="m-0 min-w-0 flex-[1_1_24rem] space-y-3">
          <legend className="mb-3 max-w-full text-sm font-semibold">Suchen &amp; filtern</legend>
          <label htmlFor={`${id}-filter`} className={fieldClassName}>
            <span>{title} filtern</span>
            <div className="relative min-w-0">
              <Search aria-hidden="true" className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                id={`${id}-filter`}
                aria-label={`${title} filtern`}
                className="min-w-0 pl-9 font-normal"
                value={filter}
                placeholder={`${title} filtern`}
                onChange={(event) => onFilterChange(event.target.value)}
              />
            </div>
          </label>
          <div className="grid min-w-0 grid-cols-[repeat(auto-fit,minmax(min(100%,9rem),1fr))] items-end gap-2">
            <label htmlFor={`${id}-status`} className={fieldClassName}>
              <span>Status</span>
              <select
                id={`${id}-status`}
                aria-label={`${title} nach Status filtern`}
                className={selectClassName}
                value={statusFilter}
                onChange={(event) => onStatusFilterChange(event.target.value)}
              >
                <option value="">Alle Status</option>
                {statusOptions.map((status) => <option key={status} value={status}>{status}</option>)}
              </select>
            </label>
            <label htmlFor={`${id}-sort`} className={fieldClassName}>
              <span>Sortieren</span>
              <select
                id={`${id}-sort`}
                aria-label={`${title} sortieren`}
                className={selectClassName}
                value={sortMode}
                onChange={(event) => {
                  const value = event.target.value;
                  onSortModeChange(value === "title" || value === "status" ? value : "newest");
                }}
              >
                <option value="newest">Neueste zuerst</option>
                <option value="title">Name A-Z</option>
                <option value="status">Status A-Z</option>
              </select>
            </label>
          </div>
          <div className="flex min-w-0 flex-wrap items-center justify-between gap-2">
            <p className="text-xs text-muted-foreground" role="status">
              {resultLabel}
            </p>
            {hasActiveFilter ? (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className={actionClassName}
                onClick={onClearFilters}
              >
                Filter löschen
              </Button>
            ) : null}
          </div>
        </fieldset>
      </CardContent>
    </Card>
  );
}

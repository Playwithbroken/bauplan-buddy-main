import type { WorkspaceItem } from "@/domain/workspace";

export function getEntityStatusBadgeClass(status: string) {
  const normalizedStatus = status.toLocaleLowerCase("de-DE");

  if (
    ["bezahlt", "erledigt", "angenommen", "abgeschlossen", "geprüft"].includes(
      normalizedStatus,
    )
  ) {
    return "bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200";
  }

  if (
    ["offen", "entwurf", "geplant", "aktiv", "verfügbar"].includes(
      normalizedStatus,
    )
  ) {
    return "bg-blue-50 text-blue-700 ring-1 ring-blue-200";
  }

  if (
    ["pausiert", "gesendet", "exportiert", "interessent"].includes(
      normalizedStatus,
    )
  ) {
    return "bg-amber-50 text-amber-700 ring-1 ring-amber-200";
  }

  if (["abgesagt", "archiviert"].includes(normalizedStatus)) {
    return "bg-slate-100 text-slate-600 ring-1 ring-slate-200";
  }

  return "bg-muted text-muted-foreground";
}

type Props = {
  item: WorkspaceItem;
  contextLabel?: string | null;
  showTitle?: boolean;
};

export default function EntityItemHeader({
  item,
  contextLabel,
  showTitle = true,
}: Props) {
  return (
    <>
      {showTitle ? (
        <div className="flex flex-wrap items-center gap-2">
          <p className="min-w-0 break-words font-medium [overflow-wrap:anywhere]">{item.title}</p>
          <span
            className={`rounded-full px-2 py-0.5 text-xs ${getEntityStatusBadgeClass(item.status)}`}
          >
            {item.status}
          </span>
        </div>
      ) : null}
      <p className="break-words text-sm text-muted-foreground [overflow-wrap:anywhere]">
        {item.id} - {item.subtitle} - {item.date}
      </p>
      {contextLabel ? (
        <p className="mt-1 text-xs text-muted-foreground">
          Kontext: {contextLabel}
        </p>
      ) : null}
    </>
  );
}

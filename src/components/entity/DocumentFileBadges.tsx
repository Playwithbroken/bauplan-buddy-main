import type { WorkspaceItem } from "@/domain/workspace";

type Props = {
  document: WorkspaceItem;
  fileSizeLabel?: string;
};

export default function DocumentFileBadges({
  document,
  fileSizeLabel,
}: Props) {
  const sourceLabel =
    document.documentSource === "imported"
      ? "Importiert"
      : document.documentSource === "linked"
        ? "Verlinkt"
        : "Ohne Datei";

  return (
    <div className="mt-2 flex flex-wrap gap-2 text-xs text-muted-foreground">
      <span className="rounded-full bg-muted px-2 py-0.5">{sourceLabel}</span>
      {document.missing ? (
        <span className="rounded-full bg-destructive/10 px-2 py-0.5 text-destructive">
          Datei fehlt
        </span>
      ) : null}
      {fileSizeLabel ? <span>{fileSizeLabel}</span> : null}
    </div>
  );
}

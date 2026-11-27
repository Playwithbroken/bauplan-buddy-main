import { getPrintLayout } from "@/components/settings/printLayout";
import type { PrintSettings } from "@/components/settings/printSettingsTypes";

function getPrintLogoPreviewClass(settings: PrintSettings) {
  const sizeClass =
    settings.logoSize === "small"
      ? "max-h-9 max-w-16"
      : settings.logoSize === "large"
        ? "max-h-16 max-w-32"
        : "max-h-12 max-w-24";

  return `${sizeClass} object-contain`;
}

function getPrintBrandPreviewClass(settings: PrintSettings) {
  return settings.logoPlacement === "above"
    ? "flex min-w-0 flex-col items-start gap-2"
    : "flex min-w-0 items-start gap-3";
}

export default function PrintSettingsPreview({
  settings,
}: {
  settings: PrintSettings;
}) {
  const printLayout = getPrintLayout(settings);
  const isLandscape = settings.orientation === "landscape";

  if (settings.letterheadBackground || settings.paper === 'letterhead') return (
    <div aria-label="Drucklayout Vorschau" role="region" className="rounded-md border bg-background p-4 text-sm">
      <p className="mb-3 text-xs text-muted-foreground">{settings.paper === 'letterhead' ? 'Ohne Briefpapier' : `Mit Briefpapier: ${settings.letterheadBackground?.name}`} · PDF-Vorschau</p>
      <div className="relative mx-auto aspect-[210/297] max-w-[300px] border bg-white shadow-sm">
        {settings.paper !== 'letterhead' && settings.letterheadBackground ? <img src={settings.letterheadBackground.dataUrl} alt="Firmenbriefpapier mit Logo und Fußzeile" className="absolute inset-0 h-full w-full object-contain" /> : null}
        <div className="absolute left-[7%] right-[7%] top-[20%] text-[10px] text-slate-800"><p>Empfänger und Anschrift</p><p className="mt-8 text-sm font-semibold">Angebot / Rechnung</p><p className="mt-3 border-y border-slate-300 py-2">Belegnummer · Datum · Projekt</p><p className="mt-3">Positionen und Beleginhalt</p></div>
      </div>
      <p className="mt-3 text-xs text-muted-foreground">Schematische Vorschau. {settings.paper === 'letterhead' ? 'Das PDF enthält keinen Firmenkopf oder Firmenfuß.' : 'Das PDF übernimmt euer Briefpapier auf jede Seite.'}</p>
    </div>
  );

  return (
    <div
      aria-label="Drucklayout Vorschau"
      className="rounded-md border bg-background p-4 text-sm"
      role="region"
    >
      <div className="mb-3 flex items-center justify-between gap-3 text-xs text-muted-foreground">
        <span>Druckvorschau</span>
        <span>{printLayout.label}</span>
      </div>
      <div
        className={`mx-auto rounded-sm border bg-white p-4 shadow-sm ${
          isLandscape
            ? "aspect-[1.414/1] max-w-[360px]"
            : "aspect-[1/1.414] max-w-[260px]"
        }`}
      >
        <div className="flex items-start justify-between gap-4 border-b pb-3">
          <div className={getPrintBrandPreviewClass(settings)}>
            {settings.logoDataUrl ? (
              <img
                alt={settings.logoName ? `Logo ${settings.logoName}` : "Logo"}
                className={getPrintLogoPreviewClass(settings)}
                src={settings.logoDataUrl}
              />
            ) : null}
            <p className="whitespace-pre-line text-xs font-medium leading-relaxed">
              {settings.letterhead}
            </p>
          </div>
          <div className="text-right text-[10px] font-semibold uppercase text-muted-foreground">
            Lokale Vorschau
            <br />
            {settings.paperSize}
          </div>
        </div>
        <div className="py-5">
          <p className="text-sm font-semibold">Angebot / Rechnung</p>
          <p className="mt-2 text-xs leading-relaxed text-muted-foreground">
            Diese Vorschau zeigt Briefkopf, Brieffuß, Ausrichtung und
            Druckabstand. Der Drucker wird anschließend im Betriebssystem
            gewählt.
          </p>
        </div>
        <div className="border-t pt-3 text-[10px] leading-relaxed text-muted-foreground">
          <p className="whitespace-pre-line">{settings.footer}</p>
        </div>
      </div>
    </div>
  );
}

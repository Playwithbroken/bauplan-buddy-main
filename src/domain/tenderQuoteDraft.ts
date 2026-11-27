import type { TenderCalculationSummary } from "@/domain/tenderCalculation";
import type { TenderDocument, TenderLineItem } from "@/domain/tenderLv";
import type { CommercialLineItem } from "@/domain/workspace";

export interface TenderQuoteDraft {
  title: string;
  subtitle: string;
  amount: number;
  lineItems: CommercialLineItem[];
  warnings: string[];
}

function roundMoney(value: number) {
  return Math.round(value * 100) / 100;
}

function safeTenderTitle(item: TenderLineItem) {
  return [item.ordinal, item.title].filter(Boolean).join(" ").trim();
}

export function createCommercialLineItemsFromTenderSummary(
  items: TenderLineItem[],
  summary: TenderCalculationSummary,
  options: { includeOptional?: boolean } = {},
): CommercialLineItem[] {
  const itemByOrdinal = new Map(items.map((item) => [item.ordinal, item]));

  return summary.items.flatMap((result, index) => {
    const source = itemByOrdinal.get(result.lineItemOrdinal);
    if (!source || source.type === "note") return [];
    if (source.type === "optional" && !options.includeOptional) return [];
    if (result.quantity <= 0 || result.unitPrice < 0) return [];

    return [
      {
        id: `LV-${String(index + 1).padStart(3, "0")}`,
        description: safeTenderTitle(source),
        quantity: result.quantity,
        unitPrice: result.unitPrice,
        unit: result.unit ?? undefined,
      },
    ];
  });
}

export function createTenderQuoteDraft(
  document: TenderDocument,
  summary: TenderCalculationSummary,
  options: { includeOptional?: boolean } = {},
): TenderQuoteDraft {
  const lineItems = createCommercialLineItemsFromTenderSummary(
    document.items,
    summary,
    options,
  );
  const amount = roundMoney(
    lineItems.reduce((sum, item) => sum + item.quantity * item.unitPrice, 0),
  );
  const sourceName = document.lvName || document.projectName || "Leistungsverzeichnis";

  return {
    title: `Angebot ${sourceName}`,
    subtitle: document.projectName
      ? `Aus LV ${document.lvNumber ?? "ohne Nummer"} - ${document.projectName}`
      : "Aus lokal ausgewertetem Leistungsverzeichnis",
    amount,
    lineItems,
    warnings: summary.warnings,
  };
}

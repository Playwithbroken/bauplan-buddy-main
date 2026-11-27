import type { ProjectCostEntry } from "@/services/api/projectCosts.api";
import { normalizeCalculationUnit } from "./tenderTechnicalMatch";

export interface ActualCostLearningBasis {
  key: string;
  description: string;
  unit: string;
  sampleCount: number;
  distinctInvoiceCount: number;
  minUnitCostNet: number;
  medianUnitCostNet: number;
  maxUnitCostNet: number;
  latestDate: string;
  ageDays: number | null;
  stale: boolean;
  allOriginalsPresent: boolean;
  suppliers: string[];
}

const STALE_DAYS_THRESHOLD = 180;

function normalizePositionKey(description: string, unit: string): string {
  const cleanDesc = description
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
  const cleanUnit = (normalizeCalculationUnit(unit) ?? unit.trim().toLowerCase());
  return `${cleanDesc}::${cleanUnit}`;
}

function computeMedian(sorted: number[]): number {
  const mid = Math.floor(sorted.length / 2);
  if (sorted.length % 2 === 1) return sorted[mid];
  return Math.round(((sorted[mid - 1] + sorted[mid]) / 2) * 100) / 100;
}

function diffDays(dateIso: string, referenceNow: Date): number | null {
  const parsed = new Date(`${dateIso}T00:00:00Z`);
  if (Number.isNaN(parsed.getTime())) return null;
  return Math.max(0, Math.floor((referenceNow.getTime() - parsed.getTime()) / 86_400_000));
}

/**
 * Aggregates verified actual position unit costs from approved/paid EUR supplier invoice entries.
 * Pending-review entries, non-EUR entries, and entries without positive quantity/unit are excluded.
 */
export function buildActualCostLearningBasis(
  entries: ProjectCostEntry[],
  referenceNow: Date = new Date(),
): ActualCostLearningBasis[] {
  const groups = new Map<
    string,
    {
      description: string;
      unit: string;
      unitCosts: number[];
      invoiceIds: Set<string>;
      dates: string[];
      allOriginalsPresent: boolean;
      suppliers: Set<string>;
    }
  >();

  for (const entry of entries) {
    if (entry.status !== "APPROVED" && entry.status !== "PAID") continue;
    if (entry.currency !== "EUR") continue;
    if (!entry.quantity || !entry.unit) continue;

    const qty = Number(entry.quantity.replace(",", "."));
    const net = Number(entry.actualNet.replace(",", "."));
    if (!Number.isFinite(qty) || qty <= 0 || !Number.isFinite(net) || net < 0) continue;

    const unitCost = Math.round((net / qty) * 100) / 100;
    const unit = entry.unit.trim();
    const key = normalizePositionKey(entry.description, unit);

    let bucket = groups.get(key);
    if (!bucket) {
      bucket = {
        description: entry.description.trim(),
        unit,
        unitCosts: [],
        invoiceIds: new Set<string>(),
        dates: [],
        allOriginalsPresent: true,
        suppliers: new Set<string>(),
      };
      groups.set(key, bucket);
    }

    bucket.unitCosts.push(unitCost);
    bucket.invoiceIds.add(entry.invoiceId);
    if (entry.date) bucket.dates.push(entry.date);
    if (!entry.original) bucket.allOriginalsPresent = false;
    if (entry.supplierName) bucket.suppliers.add(entry.supplierName);
  }

  const result: ActualCostLearningBasis[] = [];
  for (const [key, bucket] of groups.entries()) {
    const sorted = [...bucket.unitCosts].sort((a, b) => a - b);
    const latestDate = [...bucket.dates].sort().at(-1) ?? "";
    const ageDays = latestDate ? diffDays(latestDate, referenceNow) : null;
    result.push({
      key,
      description: bucket.description,
      unit: bucket.unit,
      sampleCount: sorted.length,
      distinctInvoiceCount: bucket.invoiceIds.size,
      minUnitCostNet: sorted[0],
      medianUnitCostNet: computeMedian(sorted),
      maxUnitCostNet: sorted[sorted.length - 1],
      latestDate,
      ageDays,
      stale: ageDays !== null ? ageDays > STALE_DAYS_THRESHOLD : true,
      allOriginalsPresent: bucket.allOriginalsPresent,
      suppliers: Array.from(bucket.suppliers),
    });
  }

  return result.sort((a, b) => b.sampleCount - a.sampleCount || a.description.localeCompare(b.description, "de"));
}

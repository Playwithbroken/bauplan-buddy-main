import type { InvoiceExtraction } from './documentInboxExtraction';
import { allocateAncillaryCost, classifyAncillaryCost, recommendedAncillaryAllocationMethod, type AncillaryAllocationMethod } from './ancillaryCostAllocation';
import { isStructuredInvoiceExtraction } from './documentEInvoiceValidation';
import { calculateInvoiceLineAmounts } from './invoiceLineAmounts';

// Provisional safety gate, not a calibrated probability of factual correctness.
export const MIN_OCR_INVOICE_CONFIDENCE = 0.85;

export type MatchCandidateLine = {
  id: string; description: string; sku?: string; unit: string; quantity: number;
  receivedQuantity: number; alreadyInvoicedQuantity: number; unitPrice: number;
};
export type MatchCandidate = {
  id: string; number: string; version: number; supplierName: string; currency: string; totalAmount: number;
  projectId?: string | null; confirmationNumber?: string; confirmationAmount?: number;
  deliveryNoteNumbers: string[]; lines: MatchCandidateLine[];
};

const normalized = (value?: string) => (value ?? '').normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
const tokens = (value?: string) => new Set(normalized(value).split(' ').filter((token) => token.length > 1));
const ratioDifference = (left?: number, right?: number) => left === undefined || right === undefined
  ? null : Math.abs(left - right) / Math.max(Math.abs(right), 0.01);
const round = (value: number, digits = 2) => Math.round((value + Number.EPSILON) * 10 ** digits) / 10 ** digits;

// Only spelling aliases, never implicit quantity or price conversions.
const comparableUnit = (value?: string) => {
  const unit = (value ?? '').normalize('NFKC').toLowerCase().trim().replace(/\.$/, '');
  return ['c62', 'stk', 'stück', 'stueck', 'pcs'].includes(unit) ? 'piece' : unit;
};
const sameUnit = (left?: string, right?: string) => Boolean(comparableUnit(left)) && comparableUnit(left) === comparableUnit(right);

const descriptionSimilarity = (left: string, right: string) => {
  const a = normalized(left); const b = normalized(right);
  if (!a || !b) return 0;
  if (a === b) return 1;
  const aTokens = tokens(a); const bTokens = tokens(b);
  const intersection = [...aTokens].filter((token) => bTokens.has(token)).length;
  const union = new Set([...aTokens, ...bTokens]).size;
  return union ? intersection / union : 0;
};

export const buildDocumentInboxMatchProposal = (invoice: InvoiceExtraction, orders: MatchCandidate[]) => {
  const refs = new Set(invoice.orderReferences.map(normalized).filter(Boolean));
  const supplier = normalized(invoice.supplierName);
  const candidates = orders.map((order) => {
    const exactOrderReference = refs.has(normalized(order.number)) || Boolean(order.confirmationNumber && refs.has(normalized(order.confirmationNumber)));
    const orderSupplier = normalized(order.supplierName);
    const supplierMatch = Boolean(supplier && orderSupplier && supplier === orderSupplier);
    const supplierPartialMatch = !supplierMatch && Boolean(supplier && orderSupplier && (supplier.includes(orderSupplier) || orderSupplier.includes(supplier)));
    const sameCurrency = !invoice.currency || invoice.currency === order.currency;
    const comparisonAmount = order.confirmationAmount ?? order.totalAmount;
    const amountDeviation = ratioDifference(invoice.netAmount, comparisonAmount);
    let score = exactOrderReference ? 60 : 0;
    score += supplierMatch ? 20 : supplierPartialMatch ? 10 : 0;
    score += sameCurrency ? 5 : -25;
    score += amountDeviation !== null && amountDeviation <= 0.005 ? 15 : amountDeviation !== null && amountDeviation <= 0.02 ? 8 : 0;
    const reasons = [
      exactOrderReference ? 'Bestell- oder Auftragsbestätigungsnummer stimmt überein' : null,
      supplierMatch ? 'Lieferant stimmt exakt überein' : supplierPartialMatch ? 'Lieferantenname stimmt teilweise überein' : 'Lieferant stimmt nicht eindeutig überein',
      sameCurrency ? 'Währung stimmt überein' : 'Währung weicht ab',
      amountDeviation === null ? 'Betragsvergleich nicht möglich' : `Nettoabweichung zum ${order.confirmationAmount === undefined ? 'Bestellwert' : 'bestätigten Auftragswert'} ${round(amountDeviation * 100)} %`,
    ].filter((reason): reason is string => Boolean(reason));
    return { order, score: Math.max(0, Math.min(100, score)), exactOrderReference, supplierMatch, sameCurrency, reasons };
  }).sort((a, b) => b.score - a.score || a.order.number.localeCompare(b.order.number));

  const top = candidates[0]; const second = candidates[1];
  const exactEligible = candidates.filter((candidate) => candidate.exactOrderReference && candidate.supplierMatch && candidate.sameCurrency);
  const matchingCandidates = exactEligible.length ? exactEligible : top ? [top] : [];
  const multiOrderMatch = exactEligible.length > 1;
  const safeTop = top && top.exactOrderReference && top.supplierMatch && top.sameCurrency && top.score >= 70;
  const decision = multiOrderMatch ? 'LIKELY_MULTI_MATCH' : safeTop ? 'LIKELY_MATCH' : top && top.score >= 55 && (!second || top.score - second.score >= 15) ? 'REVIEW_REQUIRED' : 'NO_SAFE_MATCH';
  const assignedOrderLineIds = new Set<string>();
  const lineComparisons = !top ? [] : invoice.positions.map((position) => {
    let effectivePrice = position.unitPrice;
    let adjustmentCalculationValid = true;
    if (position.adjustments?.length) {
      try { effectivePrice = calculateInvoiceLineAmounts(position).netAmount / position.quantity!; }
      catch { adjustmentCalculationValid = false; effectivePrice = undefined; }
    }
    const ranked = matchingCandidates.flatMap((candidate) => candidate.order.lines.filter((line) => !assignedOrderLineIds.has(line.id)).map((line) => {
      const similarity = Math.max(descriptionSimilarity(position.description, line.description), descriptionSimilarity(position.description, line.sku ?? ''));
      const priceDeviation = ratioDifference(effectivePrice, line.unitPrice);
      const availableQuantity = Math.max(0, line.receivedQuantity - line.alreadyInvoicedQuantity);
      let score = similarity * 50;
      if (sameUnit(position.unit, line.unit)) score += 10;
      if (priceDeviation !== null && priceDeviation <= 0.001) score += 30;
      else if (priceDeviation !== null && priceDeviation <= 0.02) score += 20;
      if (position.quantity !== undefined && position.quantity <= availableQuantity + 0.0005) score += 10;
      return { order: candidate.order, line, score, similarity, priceDeviation, availableQuantity };
    })).sort((a, b) => b.score - a.score);
    const best = ranked[0]; const runnerUp = ranked[1];
    const unambiguous = best && best.score >= 45 && (!runnerUp || best.score - runnerUp.score >= 10);
    if (!unambiguous) return {
      invoiceLineNumber: position.lineNumber, description: position.description, status: 'UNASSIGNED' as const,
      reason: 'Keine eindeutige Bestellposition. Mögliche Rüst-, Fracht-, Beschichtungs- oder sonstige Nebenkosten separat prüfen.',
    };
    assignedOrderLineIds.add(best.line.id);
    const invalidValues = !adjustmentCalculationValid || !Number.isFinite(position.quantity) || (position.quantity ?? 0) <= 0
      || !Number.isFinite(position.unitPrice) || (position.unitPrice ?? -1) < 0;
    const unitMismatch = !sameUnit(position.unit, best.line.unit);
    const exceedsReceived = position.quantity !== undefined && position.quantity > best.availableQuantity + 0.0005;
    const priceOutsideTolerance = best.priceDeviation !== null && best.priceDeviation > 0.02;
    return {
      invoiceLineNumber: position.lineNumber, description: position.description,
      status: exceedsReceived ? 'BLOCKED' as const : invalidValues || unitMismatch || priceOutsideTolerance || best.similarity < 0.35 ? 'REVIEW_REQUIRED' as const : 'MATCHED' as const,
      orderId: best.order.id, orderNumber: best.order.number, orderLineId: best.line.id, orderDescription: best.line.description,
      orderedQuantity: best.line.quantity, receivedQuantity: best.line.receivedQuantity,
      alreadyInvoicedQuantity: best.line.alreadyInvoicedQuantity, availableQuantity: round(best.availableQuantity, 3),
      invoiceQuantity: position.quantity, orderUnitPrice: best.line.unitPrice, invoiceUnitPrice: position.unitPrice,
      priceDeviationPercent: best.priceDeviation === null ? null : round(best.priceDeviation * 100, 4),
      reason: exceedsReceived ? 'Rechnungsmenge ist nicht vollständig durch freie Wareneingänge gedeckt.'
        : invalidValues ? 'Menge oder Einzelpreis fehlt bzw. ist ungültig. Erkannte Positionswerte vor der Übernahme prüfen.'
          : unitMismatch ? `Einheit fehlt oder weicht ab: Rechnung „${position.unit || '?'}“, Bestellung „${best.line.unit || '?'}“. Keine automatische Mengen- oder Preisumrechnung.`
        : priceOutsideTolerance ? 'Preisabweichung liegt über 2 %.'
          : best.similarity < 0.35 ? 'Zuordnung basiert überwiegend auf Menge oder Preis; Beschreibung prüfen.' : 'Position ist plausibel zugeordnet.',
    };
  });

  const documentChecks: Array<{ code: string; severity: 'INFO' | 'REVIEW_REQUIRED' | 'BLOCKED'; message: string }> = [];
  if (invoice.format === 'OCR' && (!Number.isFinite(invoice.confidence)
    || invoice.confidence < MIN_OCR_INVOICE_CONFIDENCE || invoice.confidence > 1)) {
    documentChecks.push({ code: 'OCR_CONFIDENCE_REVIEW', severity: 'REVIEW_REQUIRED',
      message: 'Die OCR-Erkennung ist zu unsicher. Bitte einen besser lesbaren Beleg hochladen oder erneut auslesen; eine Übernahme ist bis zur Klärung gesperrt.' });
  }
  if (invoice.netAmount !== undefined && invoice.taxAmount !== undefined && invoice.grossAmount !== undefined) {
    const arithmeticDeviation = Math.abs(invoice.netAmount + invoice.taxAmount - invoice.grossAmount);
    documentChecks.push(arithmeticDeviation > 0.02
      ? { code: 'TOTAL_ARITHMETIC_MISMATCH', severity: 'BLOCKED', message: `Netto plus Steuer weicht um ${round(arithmeticDeviation)} von Brutto ab.` }
      : { code: 'TOTAL_ARITHMETIC_OK', severity: 'INFO', message: 'Netto, Steuer und Brutto sind rechnerisch stimmig.' });
  } else documentChecks.push({ code: 'TOTAL_ARITHMETIC_INCOMPLETE', severity: 'REVIEW_REQUIRED', message: 'Der rechnerische Gesamtbetragscheck ist wegen fehlender Werte nicht vollständig.' });
  // Structured price bases are normalized at extraction. Line adjustments stay explicit.
  // Deviations therefore require explanation, rather than declaring the supplier bill invalid.
  let completePositionAmounts = invoice.positions.length > 0;
  let positionSumCents = 0;
  invoice.positions.forEach((position, index) => {
    const { quantity, unitPrice, netAmount } = position;
    const suffix = index + 1;
    const amountCents = netAmount === undefined ? Number.NaN : Math.round((netAmount + Number.EPSILON) * 100);
    if (!Number.isSafeInteger(amountCents)) completePositionAmounts = false;
    else positionSumCents += amountCents;
    const adjustments = position.adjustments ?? [];
    let calculated = Number.NaN;
    try { calculated = calculateInvoiceLineAmounts(position).netAmount; }
    catch { /* Invalid or unsupported values must keep the document in review. */ }
    if (adjustments.length) documentChecks.push({ code: `POSITION_ADJUSTMENTS_REVIEW_${suffix}`, severity: Number.isFinite(calculated) ? 'INFO' : 'REVIEW_REQUIRED',
      message: `Position ${position.lineNumber}: ${adjustments.map((adjustment) => `${adjustment.kind === 'ALLOWANCE' ? 'Rabatt' : adjustment.kind === 'CHARGE' ? 'Zuschlag' : 'Unklare Korrektur'} ${Number.isFinite(adjustment.amount) ? adjustment.amount!.toFixed(2) : '?'}`).join(', ')}. ${Number.isFinite(calculated) ? 'Korrekturen werden getrennt gespeichert und im Preisvergleich berücksichtigt.' : 'Korrekturen sind nicht sicher berechenbar; Übernahme gesperrt.'}` });
    const calculatedCents = Math.round((calculated + Number.EPSILON) * 100);
    if (!Number.isFinite(quantity) || !Number.isFinite(unitPrice) || !Number.isSafeInteger(amountCents) || !Number.isSafeInteger(calculatedCents)) {
      documentChecks.push({ code: `POSITION_ARITHMETIC_INCOMPLETE_${suffix}`, severity: 'REVIEW_REQUIRED',
        message: `Position ${position.lineNumber}: Menge, Einzelpreis oder Positionsbetrag fehlt bzw. ist nicht sicher berechenbar.` });
    } else if (Math.abs(calculatedCents - amountCents) > 2) {
      documentChecks.push({ code: `POSITION_ARITHMETIC_MISMATCH_${suffix}`, severity: 'REVIEW_REQUIRED',
        message: `Position ${position.lineNumber}: Menge × Einzelpreis${adjustments.length ? ' einschließlich erkannter Rabatte/Zuschläge' : ''} ergibt ${(calculatedCents / 100).toFixed(2)}, erkannt wurden ${(amountCents / 100).toFixed(2)}. Rabatt, Zuschlag oder Preisbasis prüfen.` });
    }
  });
  if (completePositionAmounts && Number.isSafeInteger(positionSumCents) && Number.isFinite(invoice.netAmount)) {
    const invoiceNetCents = Math.round((invoice.netAmount! + Number.EPSILON) * 100);
    if (Math.abs(positionSumCents - invoiceNetCents) > 2) documentChecks.push({ code: 'POSITION_SUM_MISMATCH', severity: 'REVIEW_REQUIRED',
      message: 'Die Summe der erkannten Positionsbeträge weicht vom Rechnungsnetto ab. Fehlende Positionen sowie Beleg-Rabatte oder Zuschläge prüfen.' });
  }
  // A reference or matching total is not proof that the invoice belongs to this supplier.
  // Keep this as a document check so both the UI and server conversion gate enforce it.
  if (top && (!top.supplierMatch || candidates.some((candidate) => candidate.exactOrderReference && !candidate.supplierMatch))) {
    documentChecks.push({ code: 'SUPPLIER_IDENTITY_REVIEW', severity: 'REVIEW_REQUIRED',
      message: 'Der Lieferantenname fehlt oder stimmt mit einer vorgeschlagenen bzw. referenzierten Bestellung nicht eindeutig überein. Lieferant vor der Übernahme prüfen; Bestellnummer und Betrag allein reichen nicht aus.' });
  }
  if (invoice.taxRate === 0) documentChecks.push({ code: 'ZERO_TAX_REVIEW', severity: 'REVIEW_REQUIRED', message: '0 % Steuer erkannt. Steuerfall und gegebenenfalls § 13b UStG vor der Buchung bestätigen.' });
  else if (invoice.taxRate !== undefined && invoice.netAmount !== undefined && invoice.taxAmount !== undefined) {
    const expectedTax = invoice.netAmount * invoice.taxRate / 100;
    if (Math.abs(expectedTax - invoice.taxAmount) > 0.02) documentChecks.push({ code: 'TAX_RATE_MISMATCH', severity: 'REVIEW_REQUIRED', message: 'Steuerbetrag und erkannter Steuersatz passen rechnerisch nicht zusammen.' });
  }
  if (isStructuredInvoiceExtraction(invoice)) {
    documentChecks.push(!invoice.standardValidation
      ? { code: 'EINVOICE_STANDARD_VALIDATION_MISSING', severity: 'BLOCKED', message: 'Die verpflichtende EN-16931-Normprüfung fehlt.' }
      : invoice.standardValidation.accepted
        ? { code: 'EINVOICE_STANDARD_VALIDATION_PASSED', severity: 'INFO', message: `Normprüfung ${invoice.standardValidation.standard} bestanden.` }
        : { code: 'EINVOICE_STANDARD_VALIDATION_FAILED', severity: 'BLOCKED', message: `Normprüfung ${invoice.standardValidation.standard} nicht bestanden.` });
  }

  const allocationByOrder = new Map<string, { orderId: string; orderNumber: string; allocatedNetAmount: number; lineCount: number }>();
  lineComparisons.forEach((comparison, index) => {
    if (!('orderId' in comparison) || !comparison.orderId || !comparison.orderNumber) return;
    const position = invoice.positions[index];
    const netAmount = position.netAmount ?? ((position.quantity ?? 0) * (position.unitPrice ?? 0));
    const current = allocationByOrder.get(comparison.orderId) ?? { orderId: comparison.orderId, orderNumber: comparison.orderNumber, allocatedNetAmount: 0, lineCount: 0 };
    current.allocatedNetAmount = round(current.allocatedNetAmount + netAmount);
    current.lineCount += 1;
    allocationByOrder.set(comparison.orderId, current);
  });
  const orderById = new Map(orders.map((order) => [order.id, order]));
  const ancillaryTargets = [...allocationByOrder.values()].map((allocation) => ({
    orderId: allocation.orderId,
    orderNumber: allocation.orderNumber,
    projectId: orderById.get(allocation.orderId)?.projectId ?? null,
    baseNetAmount: allocation.allocatedNetAmount,
  }));
  const ancillaryCostSuggestions = lineComparisons.flatMap((comparison, index) => {
    if (comparison.status !== 'UNASSIGNED' || ancillaryTargets.length === 0) return [];
    const position = invoice.positions[index];
    const costType = classifyAncillaryCost(position.description);
    const netAmount = position.netAmount ?? ((position.quantity ?? 0) * (position.unitPrice ?? 0));
    if (!costType || !Number.isFinite(netAmount) || netAmount <= 0) return [];
    const recommendedMethod = recommendedAncillaryAllocationMethod(costType, ancillaryTargets.length);
    const methods: AncillaryAllocationMethod[] = ancillaryTargets.length === 1
      ? ['DIRECT']
      : ['EQUAL_ORDERS', 'PROPORTIONAL_NET'];
    return [{
      invoiceLineNumber: position.lineNumber,
      description: position.description,
      costType,
      netAmount: round(netAmount),
      recommendedMethod,
      options: methods.flatMap((method) => {
        try { return [{ method, allocations: allocateAncillaryCost(round(netAmount), ancillaryTargets, method) }]; }
        catch (error) {
          if (error instanceof Error && error.message === 'ancillary_cost_amount_too_small_for_targets') return [];
          throw error;
        }
      }),
    }];
  });
  if (ancillaryCostSuggestions.length) {
    if (invoice.positions.some((position) => position.adjustments?.length
      && ancillaryCostSuggestions.some((suggestion) => suggestion.invoiceLineNumber === position.lineNumber))) {
      documentChecks.push({ code: 'ANCILLARY_POSITION_ADJUSTMENTS_UNSUPPORTED', severity: 'REVIEW_REQUIRED',
        message: 'Rabatte/Zuschläge auf separat verteilten Nebenkosten benötigen eine eigene Prüfung. Die getrennte Speicherung ist derzeit nur für zugeordnete Bestellpositionen verfügbar.' });
    }
    const total = round(ancillaryCostSuggestions.reduce((sum, suggestion) => sum + suggestion.netAmount, 0));
    documentChecks.push({
      code: 'ANCILLARY_COST_ALLOCATION_REQUIRED', severity: 'REVIEW_REQUIRED',
      message: `${ancillaryCostSuggestions.length} Nebenkostenposition(en) über ${total.toFixed(2)} müssen mit einem Verteilungsschlüssel bestätigt werden.`,
    });
  }

  return {
    decision,
    recommendedOrderId: top?.order.id ?? null,
    recommendedOrderNumber: top?.order.number ?? null,
    score: top?.score ?? 0,
    candidates: candidates.filter((candidate, index) => index < 5 || candidate.exactOrderReference).map(({ order, score, reasons }) => ({
      orderId: order.id, orderNumber: order.number, orderVersion: order.version, supplierName: order.supplierName, projectId: order.projectId ?? null,
      score, reasons, deliveryNoteNumbers: order.deliveryNoteNumbers,
    })),
    documentChecks,
    orderAllocations: [...allocationByOrder.values()],
    ancillaryCostSuggestions,
    lineComparisons,
  };
};

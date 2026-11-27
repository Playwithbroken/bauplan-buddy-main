import { useEffect, useId, useMemo, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { BusinessPartnerCustomerSelect } from "@/components/business-partner/BusinessPartnerCustomerSelect";
import { quotesApi } from "@/services/api/quotes.api";
import { ApiError } from "@/services/apiClient";
import type { BusinessPartnerOption } from "@/services/api/procurement.api";
import { useAuth } from "@/contexts/AuthContext";
import { DialogAccountProvider } from "@/contexts/DialogAccountContext";
import { FormDraftNotice } from "@/components/ui/form-draft-notice";
import { useScopedFormDraft } from "@/hooks/useScopedFormDraft";
import { useFormChanges } from "@/hooks/useFormChanges";
import { parseCalculationAssistantRecovery, type CalculationAssistantRecovery } from "@/domain/calculationAssistantRecovery";
import { createTenderSuggestionAdoption, normalizeTenderExperienceRecord, suggestTenderCalculationRecipes, type TenderExperienceRecord, type TenderSuggestionAdoption } from "@/domain/tenderLearning";
import { buildCalculationAssistantDraft, calculationCostLabels, calculationRateLabels, createCalculationAssistantPosition, isEmptyCalculationStarter, type CalculationAssistantPosition, type CalculationPositionField, type CalculationRateField } from "@/domain/calculationAssistantDraft";
import {CompanyPositionPicker} from '@/components/position-catalog/CompanyPositionPicker';
import {calculationPositionFromCompanyTemplate,calculationPositionFromServiceRecipe} from './companyTemplateQuoteItem';
import { calculationCatalogApi, type CommercialServiceRecipeRecord, type CommercialWageGroupRecord } from '@/services/api/calculationCatalogApi';
import { CentralDictationPanel } from './CentralDictationPanel';
import { CentralTenderImportPanel } from './CentralTenderImportPanel';
import { TenderBatchPriceReview, type TenderBatchPriceRow } from './TenderBatchPriceReview';
import { CalculationPositionsOverview } from './CalculationPositionsOverview';
import { CalculationArchiveControls } from './CalculationArchiveControls';
import { useCalculationArchive } from '@/hooks/useCalculationArchive';
import { projectNameFromEmailSubject } from '@/domain/quoteCalculationArchive';
import { applyTenderPdfOcr, parseCustomerTenderInput, type TenderReviewState } from '@/domain/calculationTenderImport';
import { normalizeCalculationUnit } from '@/domain/tenderTechnicalMatch';
import { alreadyAdoptedTenderPositions, tenderTextFingerprint, trackTenderPositions } from '@/domain/tenderPositionTracking';
import type { TenderOcrProgress } from '@/domain/tenderPdfOcr';
import { CalculationPurchasePricesDialog } from './CalculationPurchasePricesDialog';
import { PositionExperiencePicker } from './PositionExperiencePicker';
import { QuoteTenderOriginDetails } from './QuoteTenderOriginDetails';
import { digestTenderFile, encodeTenderFile, inspectTenderFile } from '@/domain/quoteTenderFile';
import { QUOTE_TENDER_ORIGINAL_BYTES, quoteTenderFileKey, tenderComparisonTitle, type QuoteTenderFile } from '../../../backend/common/src/quoteTenderOrigin';
import type { LaborExperienceReference } from '../../../backend/common/src/laborExperience';
import type { MaterialExperienceReference } from '../../../backend/common/src/materialExperience';
import type { CalculationPurchasePrice } from '@/services/api/projectCosts.api';

const money = (value: number) => new Intl.NumberFormat("de-DE", { style: "currency", currency: "EUR" }).format(value);
const unitMoney = new Intl.NumberFormat('de-DE', { style: 'currency', currency: 'EUR', maximumFractionDigits: 4 });
const quantity = (value: number) => new Intl.NumberFormat("de-DE", { maximumFractionDigits: 3 }).format(value);
const referenceDate = (value: string) => new Intl.DateTimeFormat("de-DE").format(new Date(value));
const calculationDraftMaxLength = 1_800_000; // Up to 100 editable positions and their original LV text.

export function CentralCalculationAssistant({ onCreated }: { onCreated?: () => void }) {
  const { user, hasRole } = useAuth();
  const allowed = hasRole(["ADMIN", "MANAGER", "USER"]);
  if (!allowed) return <p className="text-sm text-muted-foreground">Keine Berechtigung für Kalkulation und historische Angebotspreise.</p>;
  // Remount before any effect can persist the previous account's state in a new scope.
  return <DialogAccountProvider key={`${user?.organizationId}:${user?.id}`} organizationId={user?.organizationId} userId={user?.id}>
    <CalculationAssistantContent onCreated={onCreated} />
  </DialogAccountProvider>;
}

function CalculationAssistantContent({ onCreated }: { onCreated?: () => void }) {
  const { user, hasRole } = useAuth();
  const allowed = hasRole(["ADMIN", "MANAGER", "USER"]);
  const [records, setRecords] = useState<TenderExperienceRecord[]>([]);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [historyError, setHistoryError] = useState("");
  const [positions, setPositions] = useState([createCalculationAssistantPosition("1")]);
  const [rates, setRates] = useState<Record<CalculationRateField, string>>({ laborRate: "", overheadPercent: "", riskPercent: "", marginPercent: "" });
  const [references, setReferences] = useState<Record<string, TenderSuggestionAdoption>>({});
  const [customer, setCustomer] = useState<BusinessPartnerOption | null>(null);
  const [projectName, setProjectName] = useState("");
  const [emailSubject, setEmailSubject] = useState('');
  const [savedQuoteId, setSavedQuoteId] = useState<string>();
  const [reviewed, setReviewed] = useState(false);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");
  const [saveError, setSaveError] = useState("");
  const [catalogOpen,setCatalogOpen]=useState(false),[catalogError,setCatalogError]=useState('');
  const [tenderImportOpen, setTenderImportOpen] = useState(false);
  const [tenderReview, setTenderReview] = useState<TenderReviewState>(null);
  const [tenderDocumentKey, setTenderDocumentKey] = useState<string | null>(null);
  const [scanProgress, setScanProgress] = useState<TenderOcrProgress | null>(null);
  const [scanError, setScanError] = useState('');
  const scanController = useRef<AbortController | null>(null);
  const [tenderFiles, setTenderFiles] = useState<Record<string, File>>({});
  const [originalError, setOriginalError] = useState('');
  const [omitMissingOriginals, setOmitMissingOriginals] = useState('');
  const [dictationOpen, setDictationOpen] = useState(false);
  const [wageGroups, setWageGroups] = useState<CommercialWageGroupRecord[]>([]);
  const [catalogSources,setCatalogSources]=useState<Record<string,{code:string;version:number}>>({});
  const [serviceRecipes, setServiceRecipes] = useState<CommercialServiceRecipeRecord[]>([]);
  const [purchasePicker, setPurchasePicker] = useState<{ positionId: string; initialSource?: CalculationPurchasePrice } | null>(null);
  const [purchaseSources, setPurchaseSources] = useState<Record<string, CalculationPurchasePrice>>({});
  const [experiencePicker, setExperiencePicker] = useState<{ positionId: string; kind: 'labor' | 'material'; importReview?: boolean } | null>(null);
  const [recentImport, setRecentImport] = useState<{ positionIds: string[]; source: 'LV' | 'Diktat' } | null>(null);
  const [laborSources, setLaborSources] = useState<Record<string, LaborExperienceReference>>({});
  const [materialSources, setMaterialSources] = useState<Record<string, MaterialExperienceReference>>({});
  const catalogId=useId();
  const firmRatesId = `${catalogId}-rates`;
  const positionFieldId = (id: string, field: CalculationPositionField) => `${catalogId}-position-${id}-${field}`;
  const canUseCatalog=hasRole(['ADMIN','MANAGER']);
  const calculationArchive = useCalculationArchive(canUseCatalog ? user?.organizationId : undefined, user?.id);
  const sequence = useRef(1);
  const busy = useRef(false);
  const epoch = useRef(0);
  const tenderImportEpoch = useRef(0);
  const activeTenderFile = useRef<{ source: QuoteTenderFile | null; file: File } | null>(null);
  function cancelTenderScan() {
    scanController.current?.abort();
    scanController.current = null;
    setScanProgress(null);
  }
  const resetImportPanels = () => {
    ++tenderImportEpoch.current;
    activeTenderFile.current = null;
    cancelTenderScan();
    setScanError('');
    setTenderFiles({});
    setOriginalError('');
    setOmitMissingOriginals('');
    setTenderReview(null);
    setTenderDocumentKey(null);
    setTenderImportOpen(false);
    setDictationOpen(false);
  };
  async function importTender(input: { text?: string; file?: File }) {
    const request = ++tenderImportEpoch.current;
    activeTenderFile.current = null;
    cancelTenderScan();
    setScanError('');
    setTenderDocumentKey(null);
    setTenderReview('loading');
    try {
      const [result, source] = await Promise.all([parseCustomerTenderInput(input),
        input.file ? inspectTenderFile(input.file).catch(() => null) : null]);
      if (tenderImportEpoch.current !== request) return;
      if (input.file) activeTenderFile.current = { source, file: input.file };
      setTenderDocumentKey(input.file ? source?.sha256 ?? crypto.randomUUID() : tenderTextFingerprint(input.text ?? ''));
      setTenderReview(input.file && !source ? { ...result, originalFileUnavailable: true } : result);
      const suggestedName = result.document.projectName?.trim().slice(0, 120);
      if (suggestedName) setProjectName(current => current.trim() ? current : suggestedName);
    } catch {
      if (tenderImportEpoch.current === request) setTenderReview('error');
    }
  }
  async function scanTenderPages(pages: number[]) {
    const active = activeTenderFile.current;
    if (!active || !tenderReview || typeof tenderReview !== 'object' || !tenderReview.pdf || scanController.current || busy.current || !pages.length) return;
    const controller = new AbortController();
    scanController.current = controller;
    setScanProgress({ page: pages[0], completed: 0, total: pages.length });
    setScanError('');
    try {
      const { recognizeTenderPdfPages } = await import('@/domain/tenderPdfOcr');
      const recognized = await recognizeTenderPdfPages(active.file, pages, controller.signal, progress => {
        if (scanController.current === controller) setScanProgress(progress);
      });
      if (scanController.current === controller) {
        const result = applyTenderPdfOcr(tenderReview, recognized);
        setTenderReview(result);
        const suggestedName = result.document.projectName?.trim().slice(0, 120);
        if (suggestedName) setProjectName(current => current.trim() ? current : suggestedName);
      }
    } catch {
      if (scanController.current === controller) setScanError('Die Texterkennung konnte nicht abgeschlossen werden. Bitte versuche es mit der betreffenden Seite erneut.');
    } finally {
      if (scanController.current === controller) {
        scanController.current = null;
        setScanProgress(null);
      }
    }
  }
  function withTenderFile(positions: CalculationAssistantPosition[]) {
    const active = activeTenderFile.current;
    const source = active?.source;
    if (!active || !source || !positions.some(position => position.tenderOrigin?.sourceLabel === source.fileName)) return positions;
    setTenderFiles(files => ({ ...files, [quoteTenderFileKey(source)]: active.file }));
    return positions.map(position => position.tenderOrigin?.sourceLabel === source.fileName ? { ...position, tenderFile: source } : position);
  }
  async function reattachTenderFile(expected: QuoteTenderFile, file: File) {
    const request = tenderImportEpoch.current;
    setOriginalError('');
    try {
      if (file.size !== expected.byteSize || await digestTenderFile(file) !== expected.sha256) throw new Error('tender_file_changed');
      if (request === tenderImportEpoch.current) setTenderFiles(files => ({ ...files, [quoteTenderFileKey(expected)]: file }));
    } catch {
      if (request === tenderImportEpoch.current) setOriginalError(`Die Datei stimmt nicht mit „${expected.fileName}“ überein. Bitte die ursprüngliche Datei auswählen.`);
    }
  }
  const recoveryValue: CalculationAssistantRecovery = { schemaVersion: 1, positions, rates, projectName };
  const changes = useFormChanges({ ...recoveryValue, customerId: customer?.id ?? null, reviewed, references });
  const formDraft = useScopedFormDraft('calculation-assistant', true, recoveryValue, value => {
    if (busy.current) return false;
    const recovered = parseCalculationAssistantRecovery(value);
    if (!recovered) return false;
    setPositions(recovered.positions); setRates(recovered.rates); setProjectName(recovered.projectName);
    sequence.current = recovered.positions.length;
    setCustomer(null); setReferences({}); setCatalogSources({}); setCatalogError(''); setReviewed(false); setMessage(''); setSaveError('');
    setPurchaseSources({}); setPurchasePicker(null);
    setLaborSources({}); setMaterialSources({});
    setExperiencePicker(null); setRecentImport(null);
    resetImportPanels();
    return true;
  }, calculationDraftMaxLength, 'device');
  useEffect(() => () => { ++tenderImportEpoch.current; scanController.current?.abort(); scanController.current = null; }, []);
  useEffect(() => {
    if (!changes.dirty && !saving) return;
    const warn = (event: BeforeUnloadEvent) => { event.preventDefault(); event.returnValue = ''; };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [changes.dirty, saving]);

  useEffect(() => {
    if ((!catalogOpen && !tenderImportOpen && !dictationOpen) || !canUseCatalog) return;
    let active = true;
    void calculationCatalogApi.listServiceRecipes(true)
      .then(list => { if (active) setServiceRecipes(list); })
      .catch(() => { if (active) setServiceRecipes([]); });
    if (dictationOpen) {
      void calculationCatalogApi.listWageGroups(true)
        .then(list => { if (active) setWageGroups(list); })
        .catch(() => { if (active) setWageGroups([]); });
    }
    return () => { active = false; };
  }, [catalogOpen, tenderImportOpen, dictationOpen, canUseCatalog, user?.organizationId]);

  useEffect(() => {
    const requestEpoch=epoch;
    const current = ++requestEpoch.current;
    setRecords([]); setNextCursor(null); setHistoryError("");
    setPositions([createCalculationAssistantPosition("1")]); setReferences({}); setCustomer(null);
    setRates({ laborRate: "", overheadPercent: "", riskPercent: "", marginPercent: "" });
    setProjectName(""); setReviewed(false); setMessage(""); setSaveError("");
    setCatalogOpen(false);setCatalogError('');setCatalogSources({});
    setPurchaseSources({}); setPurchasePicker(null);
    setLaborSources({}); setMaterialSources({});
    setExperiencePicker(null); setRecentImport(null);
    busy.current = false; setSaving(false);
    if (!allowed) return;
    setHistoryLoading(true);
    quotesApi.getCalculationHistory().then(page => {
      if (epoch.current !== current) return;
      setRecords(page.records.map(normalizeTenderExperienceRecord).filter((record): record is TenderExperienceRecord => record !== null));
      setNextCursor(page.nextCursor);
    }).catch(() => { if (epoch.current === current) setHistoryError("Erfahrungswerte konnten nicht geladen werden. Ohne Vergleichswerte können Sie trotzdem manuell kalkulieren."); })
      .finally(() => { if (epoch.current === current) setHistoryLoading(false); });
    return () => { ++requestEpoch.current; };
  }, [user?.organizationId, user?.id, allowed]);
  useEffect(()=>{if(!canUseCatalog){setCatalogOpen(false);setCatalogError('');setCatalogSources({});setPurchaseSources({});setPurchasePicker(null);
    setLaborSources({}); setMaterialSources({}); setExperiencePicker(null); setRecentImport(null);}},[canUseCatalog]);

  const draft = useMemo(() => buildCalculationAssistantDraft(positions, rates), [positions, rates]);
  const tenderOriginals = useMemo(() => [...new Map(positions.flatMap(({ tenderFile }) => tenderFile ? [[quoteTenderFileKey(tenderFile), tenderFile] as const] : [])).entries()], [positions]);
  useEffect(() => {
    const referenced = new Set(tenderOriginals.map(([key]) => key));
    setTenderFiles(files => Object.keys(files).some(key => !referenced.has(key))
      ? Object.fromEntries(Object.entries(files).filter(([key]) => referenced.has(key))) : files);
  }, [tenderOriginals]);
  const missingOriginals = tenderOriginals.filter(([key]) => !tenderFiles[key]);
  const availableOriginals = tenderOriginals.filter(([key]) => tenderFiles[key]);
  const missingOriginalKey = missingOriginals.map(([key]) => key).sort().join('\n');
  const originalsTooLarge = availableOriginals.reduce((sum, [, file]) => sum + file.byteSize, 0) > QUOTE_TENDER_ORIGINAL_BYTES;
  const originalsReady = !originalsTooLarge && (!missingOriginalKey || omitMissingOriginals === missingOriginalKey);
  const purchasePositionIndex = positions.findIndex(position => position.id === purchasePicker?.positionId);
  const purchasePosition = positions[purchasePositionIndex];
  const experiencePositionIndex = positions.findIndex(position => position.id === experiencePicker?.positionId);
  const experiencePosition = positions[experiencePositionIndex];
  const tenderExperiencePositions = positions.filter(position => position.tenderOrigin);
  const importedPositions = positions.filter(position => recentImport?.positionIds.includes(position.id));
  const importedPosition = importedPositions[0];
  const tenderPositionKeys = useMemo<ReturnType<typeof trackTenderPositions>>(() => tenderDocumentKey && tenderReview && typeof tenderReview === 'object'
    ? trackTenderPositions(tenderDocumentKey, tenderReview.document.items) : new Map(), [tenderReview, tenderDocumentKey]);
  const adoptedTenderKeys = useMemo(() => alreadyAdoptedTenderPositions(tenderDocumentKey, tenderPositionKeys, positions), [tenderDocumentKey, tenderPositionKeys, positions]);
  const batchSlots = 100 - positions.length + Number(isEmptyCalculationStarter(positions));

  function appendTenderPositions(next: CalculationAssistantPosition[], source: 'LV' | 'Diktat', bulk = false) {
    const keys = next.flatMap(position => position.tenderImportKey ? [position.tenderImportKey] : []);
    function baseRows(current: CalculationAssistantPosition[]) { return bulk && isEmptyCalculationStarter(current) ? [] : current; }
    if (busy.current || scanController.current || !next.length || baseRows(positions).length + next.length > 100 ||
        new Set(keys).size !== keys.length || keys.some(key => adoptedTenderKeys.has(key))) return false;
    const prepared = withTenderFile(next);
    setPositions(current => {
      const base = baseRows(current);
      if (base.length + prepared.length > 100 || current.some(position => position.tenderImportKey && keys.includes(position.tenderImportKey))) return current;
      return [...base, ...prepared];
    });
    setReviewed(false);
    setRecentImport({ positionIds: prepared.map(position => position.id), source });
    setMessage('');
    setSaveError('');
    return true;
  }
  const { suggestions, batchPriceRows } = useMemo(() => {
    const batchPriceRows: TenderBatchPriceRow[] = [];
    const suggestions = draft.rows.map(({ item }, index) => {
      const position = positions[index];
      const origin = position.tenderOrigin;
      const title = tenderComparisonTitle(origin, item.title, item.description);
      const target = title ? { ...item, title } : item;
      const quantity = item.quantity;
      const batchEligible = title && origin && quantity !== null && quantity > 0 && quantity <= 1000000 &&
        Number(quantity.toFixed(8)) === quantity && quantity === origin.quantity && item.unit &&
        item.unit === normalizeCalculationUnit(origin.unit) && !position.laborRate?.trim() &&
        Object.values(position.costs).every(value => value.trim() === '');
      const matches = suggestTenderCalculationRecipes(target, records, batchEligible ? records.length : 3);
      if (batchEligible) {
        const comparable = matches.filter(match => match.origin === 'central-quote' && match.source === 'experience' &&
          match.technicalMatch?.kind === 'exact' && match.freshness === 'current' && match.sourceQuantity === quantity &&
          match.suggestedUnitPrice > 0 && match.suggestedUnitPrice <= 1000000);
        const selected = comparable[0];
        if (selected && selected.priceAssessment !== 'outlier' && comparable.every(match => match.suggestedUnitPrice === selected.suggestedUnitPrice)) {
          batchPriceRows.push({ positionId: position.id, title: item.title, unit: item.unit, quantity, suggestion: selected,
            key: JSON.stringify([position.id, selected.sourceRecordId, selected.suggestedUnitPrice, selected.sourceAcceptedAt, item.title, item.description, item.unit, quantity]) });
        }
      }
      return matches.slice(0, 3);
    });
    return { suggestions, batchPriceRows };
  }, [draft.rows, positions, records]);

  function applyBatchPrices(keys: string[]) {
    if (busy.current || historyLoading || scanController.current || !keys.length) return false;
    const selected = batchPriceRows.filter(row => keys.includes(row.key));
    if (selected.length !== keys.length) return false;
    const byPosition = new Map(selected.map(row => [row.positionId, row.suggestion]));
    const adoptedAt = new Date().toISOString();
    setPositions(current => current.map(position => {
      const suggestion = byPosition.get(position.id);
      return suggestion ? { ...position, costs: { ...position.costs, explicitUnitPrice: String(suggestion.suggestedUnitPrice).replace('.', ',') } } : position;
    }));
    setReferences(current => ({ ...current, ...Object.fromEntries(selected.map(({ positionId, suggestion }) =>
      [positionId, createTenderSuggestionAdoption(positionId, suggestion, adoptedAt)])) }));
    setReviewed(false);
    setMessage('');
    setSaveError('');
    return true;
  }
  const change = (id: string, update: Partial<CalculationAssistantPosition>) => {
    setPositions(current => current.map(position => position.id === id ? { ...position, ...update } : position));
    setReferences(current => { const next = { ...current }; delete next[id]; return next; });
    setCatalogSources(current=>{const next={...current};delete next[id];return next;});
    setPurchaseSources(current => {
      const source = current[id];
      if (!source) return current;
      const itemChanged = update.title !== undefined || update.description !== undefined || update.unit !== undefined;
      const priceChanged = update.costs && (update.costs.materialCost !== source.effectiveUnitNet.replace('.', ',') || update.costs.explicitUnitPrice.trim() !== '');
      if (!itemChanged && !priceChanged) return current;
      const next = { ...current };
      delete next[id];
      return next;
    });
    setLaborSources(current => {
      const source = current[id];
      if (!source) return current;
      const itemChanged = update.title !== undefined || update.description !== undefined || update.unit !== undefined;
      const timeChanged = update.costs && (update.costs.laborHours !== source.hoursPerUnit.replace('.', ',') || update.costs.explicitUnitPrice.trim() !== '');
      if (!itemChanged && !timeChanged) return current;
      const next = { ...current };
      delete next[id];
      return next;
    });
    setMaterialSources(current => {
      const source = current[id];
      if (!source) return current;
      const itemChanged = update.title !== undefined || update.description !== undefined || update.unit !== undefined;
      const priceChanged = update.costs && (update.costs.materialCost !== source.materialPerUnit.replace('.', ',') || update.costs.explicitUnitPrice.trim() !== '');
      if (!itemChanged && !priceChanged) return current;
      const next = { ...current };
      delete next[id];
      return next;
    });
    setReviewed(false); setMessage(""); setSaveError("");
  };
  async function loadMore() {
    if (!nextCursor || historyLoading) return;
    const current = epoch.current;
    setHistoryLoading(true); setHistoryError("");
    try {
      const page = await quotesApi.getCalculationHistory(nextCursor);
      if (epoch.current !== current) return;
      setRecords(previous => Array.from(new Map([...previous, ...page.records.map(normalizeTenderExperienceRecord).filter((record): record is TenderExperienceRecord => record !== null)].map(record => [record.id, record])).values()));
      setNextCursor(page.nextCursor);
    } catch { if (epoch.current === current) setHistoryError("Weitere Erfahrungswerte konnten nicht geladen werden."); }
    finally { if (epoch.current === current) setHistoryLoading(false); }
  }
  async function save() {
    if (busy.current || !reviewed || !customer || !projectName.trim() || draft.errors.length || !allowed || !originalsReady) return;
    busy.current = true; setSaving(true); setSaveError("");
    const current = epoch.current;
    try {
      const uploads = [];
      for (const [key, file] of availableOriginals) {
        try { uploads.push(await encodeTenderFile(tenderFiles[key], file)); }
        catch {
          if (epoch.current !== current) return;
          setTenderFiles(files => { const next = { ...files }; delete next[key]; return next; });
          setSaveError(`„${file.fileName}“ konnte nicht unverändert gelesen werden. Bitte wähle die Originaldatei erneut aus.`);
          return;
        }
      }
      if (epoch.current !== current) return;
      const validUntil = new Date(); validUntil.setDate(validUntil.getDate() + 30);
      const positionsById = new Map(positions.map(position => [position.id, position]));
      const quote = await quotesApi.create({
        customerId: customer.id, customerName: customer.displayName || customer.legalName,
        projectName: projectName.trim(), validUntil: validUntil.toISOString().slice(0, 10),
        ...(uploads.length ? { tenderOriginals: uploads } : {}),
        positions: draft.rows.map(row => {
          const purchase = canUseCatalog ? purchaseSources[row.item.ordinal] : undefined;
          const labor = canUseCatalog ? laborSources[row.item.ordinal] : undefined;
          const material = canUseCatalog ? materialSources[row.item.ordinal] : undefined;
          const reference = references[row.item.ordinal];
          const tenderOrigin = positionsById.get(row.item.ordinal)?.tenderOrigin;
          const tenderFile = positionsById.get(row.item.ordinal)?.tenderFile;
          const tenderOriginalKey = tenderFile && quoteTenderFileKey(tenderFile);
          return {
            title: row.item.title, description: row.item.description || row.item.title, quantity: row.result.quantity,
            unit: row.item.unit, unitPrice: row.result.unitPrice, total: row.result.totalPrice, category: "other",
            ...(reference ? { metadata: { calculationReference: reference } } : {}),
            ...(tenderOrigin ? { tenderOrigin } : {}),
            ...(tenderOriginalKey && tenderFiles[tenderOriginalKey] ? { tenderOriginalKey } : {}),
            ...(canUseCatalog && row.calculation ? { calculationBasis: row.calculation.inputs } : {}),
            ...(labor ? { laborExperience: { id: labor.id, fingerprint: labor.fingerprint } } : {}),
            ...(material ? { materialExperience: { id: material.id, fingerprint: material.fingerprint } } : {}),
            ...(purchase ? { purchaseCostSource: {
              lineId: purchase.id, originalSha256: purchase.originalSha256, effectiveUnitNet: purchase.effectiveUnitNet,
            } } : {}),
          };
        }),
      }, { retries: 0 });
      if (epoch.current !== current) return;
      setMessage(`Angebotsentwurf ${quote.number} gespeichert. Nicht freigegeben und nicht versendet.`);
      const nextPositions = [createCalculationAssistantPosition(String(++sequence.current))];
      const nextRecovery: CalculationAssistantRecovery = { ...recoveryValue, positions: nextPositions };
      formDraft.clear(nextRecovery);
      changes.markSaved({ ...nextRecovery, customerId: customer.id, reviewed: false, references: {} });
      setPositions(nextPositions); setReferences({}); setCatalogSources({}); setCatalogError(''); setReviewed(false);
      setPurchaseSources({}); setPurchasePicker(null);
      setLaborSources({}); setMaterialSources({});
      setExperiencePicker(null); setRecentImport(null);
      resetImportPanels();
      setEmailSubject('');
      onCreated?.();
      if (canUseCatalog && quote.id) {
        setSavedQuoteId(quote.id);
        await calculationArchive.archive(quote.id, 'automatic');
      }
    } catch (error) {
      if (epoch.current !== current) return;
      const code = error instanceof ApiError ? (error.details as { error?: string } | null)?.error : undefined;
      if (code === 'quote_purchase_cost_source_changed') {
        setReviewed(false);
        setSaveError('Ein Einkaufsbeleg konnte nicht mehr bestätigt werden. Wähle die belegten Einkaufspreise erneut aus und prüfe die Kalkulation.');
      } else if (code === 'quote_labor_experience_changed') {
        setReviewed(false);
        setSaveError('Der freigegebene Arbeitszeitwert hat sich geändert. Bitte suche den Erfahrungswert erneut oder prüfe die Arbeitszeit manuell.');
      } else if (code === 'quote_material_experience_changed') {
        setReviewed(false);
        setSaveError('Der freigegebene Materialwert hat sich geändert. Bitte suche den Erfahrungswert erneut oder prüfe die Materialkosten manuell.');
      } else if (code === 'quote_calculation_price_changed' || code === 'quote_calculation_invalid') {
        setReviewed(false);
        setSaveError('Die gespeicherten Werte konnten nicht mit der Vorschau abgeglichen werden. Bitte prüfe die Positionen erneut.');
      } else if (code === 'quote_tender_original_invalid' || code === 'quote_tender_original_link_failed' || (error instanceof ApiError && error.statusCode === 413)) {
        setSaveError('Die LV-Originaldateien konnten nicht zugeordnet werden. Der Entwurf wurde nicht gespeichert.');
      } else {
        setSaveError("Speichern nicht bestätigt. Bitte die Angebotsübersicht prüfen, bevor Sie erneut speichern.");
      }
    }
    finally { if (epoch.current === current) { busy.current = false; setSaving(false); } }
  }

  return <Card className="min-w-0">
    <CardHeader className="min-w-0 p-3 sm:p-6 [overflow-wrap:anywhere]">
      <CardTitle>Kalkulationsassistent</CardTitle>
      <CardDescription>Frühere angenommene Angebote vergleichen, Kosten berechnen und einen prüfbaren Entwurf vorbereiten.</CardDescription>
    </CardHeader>
    <CardContent className="dialog-container min-w-0 space-y-5 p-3 sm:p-6 [overflow-wrap:anywhere]">
      <fieldset disabled={saving}><FormDraftNotice draft={formDraft} /></fieldset>
      <div className="rounded-md border bg-muted/20 p-3 text-sm space-y-2">
        <p>{historyLoading ? "Erfahrungswerte werden geladen…" : `${records.length} historische Positionen dieser Firma geladen.`}</p>
        <p className="text-xs text-muted-foreground">Historische Verkaufspreise sind Vergleichswerte, keine Ist-Kosten und keine Marktpreise.</p>
        {nextCursor ? <p className="text-xs text-muted-foreground">Weitere Erfahrungswerte sind noch nicht geladen.</p> : null}
        <details className="text-xs text-muted-foreground">
          <summary className="cursor-pointer font-medium text-foreground">Preisgrundlage und Zwischensicherung</summary>
          <div className="mt-2 space-y-2">
            <p>Nur angenommene Angebote in EUR. Kostenansätze werden hier noch nicht zentral als Lernrezepte gespeichert. Die Vorschläge vergleichen nur die geladenen Positionen dieser Firma, nicht den gesamten Markt.</p>
            <p>Die Zwischensicherung bleibt in diesem Browserprofil oder in dieser Desktop-App. Beim Fortsetzen Kunde neu wählen, LV-Originaldateien bei Bedarf erneut zuordnen und Preisquellen neu bestätigen.</p>
          </div>
        </details>
        {nextCursor ? <Button type="button" variant="outline" size="sm" className="mt-2" disabled={historyLoading} onClick={() => void loadMore()}>Weitere Erfahrungswerte laden</Button> : null}
        {historyError ? <p role="alert" className="mt-2 text-amber-700 dark:text-amber-300">{historyError}</p> : null}
      </div>
      <fieldset disabled={saving || Boolean(formDraft.available)} className="min-w-0 space-y-5">
        <section aria-label="Kunde und Bauvorhaben" className="min-w-0 space-y-3">
          <h4 className="text-base font-semibold leading-snug">1. Kunde und Bauvorhaben</h4>
          <div className="grid min-w-0 grid-cols-[repeat(auto-fit,minmax(min(100%,16rem),1fr))] gap-4">
          <div className="min-w-0 space-y-2"><p className="text-sm font-medium">Kunde</p><BusinessPartnerCustomerSelect key={user?.organizationId} value={customer?.id} disabled={saving} onChange={value => { setCustomer(value); setReviewed(false); }} /></div>
          <label className="min-w-0 space-y-2 text-sm font-medium">Bauvorhaben<Input value={projectName} maxLength={120} onChange={event => { setProjectName(event.target.value); setReviewed(false); }} /></label>
          </div>
          <details className="text-sm">
            <summary className="min-h-9 cursor-pointer py-2 font-medium">Bauvorhaben aus E-Mail übernehmen</summary>
            <div className="flex flex-wrap items-end gap-2">
              <label className="min-w-0 flex-1 basis-52">E-Mail-Betreff<Input maxLength={320} value={emailSubject} onChange={event => setEmailSubject(event.target.value)} placeholder="AW: Bauvorhaben – Kita Sonnengarten" /></label>
              <Button type="button" variant="outline" disabled={!projectNameFromEmailSubject(emailSubject)} onClick={() => {
                setProjectName(projectNameFromEmailSubject(emailSubject)); setReviewed(false); setEmailSubject('');
              }}>Als Bauvorhaben übernehmen</Button>
            </div>
          </details>
        </section>
        <section aria-label="Positionen kalkulieren" className="min-w-0 space-y-4 border-t pt-5">
        <div className="space-y-1"><h4 className="text-base font-semibold leading-snug">2. Positionen kalkulieren</h4><p className="text-sm text-muted-foreground">Kosten erfassen oder einen historischen Verkaufspreis bewusst als Referenz nutzen.</p></div>
        <fieldset data-calculation-focus={firmRatesId} tabIndex={-1} className="min-w-0 scroll-mt-20 rounded-md border bg-muted/10 p-3 focus:ring-2 focus:ring-ring">
          <legend className="px-1 text-sm font-semibold">Firmenwerte</legend>
          <div data-calculation-field-grid className="grid min-w-0 grid-cols-[repeat(auto-fit,minmax(min(100%,16rem),1fr))] items-end gap-3">
            {Object.entries(calculationRateLabels).map(([key, label]) => <label key={key} className="min-w-0 space-y-2 text-sm"><span className="block font-medium">{label}</span><Input inputMode="decimal" maxLength={40} value={rates[key]} placeholder="0" onChange={event => { setRates(current => ({ ...current, [key]: event.target.value })); setReviewed(false); }} /></label>)}
          </div>
        </fieldset>
        <p className="text-xs text-muted-foreground">Firmenwerte für diesen Entwurf. Ein abweichender Lohnkostensatz kann je Position erfasst werden. Gewinnzuschlag wird auf Kosten einschließlich Gemeinkosten und Risiko gerechnet, nicht als Umsatzmarge.</p>
        {canUseCatalog?<section aria-label="Firmenkatalog für die Kalkulation" className="min-w-0 space-y-3 rounded-md border p-3">
          <Button type="button" variant="outline" className="h-auto min-h-11 whitespace-normal" aria-expanded={catalogOpen} aria-controls={catalogId} onClick={()=>setCatalogOpen(value=>!value)}>{catalogOpen?'Firmenkatalog schließen':'Firmenkatalog öffnen'}</Button>
          {catalogOpen?<div id={catalogId} className="min-w-0 space-y-3"><p className="text-sm text-muted-foreground">Ergänzt eine neue Position mit Belegtext und Verkaufspreis aus dem gemeinsamen Firmenkatalog. Interne Selbstkosten werden nicht übernommen. Dieser Angebotsweg unterstützt hier Vorlagen mit 19 % Umsatzsteuer.</p>
            {positions.length>=100?<p role="status" className="text-sm">Maximal 100 Kalkulationspositionen. Vor einer weiteren Übernahme eine Position entfernen.</p>:<CompanyPositionPicker onSelect={template=>{
              if(saving||positions.length>=100)return;
              const id=String(sequence.current+1),next=calculationPositionFromCompanyTemplate(template,id);setReviewed(false);
              if(!next){setCatalogError('Diese Firmenposition passt nicht zum unterstützten Kalkulationsumfang. Einheit, Text, Preis und Steuersatz im Katalog prüfen. Bestehende Eingaben bleiben erhalten.');return;}
              sequence.current++;setPositions(current=>current.length<100?[...current,next]:current);setCatalogSources(current=>({...current,[id]:{code:template.code,version:template.version}}));setCatalogError('');setMessage('');setSaveError('');
            }}/>}
            {positions.length < 100 && serviceRecipes.length > 0 ? (
              <label className="block space-y-1 text-sm">
                <span className="font-medium">Zentrales Leistungsrezept einsetzen</span>
                <select
                  aria-label="Leistungsrezept einsetzen"
                  className="h-10 w-full rounded-md border bg-background px-3 text-sm"
                  value=""
                  onChange={event => {
                    const recipe = serviceRecipes.find(r => r.id === event.target.value);
                    if (!recipe || saving || positions.length >= 100) return;
                    const id = String(sequence.current + 1);
                    const next = calculationPositionFromServiceRecipe(recipe, id);
                    setReviewed(false);
                    if (!next) {
                      setCatalogError('Dieses Leistungsrezept passt nicht zum unterstützten Kalkulationsumfang (19 % USt / gültige Summe).');
                      return;
                    }
                    sequence.current++;
                    setPositions(current => current.length < 100 ? [...current, next] : current);
                    setCatalogSources(current => ({ ...current, [id]: { code: recipe.code, version: recipe.version } }));
                    setCatalogError('');
                    setMessage('');
                    setSaveError('');
                  }}
                >
                  <option value="">Leistungsrezept wählen…</option>
                  {serviceRecipes.map(recipe => (
                    <option key={recipe.id} value={recipe.id}>
                      {recipe.code} · {recipe.name} ({recipe.unitSummary?.totalSellAmount ?? '0.00'} € / {recipe.unit})
                    </option>
                  ))}
                </select>
              </label>
            ) : null}
            {catalogError?<p role="alert" className="text-sm text-destructive">{catalogError}</p>:null}
          </div>:null}
        </section>:null}
        <section aria-label="Kunden-LV übernehmen" className="min-w-0 space-y-3 rounded-md border p-3">
          <Button
            type="button"
            variant="outline"
            className="h-auto min-h-11 whitespace-normal"
            aria-expanded={tenderImportOpen}
            onClick={() => setTenderImportOpen(value => !value)}
          >
            {tenderImportOpen ? 'Kunden-LV schließen' : 'Kunden-LV importieren'}
          </Button>
          {tenderImportOpen ? (
            <CentralTenderImportPanel
              serviceRecipes={serviceRecipes}
              reviewState={tenderReview}
              onImport={importTender}
              localPdf={activeTenderFile.current?.file}
              scanProgress={scanProgress}
              scanError={scanError}
              onScan={pages => void scanTenderPages(pages)}
              onCancelScan={cancelTenderScan}
              remainingSlots={Math.max(0, 100 - positions.length)}
              batchSlots={batchSlots}
              tenderPositionKeys={tenderPositionKeys}
              adoptedTenderKeys={adoptedTenderKeys}
              disabled={saving}
              allocateId={() => String(++sequence.current)}
              onAdoptPosition={position => { appendTenderPositions([position], 'LV'); }}
              onAdoptBatch={selected => appendTenderPositions(selected, 'LV', true)}
            />
          ) : tenderReview && typeof tenderReview === 'object' ? (
            <p className="text-xs text-muted-foreground [overflow-wrap:anywhere]">Geladenes LV · {tenderReview.sourceLabel}</p>
          ) : null}
        </section>
        <section aria-label="Diktat in Kalkulation übernehmen" className="min-w-0 space-y-3 rounded-md border p-3">
          <Button
            type="button"
            variant="outline"
            className="h-auto min-h-11 whitespace-normal"
            aria-expanded={dictationOpen}
            onClick={() => setDictationOpen(value => !value)}
          >
            {dictationOpen ? 'Diktat schließen' : 'Diktat / Textvorschau'}
          </Button>
          {dictationOpen ? (
            <CentralDictationPanel
              wageGroups={wageGroups}
              serviceRecipes={serviceRecipes}
              tenderReview={tenderReview}
              tenderPositionKeys={tenderPositionKeys}
              adoptedTenderKeys={adoptedTenderKeys}
              remainingSlots={Math.max(0, 100 - positions.length)}
              disabled={saving || scanProgress !== null}
              allocateId={() => String(++sequence.current)}
              onAdoptPosition={(nextPosition, projectHint) => {
                if (!appendTenderPositions([nextPosition], 'Diktat')) return;
                if (projectHint && !projectName.trim()) {
                  setProjectName(`Projekt ${projectHint}`.slice(0, 120));
                }
              }}
            />
          ) : null}
        </section>
        {importedPositions.length > 1 && <p role="status" className="rounded-md border p-3 text-sm">{importedPositions.length} LV-Positionen übernommen.</p>}
        {canUseCatalog && user?.organizationId && (tenderExperiencePositions.length > 0 || (importedPositions.length === 1 && importedPosition)) &&
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border p-3 text-sm [overflow-wrap:anywhere]">
            {importedPositions.length === 1 && importedPosition && recentImport && tenderExperiencePositions.length <= 1
              ? <p role="status"><span className="font-medium">Übernommen aus {recentImport.source}</span> · {importedPosition.title}</p>
              : <p>{tenderExperiencePositions.length} {tenderExperiencePositions.length === 1 ? 'LV-Position' : 'LV-Positionen'} für die Kostenprüfung</p>}
            <Button type="button" variant="outline" className="h-auto min-h-9 whitespace-normal" onClick={() => {
              const openRow = draft.rows.find(({ item, recipe }, index) => positions[index].tenderOrigin && !recipe.explicitUnitPrice &&
                (!positions[index].costs.laborHours.trim() || !positions[index].costs.materialCost.trim()))?.item.ordinal;
              const positionId = openRow ?? tenderExperiencePositions[0]?.id ?? importedPosition?.id;
              if (positionId) setExperiencePicker({ positionId, kind: 'labor', importReview: true });
            }}>Erfahrungswerte prüfen</Button>
          </div>}
        {positions.some(position => position.tenderOrigin) && <TenderBatchPriceReview rows={batchPriceRows} loading={historyLoading || scanProgress !== null} partialHistory={nextCursor !== null} onApply={applyBatchPrices} />}
        {positions.length > 1 && <CalculationPositionsOverview positions={positions} rows={draft.rows} onJump={(id, field) => {
          const fieldKey = field === 'firmRates' ? firmRatesId : positionFieldId(id, field);
          const target = document.querySelector<HTMLElement>(`[data-calculation-focus="${fieldKey}"]`);
          target?.focus({ preventScroll: true });
          target?.scrollIntoView?.({ block: field === 'costs' || field === 'firmRates' ? 'start' : 'center' });
        }} />}
        {positions.map((position, index) => {
          const row = draft.rows[index];
          const found = suggestions[index];
          const purchaseSource = purchaseSources[position.id];
          return <section key={position.id} aria-label={`Kalkulationsposition ${index + 1}`} className="min-w-0 rounded-md border p-2 dialog-sm:p-3 space-y-4">
            <div className="flex min-w-0 flex-wrap items-center justify-between gap-3">
              <h5 className="text-base font-semibold">Position {index + 1}</h5>
              <Button type="button" variant="ghost" className="h-auto min-h-11 whitespace-normal" aria-label={`Position ${index + 1} entfernen`} disabled={positions.length === 1} onClick={() => { setPositions(current => current.filter(entry => entry.id !== position.id)); setReferences(current => { const next = { ...current }; delete next[position.id]; return next; });setCatalogSources(current=>{const next={...current};delete next[position.id];return next;}); setPurchaseSources(current => { const next = { ...current }; delete next[position.id]; return next; }); setReviewed(false); }}>Entfernen</Button>
            </div>
            {catalogSources[position.id]?<p className="text-xs text-muted-foreground">Aus Firmenkatalog {catalogSources[position.id].code} · Version {catalogSources[position.id].version} in diesen Entwurf kopiert. Belegtext und Preis vor dem Speichern prüfen.</p>:null}
            <label className="block min-w-0 space-y-2 text-sm"><span className="block font-medium">Überschrift {index + 1}</span><Input data-calculation-focus={positionFieldId(position.id, 'title')} aria-label={`Positionsüberschrift ${index + 1}`} value={position.title} maxLength={200} onChange={event => change(position.id, { title: event.target.value })} /></label>
            <div data-calculation-quantity-grid className="grid min-w-0 grid-cols-[repeat(auto-fit,minmax(min(100%,14rem),1fr))] items-end gap-3">
              <label className="min-w-0 space-y-2 text-sm"><span className="block font-medium">Menge {index + 1}</span><Input data-calculation-focus={positionFieldId(position.id, 'quantity')} inputMode="decimal" maxLength={40} value={position.quantity} onChange={event => change(position.id, { quantity: event.target.value })} /></label>
              <label className="min-w-0 space-y-2 text-sm"><span className="block font-medium">Einheit {index + 1}</span><Input data-calculation-focus={positionFieldId(position.id, 'unit')} value={position.unit} maxLength={20} onChange={event => change(position.id, { unit: event.target.value })} /></label>
              <dl aria-label={`Positionssumme netto ${index + 1}`} className="min-w-0 rounded-md bg-muted/30 p-3 text-sm"><dt className="text-muted-foreground">Position netto</dt><dd className="mt-1 font-semibold tabular-nums">{money(row.result.totalPrice)}</dd></dl>
            </div>
            <label className="block min-w-0 space-y-2 text-sm"><span className="block font-medium">Beschreibung {index + 1}</span><Textarea data-calculation-focus={positionFieldId(position.id, 'description')} aria-label={`Leistungsbeschreibung ${index + 1}`} rows={2} value={position.description} maxLength={4000} onChange={event => change(position.id, { description: event.target.value })} /></label>
            {position.tenderOrigin && <QuoteTenderOriginDetails value={position.tenderOrigin} current={{ ...position, quantity: row.item.quantity }} />}
            <fieldset data-calculation-focus={positionFieldId(position.id, 'costs')} tabIndex={-1} aria-label={`Kosten und Verkaufspreis Position ${index + 1}`} className="min-w-0 scroll-mt-20 rounded-md border p-3 focus:ring-2 focus:ring-ring">
              <legend className="px-1 text-sm font-semibold">Kosten und Verkaufspreis</legend>
              <div data-calculation-field-grid className="grid min-w-0 grid-cols-[repeat(auto-fit,minmax(min(100%,16rem),1fr))] items-end gap-3">
                {(Object.keys(calculationCostLabels) as (keyof typeof calculationCostLabels)[]).map(key => {
                  const label = calculationCostLabels[key];
                  return <label key={key} className="min-w-0 space-y-2 text-sm"><span className="block font-medium">{label.includes('/') ? <>{label.slice(0, label.indexOf('/'))}<wbr />{label.slice(label.indexOf('/'))}</> : label}</span><Input data-calculation-focus={positionFieldId(position.id, key)} aria-label={`${label} · ${index + 1}`} inputMode="decimal" maxLength={40} value={position.costs[key]} placeholder="0" onChange={event => change(position.id, { costs: { ...position.costs, [key]: event.target.value } })} /></label>;
                })}
                <label className="min-w-0 space-y-2 text-sm"><span className="block font-medium">Abweichender Lohnkostensatz €/h</span><Input data-calculation-focus={positionFieldId(position.id, 'laborRate')} aria-label={`Abweichender Lohnkostensatz €/h · ${index+1}`} aria-describedby={`${catalogId}-labor-${position.id}`} inputMode="decimal" maxLength={40} value={position.laborRate??''} placeholder="Firmensatz verwenden" onChange={event=>change(position.id,{laborRate:event.target.value})}/></label>
              </div>
              <p id={`${catalogId}-labor-${position.id}`} className="mt-3 text-xs text-muted-foreground">Abweichender Lohnkostensatz: Leer = gemeinsamen internen Lohnsatz verwenden. Gilt je Arbeitsstunde dieser Position.</p>
              {canUseCatalog && user?.organizationId && <div className="mt-3 flex flex-wrap items-center gap-2">
                <Button type="button" size="sm" variant="outline" aria-label={`Einkaufspreise für Position ${index + 1} suchen`}
                  onClick={() => setPurchasePicker({ positionId: position.id })}>Einkaufspreise suchen</Button>
                <Button type="button" size="sm" variant="outline" aria-label={`Arbeitszeiten für Position ${index + 1} suchen`}
                  onClick={() => setExperiencePicker({ positionId: position.id, kind: 'labor' })}>Arbeitszeiten suchen</Button>
                <Button type="button" size="sm" variant="outline" aria-label={`Materialwerte für Position ${index + 1} suchen`}
                  onClick={() => setExperiencePicker({ positionId: position.id, kind: 'material' })}>Materialwerte suchen</Button>
                {purchaseSource && <Button type="button" size="sm" variant="ghost"
                  onClick={() => setPurchasePicker({ positionId: position.id, initialSource: purchaseSource })}>Einkaufsbeleg ansehen</Button>}
              </div>}
              {canUseCatalog && purchaseSource && <p className="mt-2 text-xs text-muted-foreground">Materialansatz aus {purchaseSource.supplierInvoiceNumber} · {purchaseSource.supplierName} · {referenceDate(purchaseSource.invoiceDate)}</p>}
              {canUseCatalog && materialSources[position.id] && <div className="mt-2 flex flex-wrap items-center gap-x-2">
                <p className="text-xs text-muted-foreground">Materialansatz aus {materialSources[position.id].projectNumber} · {materialSources[position.id].quoteNumber} · Position {materialSources[position.id].position}</p>
                <Button type="button" size="sm" variant="link" className="h-auto min-h-9 whitespace-normal px-0"
                  onClick={() => {
                    setMaterialSources(current => { const next = { ...current }; delete next[position.id]; return next; });
                    setReviewed(false); setSaveError('');
                  }}>Materialquelle entfernen</Button>
              </div>}
              {canUseCatalog && laborSources[position.id] && <div className="mt-2 flex flex-wrap items-center gap-x-2">
                <p className="text-xs text-muted-foreground">
                  Arbeitszeit aus {laborSources[position.id].projectNumber} · {laborSources[position.id].quoteNumber} · Position {laborSources[position.id].position}
                </p>
                <Button type="button" size="sm" variant="link" className="h-auto min-h-9 whitespace-normal px-0"
                  onClick={() => {
                    setLaborSources(current => { const next = { ...current }; delete next[position.id]; return next; });
                    setReviewed(false); setSaveError('');
                  }}>Zeitquelle entfernen</Button>
              </div>}
            </fieldset>
            <p className="text-xs text-muted-foreground">Kosten gelten je Einheit. Einmalige Rüstkosten und Transport als eigene Position erfassen, damit sie nicht mit jeder Einheit vervielfacht werden.</p>
            {row.recipe.explicitUnitPrice > 0 ? <p className="text-xs text-amber-700 dark:text-amber-300">Direkter Verkaufspreis übersteuert die Kostenrechnung. <button type="button" className="underline" onClick={() => change(position.id, { costs: { ...position.costs, explicitUnitPrice: "" } })}>Stattdessen aus Kosten berechnen</button></p> : null}
            {found.length ? <section aria-label={`Preisreferenzen für Position ${index + 1}`} className="rounded-md bg-muted/30 p-0 dialog-sm:p-2 text-xs">
              <h5 className="text-sm font-medium leading-snug">Vergleichsvorschläge ({found.length})</h5>
              <p className="mt-2 text-muted-foreground">Bis zu drei Treffer aus den geladenen Daten. Textähnlichkeit ist keine technische Freigabe; Maße, Oberfläche und Montageumfang immer fachlich prüfen.</p>
              <div className="mt-3 space-y-3">{found.map(suggestion => {
                const original = records.find(record => record.id === suggestion.sourceRecordId);
                const adopted = references[position.id]?.sourceRecordId === suggestion.sourceRecordId;
                return <article key={suggestion.sourceRecordId} aria-label={`Preisvergleich ${suggestion.sourceProjectName ?? "Früheres Angebot"} · Position ${original?.lineItem.ordinal ?? "unbekannt"}`} className="min-w-0 rounded-md border bg-background p-2 dialog-sm:p-3 space-y-3 [overflow-wrap:anywhere]">
                  <div className="grid min-w-0 gap-3 dialog-sm:grid-cols-[minmax(0,1fr)_auto] dialog-sm:items-start">
                    <div className="min-w-0 space-y-1">
                      <p className="font-medium">{suggestion.sourceProjectName ?? "Früheres Angebot"}</p>
                      <p className="text-sm font-semibold">{unitMoney.format(suggestion.suggestedUnitPrice)} je {row.item.unit}</p>
                      <p className="text-muted-foreground">Historischer Verkaufspreis, kein Einkaufspreis.</p>
                      <p className="font-medium">{suggestion.technicalMatch?.kind === "exact" ? "Gleicher Leistungswortlaut" : "Ähnliche Leistung – Umfang prüfen"}</p>
                      {adopted ? <p className="font-medium text-primary">Preisreferenz für diese Position übernommen</p> : null}
                    </div>
                    <Button type="button" size="sm" variant="outline" className="max-w-full whitespace-normal" disabled={adopted} onClick={() => {
                      change(position.id, { costs: { ...position.costs, explicitUnitPrice: String(suggestion.suggestedUnitPrice).replace('.', ',') } });
                      setReferences(current => ({ ...current, [position.id]: createTenderSuggestionAdoption(position.id, suggestion) }));
                    }}>Als Preisreferenz übernehmen</Button>
                  </div>
                  {suggestion.technicalMatch?.reasons.length ? <p className="text-amber-700 dark:text-amber-300">{suggestion.technicalMatch.reasons.join(" ")}</p> : null}
                  {suggestion.sourceQuantity !== row.item.quantity ? <p className="text-amber-700 dark:text-amber-300">{suggestion.sourceQuantity === undefined ? "Referenzmenge unbekannt" : "Abweichende Menge"}: Rüstkosten und Mengenstaffeln prüfen. Keine automatische Mengen- oder Preisumrechnung.</p> : null}
                  {suggestion.freshness !== "current" ? <p className="text-amber-700 dark:text-amber-300">{suggestion.freshness === "unknown" ? "Archivfreigabe belegt keinen aktuellen Preisstand." : suggestion.freshness === "aging" ? "Preisstand älter als 180 Tage." : "Preisstand älter als ein Jahr."} Aktuelle Kosten und Konditionen vor der Übernahme prüfen.</p> : null}
                  {suggestion.comparisonSourceCount >= 3 && suggestion.comparisonMedianUnitPrice !== undefined ? <p className="font-medium">Vergleichsmedian: {money(suggestion.comparisonMedianUnitPrice)} je {row.item.unit}</p> : <p className="text-muted-foreground">Vergleichbare Angebotsquellen: {suggestion.comparisonSourceCount}. Noch kein Vergleichsmedian.</p>}
                  {suggestion.priceAssessment === "outlier" && suggestion.priceDeviationPercent !== undefined ? <p className="font-medium text-amber-700 dark:text-amber-300">Preisausreißer: absolute Abweichung {quantity(suggestion.priceDeviationPercent)} % zum Vergleichsmedian. Nicht ungeprüft übernehmen.</p> : null}
                  {original ? <details data-price-reference-details className="border-t pt-2">
                    <summary className="cursor-pointer font-medium">Originalposition vergleichen</summary>
                    <dl className="mt-3 grid min-w-0 gap-3 dialog-sm:grid-cols-3">
                      <div><dt className="text-muted-foreground">Leistungsvergleich</dt><dd className="mt-1">Textähnlichkeit {suggestion.score}/100 Punkte</dd></div>
                      <div><dt className="text-muted-foreground">{suggestion.origin === "central-quote" ? "Angebot erstellt am" : "Referenzdatum"}</dt><dd className="mt-1">{referenceDate(suggestion.sourceAcceptedAt)}</dd><dd className="mt-1">{suggestion.freshness === "unknown" ? "Originalpreisdatum unbekannt" : `${suggestion.priceAgeDays} Tage alt`}</dd></div>
                      <div><dt className="text-muted-foreground">Referenzmenge</dt><dd className="mt-1">{suggestion.sourceQuantity === undefined ? "Nicht hinterlegt" : `${quantity(suggestion.sourceQuantity)} ${original?.lineItem.unit ?? row.item.unit}`}</dd><dd className="mt-1 text-muted-foreground">Aktuell: {row.item.quantity === null ? "Menge fehlt" : `${quantity(row.item.quantity)} ${row.item.unit}`}</dd></div>
                    </dl>
                    <p className="mt-3 text-muted-foreground">Vergleichbare Angebotsquellen: {suggestion.comparisonSourceCount}. {suggestion.comparisonSourceCount >= 3 ? "Jedes Angebot zählt einmal; kein Marktpreis." : "Ein Vergleichsmedian wird erst ab drei Quellen angezeigt."} Grundlage: gleicher Leistungswortlaut, gleiche Menge und höchstens 180 Tage altes Referenzdatum.</p>
                    <div className="mt-3 grid min-w-0 gap-3 dialog-sm:grid-cols-2">
                      <div className="min-w-0 space-y-1"><p className="text-muted-foreground">Aktuelle Position</p><p className="font-medium">{row.item.title}</p><p className="whitespace-pre-wrap">{row.item.description || "Kein Langtext erfasst."}</p></div>
                      <div className="min-w-0 space-y-1"><p className="text-muted-foreground">Original · Position {original.lineItem.ordinal}</p><p className="font-medium">{original.lineItem.title}</p><p className="whitespace-pre-wrap">{original.lineItem.description || "Kein Langtext hinterlegt."}</p></div>
                    </div>
                    <p className="mt-3 text-muted-foreground">Übernommen wird nur der Verkaufspreis als Referenz. Leistungsbeschreibung, Menge, Einheit und interne Kosten bleiben unverändert.</p>
                  </details> : null}
                </article>;
              })}</div>
            </section> : position.title.trim() ? <p className="text-xs text-muted-foreground">Keine passende frühere Position gefunden. Fehlende Preise werden nicht erfunden.</p> : null}
          </section>;
        })}
        <Button type="button" variant="outline" className="h-auto min-h-11 whitespace-normal" disabled={positions.length >= 100} onClick={() => { setPositions(current => [...current, createCalculationAssistantPosition(String(++sequence.current))]); setReviewed(false); }}>Position hinzufügen</Button>
        </section>
        <section aria-label="Prüfen und speichern" className="min-w-0 space-y-4 border-t pt-5">
        <h4 className="text-base font-semibold leading-snug">3. Prüfen und speichern</h4>
        {canUseCatalog && <CalculationArchiveControls controller={calculationArchive} quoteId={savedQuoteId} settingsOnly />}
        <div className="grid min-w-0 grid-cols-[repeat(auto-fit,minmax(min(100%,14rem),1fr))] gap-3 rounded-md border bg-muted/20 p-3 [&>div]:min-w-0" aria-live="polite">
          <div><p className="text-xs text-muted-foreground">Entwurf netto</p><p className="font-medium">{money(draft.netTotal)}</p></div>
          <div><p className="text-xs text-muted-foreground">Geplante Kosten inkl. GK/Risiko</p><p className="font-medium">{draft.plannedCostTotal === null ? "Kostenbasis unvollständig" : money(draft.plannedCostTotal)}</p></div>
          <div><p className="text-xs text-muted-foreground">Geplantes Ergebnis, kein Ist-Gewinn</p><p className="font-medium">{draft.plannedResult === null ? "Nicht belastbar berechenbar" : money(draft.plannedResult)}</p></div>
        </div>
        {draft.errors.length ? <details className="text-xs text-amber-700 dark:text-amber-300"><summary className="cursor-pointer">{draft.errors.length} {draft.errors.length === 1 ? "Angabe" : "Angaben"} noch ergänzen</summary><ul className="mt-2 space-y-1">{draft.errors.map(error => <li key={error}>{error}</li>)}</ul></details> : null}
        {tenderOriginals.length > 0 && <div className="space-y-2 rounded-md border p-3 text-sm [overflow-wrap:anywhere]">
          <p className="font-medium">LV-Originaldateien</p>
          {availableOriginals.length > 0 && <p>{availableOriginals.length} {availableOriginals.length === 1 ? 'Datei wird' : 'Dateien werden'} mit dem Entwurf gespeichert.</p>}
          {originalsTooLarge && <p role="alert">Die LV-Originaldateien überschreiten zusammen 10 MB. Bitte die betroffenen Positionen auf mehrere Entwürfe verteilen.</p>}
          {missingOriginals.map(([key, file]) => <label key={key} className="block space-y-1">
            <span>Original erneut auswählen · {file.fileName}</span>
            <Input type="file" className="max-w-full" onChange={event => {
              const picked = event.target.files?.[0];
              event.target.value = '';
              if (picked) void reattachTenderFile(file, picked);
            }} />
          </label>)}
          {originalError && missingOriginalKey && <p role="alert">{originalError}</p>}
          {missingOriginalKey && <label className="flex items-start gap-2"><input type="checkbox" className="mt-1 size-4 shrink-0" checked={omitMissingOriginals === missingOriginalKey}
            onChange={event => setOmitMissingOriginals(event.target.checked ? missingOriginalKey : '')} />Ohne die fehlenden Originaldateien speichern</label>}
        </div>}
        <label className="flex items-start gap-2 text-sm"><input type="checkbox" className="mt-1 h-4 w-4 shrink-0" checked={reviewed} onChange={event => setReviewed(event.target.checked)} />Mengen, Leistungsumfang, Preise, Rüstkosten und Transport geprüft. Historische Preise sind keine belegten Ist-Kosten.</label>
        <Button type="button" className="h-auto min-h-11 whitespace-normal" disabled={saving || !reviewed || !customer || !projectName.trim() || draft.errors.length > 0 || !originalsReady} onClick={() => void save()}>{saving ? "Entwurf wird gespeichert…" : "Angebotsentwurf speichern"}</Button>
        </section>
      </fieldset>
      {message ? <p role="status" className="text-sm text-emerald-700">{message}</p> : null}
      {saveError ? <p role="alert" className="text-sm text-destructive">{saveError}</p> : null}
      {canUseCatalog && user?.organizationId && purchasePicker && purchasePosition && <CalculationPurchasePricesDialog
        key={purchasePosition.id} organizationId={user.organizationId} title={purchasePosition.title} unit={purchasePosition.unit}
        materialCost={purchasePosition.costs.materialCost} priceOverride={draft.rows[purchasePositionIndex].recipe.explicitUnitPrice > 0}
        initialSource={purchasePicker.initialSource} onClose={() => setPurchasePicker(null)} onUse={source => {
          change(purchasePosition.id, { costs: { ...purchasePosition.costs, materialCost: source.effectiveUnitNet.replace('.', ',') } });
          setPurchaseSources(current => ({ ...current, [purchasePosition.id]: source }));
          setMaterialSources(current => { const next = { ...current }; delete next[purchasePosition.id]; return next; });
          setPurchasePicker(null);
        }} />}
      {canUseCatalog && user?.organizationId && experiencePicker && experiencePosition && <PositionExperiencePicker
        key={experiencePicker.importReview ? 'import-review' : experiencePosition.id} organizationId={user.organizationId} title={experiencePosition.title}
        description={experiencePosition.description} unit={experiencePosition.unit}
        quantity={draft.rows[experiencePositionIndex].item.quantity}
        currentValue={experiencePicker.kind === 'labor' ? experiencePosition.costs.laborHours : experiencePosition.costs.materialCost}
        hasEvidence={Boolean(experiencePicker.kind === 'labor' ? laborSources[experiencePosition.id] :
          materialSources[experiencePosition.id] || purchaseSources[experiencePosition.id])}
        directPrice={Boolean(draft.rows[experiencePositionIndex].recipe.explicitUnitPrice)}
        onKindChange={experiencePicker.importReview ? kind => setExperiencePicker({ ...experiencePicker, kind }) : undefined}
        sequence={experiencePicker.importReview && experiencePosition.tenderOrigin ? {
          positions: tenderExperiencePositions, currentId: experiencePosition.id,
          onChange: positionId => setExperiencePicker({ ...experiencePicker, positionId }),
        } : undefined}
        onClose={() => setExperiencePicker(null)}
        {...(experiencePicker.kind === 'labor' ? { kind: 'labor' as const, onUse: (source: LaborExperienceReference) => {
          change(experiencePosition.id, { costs: { ...experiencePosition.costs, laborHours: source.hoursPerUnit.replace('.', ',') } });
          setLaborSources(current => ({ ...current, [experiencePosition.id]: source }));
          if (!experiencePicker.importReview) setExperiencePicker(null);
        } } : { kind: 'material' as const, onUse: (source: MaterialExperienceReference) => {
          change(experiencePosition.id, { costs: { ...experiencePosition.costs, materialCost: source.materialPerUnit.replace('.', ',') } });
          setMaterialSources(current => ({ ...current, [experiencePosition.id]: source }));
          setPurchaseSources(current => { const next = { ...current }; delete next[experiencePosition.id]; return next; });
          if (!experiencePicker.importReview) setExperiencePicker(null);
        } })} />}
    </CardContent>
  </Card>;
}

import { REVERSE_CHARGE_INVOICE_NOTE } from '../../../backend/common/src/invoiceTaxNotice';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { MultiWindowDialog, DialogDescription } from '../ui/dialog';
import { DialogFrame } from '../ui/dialog-frame';
import { Button } from '../ui/button';
import PdfLetterheadToggle from '@/components/settings/PdfLetterheadToggle';
import { Input } from '../ui/input';
import { Label } from '../ui/label';
import { Textarea } from '../ui/textarea';
import { Card, CardContent, CardHeader, CardTitle } from '../ui/card';
import { Badge } from '../ui/badge';
import { Separator } from '../ui/separator';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '../ui/tabs';
import {
  Plus,
  Trash2,
  Download,
  Calculator,
  Eye,
  Send,
  Loader2
} from 'lucide-react';
import invoiceGenerationService, {
  InvoiceData,
  InvoicePosition,
  InvoiceIssuerConfigurationError
} from '../../services/invoiceGenerationService';
import DocumentTemplateOverrideEditor from '@/components/settings/DocumentTemplateOverrideEditor';
import { useToast } from '../../hooks/use-toast';
import {
  createProjectInvoice,
  downloadInvoicePdf,
  findInvoiceCreationAttempt,
  getInvoiceIssuerProfile,
  InvoiceRecord,
  InvoiceIssuerProfile,
  InvoiceIssuerSnapshot,
  InvoiceLineItemRequest,
  InvoiceTaxTreatment
} from '@/services/api/invoiceWorkflowApi';
import { getEnvVar } from '@/utils/env';
import { CompanyPositionPicker } from '@/components/position-catalog/CompanyPositionPicker';
import { useAuth } from '@/contexts/AuthContext';
import { DialogAccountProvider } from '@/contexts/DialogAccountContext';
import { DialogCancelButton } from '@/components/ui/dialog-safety';
import { FormDraftNotice } from '@/components/ui/form-draft-notice';
import { useFormChanges } from '@/hooks/useFormChanges';
import { useScopedFormDraft } from '@/hooks/useScopedFormDraft';
import { dialogDraftKey } from '@/domain/dialogDraftFields';
import { parseDocumentTemplate } from '@/domain/documentTemplates';
import { ApiError } from '@/services/apiClient';
import { invoiceCreationTotals, legacyInvoiceCreationTotals, calculateInvoiceV1, INVOICE_CALCULATION_POLICY } from '@/domain/invoiceCreationTotals';

const USE_API = (getEnvVar('VITE_USE_API', 'false')) === 'true';
const DEFAULT_SECTION_TITLE = 'Leistungen';
const money = (value: number) => Number.isFinite(value) ? new Intl.NumberFormat('de-DE', { style: 'currency', currency: 'EUR' }).format(value) : 'Eingaben prüfen';
const statusLabel: Record<InvoiceRecord['status'], string> = { draft: 'Entwurf', released: 'Freigegeben', sent: 'Versendet', paid: 'Bezahlt', overdue: 'Überfällig', cancelled: 'Storniert' };
const validDate = (value: string) => /^\d{4}-\d{2}-\d{2}$/.test(value) && Number.isFinite(Date.parse(value)) && new Date(`${value}T00:00:00Z`).toISOString().slice(0, 10) === value;
const validPosition = (position: Partial<InvoicePosition>) => typeof position.description === 'string' && Boolean(position.description.trim()) && position.description.length <= 500
  && typeof position.unit === 'string' && Boolean(position.unit.trim()) && position.unit.length <= 30
  && Number.isFinite(position.quantity) && position.quantity! > 0 && position.quantity! <= 1_000_000_000
  && Number.isFinite(position.unitPrice) && position.unitPrice! >= 0 && position.unitPrice! <= 1_000_000_000_000
  && Number.isFinite(position.taxRate) && position.taxRate! >= 0 && position.taxRate! <= 100;

const storedAttemptKey = (key: string | null) => {
  try {
    const value = key ? sessionStorage.getItem(key) : null;
    return value && value !== 'unconfirmed' && /^[A-Za-z0-9][A-Za-z0-9._:-]{7,127}$/.test(value) ? value : null;
  } catch { return null; }
};
const object = (value: unknown): Record<string, unknown> | null => value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : null;
const boundedText = (value: unknown, max: number) => typeof value === 'string' && value.trim().length > 0 && value.length <= max;
function recoveredInvoice(value: InvoiceRecord, projectId: string, customerId: string) {
  if (!value || !boundedText(value.id, 200) || !boundedText(value.number, 100) || value.projectId !== projectId || value.customerId !== customerId
    || !['draft', 'sent', 'paid', 'overdue', 'cancelled'].includes(value.status) || value.currency !== 'EUR' || !['standard', 'reverse_charge_13b'].includes(value.taxTreatment)
    || ![value.subtotalAmount, value.taxAmount, value.totalAmount].every(amount => typeof amount === 'number' && Number.isFinite(amount) && amount >= 0)
    || ![value.issueDate, value.dueDate].every(date => typeof date === 'string' && /^(\d{4}-\d{2}-\d{2})(T\d{2}:\d{2}:\d{2}(\.\d{3})?Z)?$/.test(date) && validDate(date.slice(0, 10)) && Number.isFinite(Date.parse(date)))
    || value.dueDate.slice(0, 10) < value.issueDate.slice(0, 10) || !Array.isArray(value.lineItems) || !value.lineItems.length || value.lineItems.length > 500
    || value.lineItems.some(line => !line || !boundedText(line.id, 200) || !validPosition(line)) || new Set(value.lineItems.map(line => line.id)).size !== value.lineItems.length
    || value.documentTemplate != null && !parseDocumentTemplate(value.documentTemplate)
    || [value.taxNote, value.taxEvidence].some(text => text != null && (typeof text !== 'string' || text.length > 500))) return null;
  const customer = object(value.customerSnapshot), address = object(customer?.address);
  if (value.calculationPolicy != null) {
    const calculation = calculateInvoiceV1(value.lineItems);
    if (value.calculationPolicy !== INVOICE_CALCULATION_POLICY || !calculation
      || Number(calculation.subtotalAmount) !== value.subtotalAmount || Number(calculation.taxAmount) !== value.taxAmount || Number(calculation.totalAmount) !== value.totalAmount
      || value.lineItems.some((line, index) => line.netAmount !== Number(calculation.lines[index].netAmount))
      || !Array.isArray(value.taxBreakdown) || value.taxBreakdown.length !== calculation.taxBreakdown.length
      || value.taxBreakdown.some((group, index) => !group || ['rate', 'taxableAmount', 'taxAmount'].some(key => group[key as keyof typeof group] !== calculation.taxBreakdown[index][key as keyof typeof group]))) return null;
  }
  if (!customer || !boundedText(customer.name, 500) || !address) return null;
  const parts = ['street', 'additionalLine', 'postalCode', 'city', 'countryCode', 'legacyAddress'] as const;
  if (parts.some(part => address[part] != null && (typeof address[part] !== 'string' || String(address[part]).length > 2000))) return null;
  const addressText = boundedText(address.legacyAddress, 2000) ? String(address.legacyAddress) : boundedText(address.street, 500) && boundedText(address.postalCode, 30) && boundedText(address.city, 200)
    ? [address.street, address.additionalLine, `${address.postalCode} ${address.city}`, address.countryCode].filter(Boolean).join('\n') : '';
  if (!addressText) return null;
  return { customerName: String(customer.name), customerAddress: addressText, customerEmail: typeof customer.email === 'string' && customer.email.length <= 320 ? customer.email : undefined };
}

const applyIssuerProfile = (issuer: InvoiceIssuerProfile | InvoiceIssuerSnapshot) => {
  invoiceGenerationService.updateCompanyInfo({
    name: ('legalName' in issuer ? issuer.legalName?.trim() : '') || issuer.name.trim(),
    address: issuer.street?.trim() || '',
    postalCode: issuer.postalCode?.trim() || '',
    city: issuer.city?.trim() || '',
    country: issuer.countryCode?.trim() || 'DE',
    taxNumber: issuer.taxNumber?.trim() || undefined,
    vatNumber: issuer.vatId?.trim() || undefined,
    iban: issuer.iban?.trim() || undefined,
    bic: issuer.bic?.trim() || undefined,
    email: issuer.email?.trim() || '',
    phone: issuer.phone?.trim() || '',
    website: issuer.website?.trim() || undefined,
  });
};

const generateSectionId = (): string => {
  if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) {
    return `section-${crypto.randomUUID()}`;
  }
  return `section-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
};

const generatePositionId = (): string => {
  if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) {
    return `invoice-pos-${crypto.randomUUID()}`;
  }
  return `invoice-pos-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
};

const normalizeInvoicePositions = (source?: InvoicePosition[]): InvoicePosition[] => {
  if (!source || source.length === 0) {
    return [];
  }

  const sectionMap = new Map<string, string>();

  return source.map((item, index) => {
    const titleCandidate = item.sectionTitle?.trim() || item.category?.trim() || DEFAULT_SECTION_TITLE;
    const sectionTitle = titleCandidate || DEFAULT_SECTION_TITLE;

    let sectionId = item.sectionId?.trim();
    if (sectionId) {
      if (!sectionMap.has(sectionTitle)) {
        sectionMap.set(sectionTitle, sectionId);
      }
    } else if (sectionMap.has(sectionTitle)) {
      sectionId = sectionMap.get(sectionTitle);
    } else {
      sectionId = generateSectionId();
      sectionMap.set(sectionTitle, sectionId);
    }

    const quantity = Number(item.quantity ?? 0);
    const unitPrice = Number(item.unitPrice ?? 0);
    const total = Number.isFinite(item.total)
      ? Number(item.total)
      : Math.round(quantity * unitPrice * 100) / 100;
    const taxRate = Number.isFinite(Number(item.taxRate)) ? Number(item.taxRate) : 0;

    const positionId = item.id?.toString().trim() || generatePositionId();

    return {
      ...item,
      id: positionId,
      quantity,
      unitPrice,
      total,
      taxRate,
      sectionId,
      sectionTitle,
      sortOrder: typeof item.sortOrder === 'number' ? item.sortOrder : index
    };
  });
};

interface SectionGroup {
  sectionId: string;
  title: string;
  items: InvoicePosition[];
}

interface InvoiceGenerationDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  projectData?: {
    id: string;
    name: string;
    customer: string;
    customerId: string;
    customerEmail?: string;
    customerAddress?: string;
  };
  quoteData?: {
    id: string;
    positions: InvoicePosition[];
    customer: string;
    customerId: string;
    amount: number;
  };
}
export function InvoiceGenerationDialog(props: InvoiceGenerationDialogProps) {
  const { user } = useAuth();
  if (!props.open) return null;
  if (USE_API && !['ADMIN', 'MANAGER'].includes(user?.role || '')) return <MultiWindowDialog open modal onOpenChange={props.onOpenChange}><DialogFrame modal title="Rechnung erstellen" showMinimizeToggle={false}><p role="alert">Nur Administration und Geschäftsführung dürfen zentrale Rechnungen erstellen.</p></DialogFrame></MultiWindowDialog>;
  const scope = `${props.projectData?.id || 'no-project'}:${props.quoteData?.id || 'no-quote'}`;
  return <DialogAccountProvider key={`${user?.organizationId}:${user?.id}:${scope}`} organizationId={user?.organizationId} userId={user?.id}><InvoiceGenerationEditor {...props} scope={scope} organizationId={user?.organizationId} userId={user?.id} /></DialogAccountProvider>;
}

function InvoiceGenerationEditor(props: InvoiceGenerationDialogProps & { scope: string; organizationId?: string; userId?: string }) {
  const { open, onOpenChange } = props;
  // A refreshed parent object is not permission to replace an open form.
  const { projectData, quoteData } = useRef(props).current;
  const { toast } = useToast();
  const invoiceService = invoiceGenerationService;
  const hasCentralCustomer = Boolean((projectData || quoteData)?.customerId);

  const [pdfOrientation, setPdfOrientation] = useState<'portrait' | 'landscape'>('portrait');
  const [paper, setPaper] = useState<'digital' | 'letterhead'>('digital');
  const [activeTab, setActiveTab] = useState('details');
  const [isGenerating, setIsGenerating] = useState(false);
  const [isSending, setIsSending] = useState(false);
  const [pdfBlob, setPdfBlob] = useState<Blob | null>(null);
  const [persistedInvoice, setPersistedInvoice] = useState<InvoiceRecord | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [taxTreatment, setTaxTreatment] = useState<InvoiceTaxTreatment>('standard');
  const [taxNote, setTaxNote] = useState('');
  const [taxEvidence, setTaxEvidence] = useState('');
  const [reverseChargeConfirmed, setReverseChargeConfirmed] = useState(false);
  const [reviewed, setReviewed] = useState(false);
  const [generationError, setGenerationError] = useState('');
  const busy = useRef(false), alive = useRef(true);
  const attemptKey = dialogDraftKey(props.organizationId, props.userId, `invoice-create-attempt:${props.scope}`);
  const [uncertain, setUncertain] = useState(() => { try { return USE_API && Boolean(attemptKey && sessionStorage.getItem(attemptKey)); } catch { return USE_API; } });
  const [lookupKey, setLookupKey] = useState(() => storedAttemptKey(attemptKey));
  useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);
  useEffect(() => () => { if (previewUrl) URL.revokeObjectURL(previewUrl); }, [previewUrl]);

  const [invoiceData, setInvoiceData] = useState<Partial<InvoiceData>>(() => {
    let initial: Partial<InvoiceData> = { number: USE_API ? '' : invoiceService.generateInvoiceNumber(), date: new Date().toISOString().slice(0, 10), dueDate: new Date(Date.now() + 30 * 86400000).toISOString().slice(0, 10), positions: [], paymentTerms: 'Zahlbar innerhalb von 30 Tagen ohne Abzug.', notes: '', status: 'draft' };
    if (quoteData) initial = { ...initial, ...invoiceService.createInvoiceFromQuote(quoteData) };
    else if (projectData) initial = { ...initial, customerId: projectData.customerId, customerName: projectData.customer, customerEmail: projectData.customerEmail || '', customerAddress: projectData.customerAddress || '', projectId: projectData.id, projectName: projectData.name };
    if (USE_API) initial.number = '';
    initial.positions = normalizeInvoicePositions(initial.positions); return initial;
  });

  const [newPosition, setNewPosition] = useState<Partial<InvoicePosition>>({
    description: '',
    quantity: 1,
    unit: 'Stk.',
    unitPrice: 0,
    taxRate: 19,
    sectionTitle: DEFAULT_SECTION_TITLE
  });

  useEffect(() => {
    if (pdfBlob) {
      setActiveTab('preview');
    }
  }, [pdfBlob]);

  const positions = useMemo<InvoicePosition[]>(() => invoiceData.positions ?? [], [invoiceData.positions]);
  const recovery = { schemaVersion: 1, date: invoiceData.date || '', dueDate: invoiceData.dueDate || '', number: USE_API ? '' : invoiceData.number || '',
    customerName: hasCentralCustomer ? '' : invoiceData.customerName || '', customerAddress: hasCentralCustomer ? '' : invoiceData.customerAddress || '', customerEmail: hasCentralCustomer ? '' : invoiceData.customerEmail || '',
    positions, newPosition, documentTemplate: invoiceData.documentTemplate, paymentTerms: invoiceData.paymentTerms || '', notes: invoiceData.notes || '', taxTreatment, taxNote, taxEvidence, reverseChargeConfirmed, pdfOrientation, paper };
  const serialized = JSON.stringify(recovery);
  const changes = useFormChanges(recovery);
  const draft = useScopedFormDraft(`invoice-create:${props.scope}`, !persistedInvoice, recovery, value => {
    if (busy.current || !value || typeof value !== 'object') return false;
    const saved = value as typeof recovery;
    const validRowShape = (row: Partial<InvoicePosition>) => row && typeof row.description === 'string' && row.description.length <= 4000 && typeof row.unit === 'string' && row.unit.length <= 30 && typeof row.sectionTitle === 'string' && row.sectionTitle.length <= 150
      && [row.quantity, row.unitPrice, row.taxRate].every(number => typeof number === 'number' && Number.isFinite(number)) && (row.category === undefined || typeof row.category === 'string' && row.category.length <= 150);
    if (saved.schemaVersion !== 1 || !['standard', 'reverse_charge_13b'].includes(saved.taxTreatment) || typeof saved.reverseChargeConfirmed !== 'boolean' || !['portrait', 'landscape'].includes(saved.pdfOrientation) || !['digital', 'letterhead'].includes(saved.paper)
      || Object.entries({ date: 10, dueDate: 10, number: 100, customerName: 500, customerAddress: 2000, customerEmail: 320, paymentTerms: 2000, notes: 4000, taxNote: 500, taxEvidence: 500 }).some(([key, max]) => typeof saved[key as keyof typeof saved] !== 'string' || String(saved[key as keyof typeof saved]).length > max)
      || !Array.isArray(saved.positions) || saved.positions.length > 500 || saved.positions.some(row => !validRowShape(row) || typeof row.id !== 'string' || !row.id || row.id.length > 200 || typeof row.sectionId !== 'string' || !row.sectionId || row.sectionId.length > 200)
      || new Set(saved.positions.map(row => row.id)).size !== saved.positions.length || !validRowShape(saved.newPosition)
      || saved.documentTemplate !== undefined && !parseDocumentTemplate(saved.documentTemplate)) return false;
    const editable = (row: Partial<InvoicePosition>): Partial<InvoicePosition> => ({ description: row.description, quantity: row.quantity, unit: row.unit, unitPrice: row.unitPrice, taxRate: row.taxRate, sectionTitle: row.sectionTitle, ...(row.category ? { category: row.category } : {}) });
    setInvoiceData(current => ({ ...current, date: saved.date, dueDate: saved.dueDate, ...(!USE_API ? { number: saved.number } : {}),
      ...(!hasCentralCustomer ? { customerName: saved.customerName, customerAddress: saved.customerAddress, customerEmail: saved.customerEmail } : {}),
      positions: saved.positions.map((row, index) => ({ ...editable(row), id: row.id, sectionId: row.sectionId, sortOrder: index, total: Math.round(row.quantity * row.unitPrice * 100) / 100 } as InvoicePosition)),
      documentTemplate: saved.documentTemplate, paymentTerms: saved.paymentTerms, notes: saved.notes }));
    setNewPosition(editable(saved.newPosition)); setTaxTreatment(saved.taxTreatment); setTaxNote(saved.taxNote); setTaxEvidence(saved.taxEvidence); setReverseChargeConfirmed(saved.reverseChargeConfirmed); setPdfOrientation(saved.pdfOrientation); setPaper(saved.paper); return true;
  });
  useEffect(() => { setReviewed(false); if (!persistedInvoice) { setPdfBlob(null); setPreviewUrl(null); } }, [serialized, persistedInvoice]);

  const sections = useMemo<SectionGroup[]>(() => {
    if (!positions.length) {
      return [];
    }

    const sorted = [...positions].sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0));
    const map = new Map<string, SectionGroup>();

    sorted.forEach(position => {
      const sectionId = position.sectionId || `section-${position.id}`;
      const title = position.sectionTitle?.trim() || DEFAULT_SECTION_TITLE;

      if (!map.has(sectionId)) {
        map.set(sectionId, {
          sectionId,
          title,
          items: []
        });
      }
      const entry = map.get(sectionId)!;
      if (title && title !== entry.title) {
        entry.title = title;
      }
      entry.items.push(position);
    });

    return Array.from(map.values());
  }, [positions]);

  const updatePositions = (updater: (current: InvoicePosition[]) => InvoicePosition[]) => {
    if (busy.current || persistedInvoice || uncertain) return;
    setInvoiceData(prev => {
      const current = prev.positions ? [...prev.positions] : [];
      const next = normalizeInvoicePositions(updater(current));
      return {
        ...prev,
        positions: next.map((item, index) => ({
          ...item,
          sortOrder: index
        }))
      };
    });
  };

  const handleAddPosition = () => {
    if (busy.current || persistedInvoice || uncertain || positions.length >= 500 || !validPosition(newPosition)) return;
    const description = newPosition.description?.trim();
    const quantity = Number(newPosition.quantity ?? 0);
    const unitPrice = Number(newPosition.unitPrice ?? 0);
    const taxRate = taxTreatment === 'reverse_charge_13b' ? 0 : Number(newPosition.taxRate ?? 0);
    const sectionTitle = (newPosition.sectionTitle ?? '').trim() || DEFAULT_SECTION_TITLE;

    if (!description || quantity <= 0 || unitPrice < 0) {
      toast({
        title: 'Unvollstaendige Position',
        description: 'Bitte fuellen Sie Beschreibung, Menge und Preis aus.',
        variant: 'destructive'
      });
      return;
    }

    const matchingSection = sections.find(section => section.title.toLowerCase() === sectionTitle.toLowerCase());
    const sectionId = matchingSection?.sectionId ?? generateSectionId();

    const position: InvoicePosition = {
      id: generatePositionId(),
      description,
      quantity,
      unit: newPosition.unit || 'Stk.',
      unitPrice,
      total: Math.round(quantity * unitPrice * 100) / 100,
      taxRate,
      category: newPosition.category,
      sectionId,
      sectionTitle,
      sortOrder: positions.length
    };

    updatePositions(current => [...current, position]);

    setNewPosition(prev => ({
      ...prev,
      description: '',
      quantity: 1,
      unit: prev.unit || 'Stk.',
      unitPrice: 0,
      taxRate,
      sectionTitle
    }));
  };

  const handleRemovePosition = (positionId: string) => {
    updatePositions(current => current.filter(position => position.id !== positionId));
  };

  const handleRemoveSection = (sectionId: string) => {
    updatePositions(current => current.filter(position => position.sectionId !== sectionId));
  };

  const handleSectionTitleChange = (sectionId: string, title: string) => {
    const normalizedTitle = title.trim() || DEFAULT_SECTION_TITLE;
    updatePositions(current =>
      current.map(position =>
        position.sectionId === sectionId
          ? { ...position, sectionTitle: normalizedTitle }
          : position
      )
    );
  };

  const handleTaxTreatmentChange = (value: InvoiceTaxTreatment) => {
    if (busy.current || persistedInvoice || uncertain) return;
    setTaxTreatment(value);
    setPersistedInvoice(null);
    setPdfBlob(null);
    if (value === 'reverse_charge_13b') {
      setTaxNote(REVERSE_CHARGE_INVOICE_NOTE);
      setNewPosition(prev => ({ ...prev, taxRate: 0 }));
      updatePositions(current => current.map(position => ({ ...position, taxRate: 0 })));
    } else {
      setTaxNote('');
      setTaxEvidence('');
      setReverseChargeConfirmed(false);
      setNewPosition(prev => ({ ...prev, taxRate: 19 }));
    }
  };

  const buildLineItemsForApi = (): InvoiceLineItemRequest[] => {
    if (!positions.length) {
      return [];
    }

    const sectionOrderMap = new Map<string, number>();
    sections.forEach((section, index) => {
      sectionOrderMap.set(section.sectionId, index);
    });

    return positions.map(position => {
      const payload: InvoiceLineItemRequest = {
        description: position.description,
        quantity: position.quantity,
        unit: position.unit,
        unitPrice: position.unitPrice,
        taxRate: taxTreatment === 'reverse_charge_13b' ? 0 : position.taxRate,
        sectionId: position.sectionId,
        sectionTitle: position.sectionTitle,
        sortOrder: position.sortOrder
      };

      const metadata: Record<string, unknown> = {};

      if (position.sectionId || position.sectionTitle) {
        metadata.section = {
          id: position.sectionId,
          title: position.sectionTitle,
          sortOrder: sectionOrderMap.get(position.sectionId ?? '') ?? position.sortOrder
        };
      }

      if (position.category) {
        metadata.category = position.category;
      }

      if (Object.keys(metadata).length > 0) {
        payload.metadata = metadata;
      }

      return payload;
    });
  };

  const calculateTotals = () => {
    if (USE_API) return (persistedInvoice && !persistedInvoice.calculationPolicy ? legacyInvoiceCreationTotals(positions) : invoiceCreationTotals(positions)) ?? { subtotal: NaN, taxAmount: NaN, total: NaN, taxBreakdown: [] };
    if (!positions.length) {
      return { subtotal: 0, taxAmount: 0, total: 0, taxBreakdown: [] };
    }
    return invoiceService.calculateInvoiceTotals(positions);
  };

  const handleFindSavedInvoice = async () => {
    if (busy.current || !uncertain || !lookupKey || !attemptKey || !invoiceData.projectId || !invoiceData.customerId) return;
    busy.current = true; setIsGenerating(true); setGenerationError('');
    try {
      const found = await findInvoiceCreationAttempt(lookupKey, invoiceData.projectId, invoiceData.customerId);
      if (!alive.current) return;
      const customer = recoveredInvoice(found, invoiceData.projectId, invoiceData.customerId);
      if (!customer || sessionStorage.getItem(attemptKey) !== lookupKey) throw new Error('invoice_recovery_response_invalid');
      setInvoiceData(current => ({ ...current, ...customer, id: found.id, number: found.number, date: found.issueDate.slice(0, 10), dueDate: found.dueDate.slice(0, 10), status: found.status,
        documentTemplate: found.documentTemplate ?? undefined, paymentTerms: '', notes: '',
        positions: found.lineItems.map((line, index) => ({ id: line.id, description: line.description, quantity: line.quantity, unit: line.unit, unitPrice: line.unitPrice, taxRate: line.taxRate,
          total: found.calculationPolicy ? line.netAmount! : legacyInvoiceCreationTotals([line])!.subtotal, sectionId: 'saved-invoice', sectionTitle: 'Gespeicherte Leistungen', sortOrder: index })) }));
      setNewPosition({ description: '', quantity: 1, unit: 'Stk.', unitPrice: 0, taxRate: 19, sectionTitle: DEFAULT_SECTION_TITLE });
      setTaxTreatment(found.taxTreatment); setTaxNote(found.taxNote || ''); setTaxEvidence(found.taxEvidence || ''); setReverseChargeConfirmed(false); setReviewed(false);
      setPdfBlob(null); setPreviewUrl(null); setPersistedInvoice(found); setUncertain(false); setLookupKey(null); setActiveTab('preview');
      changes.markSaved(); draft.clear();
      try { sessionStorage.removeItem(attemptKey); } catch { /* Reopening may reconcile again, never create blindly. */ }
    } catch (error) {
      if (!alive.current) return;
      setGenerationError(error instanceof ApiError && error.statusCode === 404
        ? 'Noch kein gespeicherter Beleg gefunden. Der ursprüngliche Speichervorgang kann noch laufen. Bitte erneut suchen oder die Rechnungsübersicht prüfen. Eine neue Anlage bleibt gesperrt.'
        : 'Der gespeicherte Beleg konnte nicht sicher zugeordnet werden. Verbindung und Berechtigung prüfen oder die Rechnungsübersicht öffnen. Es wird keine neue Rechnung angelegt.');
    } finally { busy.current = false; if (alive.current) setIsGenerating(false); }
  };

  const handleGeneratePDF = async () => {
    if (busy.current || uncertain || !persistedInvoice && (!inputValid || !reviewed)) return;
    if (persistedInvoice?.status === 'cancelled') return;
    if (!persistedInvoice && !positions.length) {
      toast({
        title: 'Keine Positionen',
        description: 'Bitte fuegen Sie mindestens eine Position hinzu.',
        variant: 'destructive'
      });
      return;
    }
    if (!persistedInvoice && taxTreatment === 'reverse_charge_13b' && (!reverseChargeConfirmed || taxEvidence.trim().length < 3)) {
      toast({
        title: '§ 13b noch nicht geprüft',
        description: 'Bitte Prüfung bestätigen und den Nachweis bzw. Prüfvermerk eintragen.',
        variant: 'destructive'
      });
      return;
    }
    if (!persistedInvoice && taxTreatment === 'standard' && positions.some(position => position.taxRate === 0) && taxNote.trim().length < 3) {
      toast({
        title: 'Steuerhinweis erforderlich',
        description: 'Für 0 % ohne § 13b muss der Grund der Steuerbefreiung angegeben werden.',
        variant: 'destructive'
      });
      return;
    }

    busy.current = true; setIsGenerating(true); setGenerationError('');
    try {
      if (USE_API && !persistedInvoice) {
        const issuer = await getInvoiceIssuerProfile();
        if (!alive.current) return;
        applyIssuerProfile(issuer);
      }

      // Validate the issuer before creating a central invoice record. This
      // prevents an unusable server draft when the legally required company
      // details are still missing on this installation.
      if (!USE_API || !persistedInvoice) invoiceService.assertCompanyInfoComplete();

      let latestRecord = persistedInvoice;

      if (
        USE_API &&
        invoiceData.projectId &&
        invoiceData.customerId &&
        invoiceData.date &&
        invoiceData.dueDate &&
        positions.length > 0 &&
        !persistedInvoice
      ) {
        if (!attemptKey) throw new Error('invoice_attempt_storage_unavailable');
        // Persist the server's deduplication key before the POST. A lost reply
        // retains this exact attempt instead of authorizing a fresh creation.
        let idempotencyKey: string;
        try { idempotencyKey = crypto.randomUUID(); sessionStorage.setItem(attemptKey, idempotencyKey); setLookupKey(idempotencyKey); }
        catch { setGenerationError('Die Sitzungssicherung ist nicht verfügbar. Fenster offen lassen und den Sitzungsspeicher prüfen. Es wurde keine Rechnung angelegt.'); return; }
        try {
          const created = await createProjectInvoice(invoiceData.projectId, {
            idempotencyKey,
            customerId: invoiceData.customerId,
            documentTemplate: invoiceData.documentTemplate,
            issueDate: invoiceData.date,
            dueDate: invoiceData.dueDate,
            currency: 'EUR',
            lineItems: buildLineItemsForApi(),
            taxTreatment,
            taxNote: taxNote.trim() || undefined,
            taxEvidence: taxTreatment === 'reverse_charge_13b' ? taxEvidence.trim() : undefined,
            reverseChargeConfirmation: taxTreatment === 'reverse_charge_13b'
              ? 'CONFIRM_REVERSE_CHARGE_13B'
              : undefined
          });
          if (!alive.current) return;
          if (!created || typeof created.id !== 'string' || !created.id || typeof created.number !== 'string' || !created.number.trim() || created.projectId !== invoiceData.projectId || created.customerId !== invoiceData.customerId || created.status !== 'draft' || created.currency !== 'EUR' || created.taxTreatment !== taxTreatment
            || ![created.subtotalAmount, created.taxAmount, created.totalAmount].every(value => typeof value === 'number' && Number.isFinite(value) && value >= 0)) throw new Error('invoice_ack_invalid');
          latestRecord = created;
          if (created.calculationPolicy != null && !recoveredInvoice(created, invoiceData.projectId, invoiceData.customerId)) throw new Error('invoice_ack_calculation_invalid');
          if (created.issuerSnapshot) applyIssuerProfile(created.issuerSnapshot);
          setPersistedInvoice(created);
          changes.markSaved(); draft.clear();
          try { sessionStorage.removeItem(attemptKey); } catch { /* a conservative lock is safer than another POST */ }
          setInvoiceData(prev => ({
            ...prev,
            id: created.id,
            number: created.number,
            status: created.status as InvoiceData['status'],
            positions: created.calculationPolicy ? created.lineItems.map((line, index) => ({
              id: line.id, description: line.description, quantity: line.quantity, unit: line.unit, unitPrice: line.unitPrice, taxRate: line.taxRate,
              total: line.netAmount!, sectionId: 'saved-invoice', sectionTitle: 'Gespeicherte Leistungen', sortOrder: index,
            })) : prev.positions,
          }));
        } catch (error) {
          if (!alive.current) return;
          const rejected = error instanceof ApiError && error.statusCode >= 400 && error.statusCode < 500 && error.statusCode !== 408 && !error.message.includes('invoice_creation_idempotency_conflict');
          if (rejected) { try { sessionStorage.removeItem(attemptKey); } catch { /* retained conservative marker */ } }
          else setUncertain(true);
          setGenerationError(rejected ? 'Der Server hat die Entwurfsanlage abgelehnt. Eingaben, Projektbezug und Berechtigung prüfen. Projekte mit Kunden-Auftragsbestätigung dort zur Rechnung weiterführen.' : 'Die Anlage konnte nicht bestätigt werden. Möglicherweise wurde bereits ein Entwurf gespeichert. Mit „Gespeicherten Beleg suchen“ nur den Serverstand prüfen oder die Rechnungsübersicht öffnen; keine erneute Anlage aus diesem Fenster.');
          toast({
            title: 'Rechnung konnte nicht gespeichert werden',
            description: error instanceof Error && error.message.includes('use_customer_order_confirmation_billing')
              ? 'Für dieses Projekt bitte unter Rechnungen die verknüpfte Kunden-Auftragsbestätigung zur Rechnung weiterführen.'
              : 'Der Server hat die Speicherung nicht bestätigt. Es wurde kein freigegebenes Rechnungs-PDF erzeugt.',
            variant: 'destructive'
          });
          return;
        }
      } else if (USE_API && !invoiceData.projectId) {
        toast({
          title: 'Projekt erforderlich',
          description: 'Bitte verknuepfen Sie die Rechnung mit einem Projekt, um sie im Backend zu speichern.',
          variant: 'destructive'
        });
        return;
      }

      const totals = calculateTotals();
      const effectiveStatus = (latestRecord?.status as InvoiceData['status']) ?? (invoiceData.status as InvoiceData['status']);
      const effectiveNumber = latestRecord?.number ?? invoiceData.number!;
      const effectiveId = latestRecord?.id ?? invoiceData.id ?? Date.now().toString();

      const completeInvoiceData: InvoiceData = {
        id: effectiveId,
        number: effectiveNumber,
        date: invoiceData.date!,
        dueDate: invoiceData.dueDate!,
        customerId: invoiceData.customerId!,
        customerName: invoiceData.customerName!,
        customerAddress: invoiceData.customerAddress!,
        customerEmail: invoiceData.customerEmail,
        projectId: invoiceData.projectId,
        projectName: invoiceData.projectName,
        positions,
        subtotal: totals.subtotal,
        taxAmount: totals.taxAmount,
        total: totals.total,
        taxTreatment,
        taxNote: taxNote.trim() || undefined,
        paymentTerms: invoiceData.paymentTerms!,
        notes: invoiceData.notes,
        documentTemplate: latestRecord?.documentTemplate ?? invoiceData.documentTemplate,
        status: effectiveStatus,
        createdBy: 'current-user',
        createdAt: new Date().toISOString()
      };

      const blob = USE_API && latestRecord ? await downloadInvoicePdf(latestRecord.id, pdfOrientation, paper) : await invoiceService.generateInvoicePDF(completeInvoiceData, { orientation: pdfOrientation, paper });
      if (!alive.current) return;
      if (!(blob instanceof Blob) || !blob.size) throw new Error('invoice_pdf_invalid');
      setPdfBlob(blob);

      const url = URL.createObjectURL(blob);
      setPreviewUrl(url);

      setActiveTab('preview');

      toast({
        title: 'PDF erstellt',
        description: 'Die Rechnung wurde erfolgreich als PDF generiert.'
      });
    } catch (error) {
      if (!alive.current) return;
      setGenerationError(error instanceof InvoiceIssuerConfigurationError ? `Bitte zuerst die Firmendaten vervollständigen: ${error.missingFields.join(', ')}.` : 'PDF nicht verfügbar. Ein bereits bestätigter Rechnungsentwurf bleibt gespeichert; PDF erneut laden, keine zweite Rechnung anlegen. Verbindung und Firmendaten prüfen.');
      toast({
        title: 'Fehler beim Erstellen',
        description: error instanceof InvoiceIssuerConfigurationError
          ? `Bitte zuerst die Firmendaten vervollstaendigen: ${error.missingFields.join(', ')}.`
          : 'Das PDF konnte nicht erstellt werden.',
        variant: 'destructive'
      });
    } finally {
      busy.current = false;
      if (alive.current) setIsGenerating(false);
    }
  };

  const handleDownloadPDF = () => {
    if (!pdfBlob) {
      return;
    }

    const url = URL.createObjectURL(pdfBlob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = `Rechnung_${invoiceData.number}.pdf`;
    document.body.appendChild(anchor);
    anchor.click();
    document.body.removeChild(anchor);
    URL.revokeObjectURL(url);
  };

  const handleSendEmail = async () => {
    if (USE_API || busy.current) return;
    if (!pdfBlob || !invoiceData.customerEmail) {
      toast({
        title: 'E-Mail kann nicht gesendet werden',
        description: 'PDF oder E-Mail-Adresse fehlt.',
        variant: 'destructive'
      });
      return;
    }

    busy.current = true; setIsSending(true);
    try {
      const totals = calculateTotals();
      const completeInvoiceData: InvoiceData = {
        ...invoiceData,
        id: invoiceData.id || Date.now().toString(),
        number: invoiceData.number!,
        customerId: invoiceData.customerId!,
        customerName: invoiceData.customerName!,
        customerAddress: invoiceData.customerAddress!,
        positions,
        subtotal: totals.subtotal,
        taxAmount: totals.taxAmount,
        total: totals.total,
        taxTreatment,
        taxNote: taxNote.trim() || undefined,
        paymentTerms: invoiceData.paymentTerms!,
        status: 'sent',
        createdBy: 'current-user',
        createdAt: new Date().toISOString(),
        sentAt: new Date().toISOString(),
        date: invoiceData.date!,
        dueDate: invoiceData.dueDate!
      } as InvoiceData;

      const success = await invoiceService.sendInvoiceEmail(completeInvoiceData, pdfBlob);
      if (!alive.current) return;

      if (success) {
        toast({
          title: 'E-Mail gesendet',
          description: `Die Rechnung wurde an ${invoiceData.customerEmail} gesendet.`
        });
        setInvoiceData(prev => ({ ...prev, status: 'sent' }));
      } else {
        throw new Error('Email sending failed');
      }
    } catch (error) {
      if (!alive.current) return;
      toast({
        title: 'E-Mail-Versand nicht eingerichtet',
        description: 'Die Rechnung wurde nicht als versendet markiert. Bitte PDF herunterladen oder den zentralen Mailversand einrichten.',
        variant: 'destructive'
      });
    } finally {
      busy.current = false; if (alive.current) setIsSending(false);
    }
  };

  const totals = calculateTotals();
  const templateValid = !invoiceData.documentTemplate || Boolean(parseDocumentTemplate(invoiceData.documentTemplate));
  const pendingPosition = Boolean(newPosition.description?.trim());
  const inputValid = positions.length > 0 && positions.length <= 500 && positions.every(validPosition) && validDate(invoiceData.date || '') && validDate(invoiceData.dueDate || '') && invoiceData.dueDate! >= invoiceData.date!
    && templateValid && !pendingPosition && Number.isFinite(totals.total) && (!USE_API || Boolean(invoiceData.projectId && invoiceData.customerId))
    && (taxTreatment === 'reverse_charge_13b' ? reverseChargeConfirmed && taxEvidence.trim().length >= 3 && taxEvidence.length <= 500 && positions.every(position => position.taxRate === 0) : !positions.some(position => position.taxRate === 0) || taxNote.trim().length >= 3 && taxNote.length <= 500);
  const locked = isGenerating || isSending || Boolean(persistedInvoice) || uncertain;
  return (
    <MultiWindowDialog open={open} onOpenChange={onOpenChange} modal busy={isGenerating || isSending} dirty={uncertain || !persistedInvoice && (changes.dirty || draft.dirty)}>
      <Tabs value={activeTab} onValueChange={setActiveTab} className="flex-1 overflow-hidden">
        <DialogFrame
          title="Rechnung erstellen"
          description={<DialogDescription>Projekt und Kunde prüfen, Leistungen erfassen und den Entwurf bewusst speichern. Kein automatischer Versand.</DialogDescription>}
          width="max-w-5xl"
          minWidth={420}
          preventOutsideClose={true}
          resizable={true}
          modal
          busy={isGenerating || isSending}
          autosave={false}
          showMinimizeToggle={false}
          showFullscreenToggle
          headerActions={
            <TabsList aria-label="Schritte der Rechnungsanlage" className="grid h-auto w-full grid-cols-1 gap-1 dialog-sm:grid-cols-3 [&>button]:min-h-11 [&>button]:whitespace-normal">
              <TabsTrigger disabled={isGenerating || isSending} value="details">1. Beleg und Kunde</TabsTrigger>
              <TabsTrigger disabled={isGenerating || isSending} value="positions">2. Positionen</TabsTrigger>
              <TabsTrigger disabled={isGenerating || isSending} value="preview">3. Prüfen und PDF</TabsTrigger>
            </TabsList>
          }
          footer={
            <>
              <DialogCancelButton variant="outline" className="min-h-11 whitespace-normal" disabled={isGenerating || isSending}>{persistedInvoice ? 'Zur Rechnungsübersicht' : 'Abbrechen'}</DialogCancelButton>
              <div className="min-w-0 flex-1 text-sm [overflow-wrap:anywhere]"><p className="text-xs text-muted-foreground">{uncertain ? 'Unbestätigte Vorschau' : persistedInvoice ? 'Gespeicherter Rechnungsbetrag' : `Vorschau · ${taxTreatment === 'reverse_charge_13b' ? '§ 13b netto' : 'brutto'}`} · {positions.length} Positionen</p><output aria-label="Rechnungsbetrag Vorschau" className="mt-1 block font-semibold tabular-nums">{uncertain && !positions.length ? 'Serverstand ungeklärt' : Number.isFinite(totals.total) ? money(persistedInvoice?.totalAmount ?? totals.total) : 'Eingaben prüfen'}</output></div>
              {uncertain && lookupKey ? <Button type="button" className="min-h-11 whitespace-normal" disabled={isGenerating || isSending} onClick={() => void handleFindSavedInvoice()}>{isGenerating ? <Loader2 aria-hidden="true" className="animate-spin" /> : <Eye aria-hidden="true" />}{isGenerating ? 'Beleg wird gesucht…' : 'Gespeicherten Beleg suchen'}</Button> : activeTab === 'preview' && pdfBlob ? <Button type="button" className="min-h-11 whitespace-normal" disabled={isGenerating || isSending} onClick={handleDownloadPDF}><Download aria-hidden="true" />PDF herunterladen</Button> : (
                <Button type="button" className="min-h-11 whitespace-normal" onClick={() => void handleGeneratePDF()} disabled={isGenerating || isSending || uncertain || persistedInvoice?.status === 'cancelled' || !persistedInvoice && (!inputValid || !reviewed)}>
                  {isGenerating ? (
                    <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                  ) : (
                    <Eye className="h-4 w-4 mr-2" />
                  )}
                  {isGenerating ? 'Wird vorbereitet…' : persistedInvoice?.status === 'cancelled' ? 'Beleg storniert' : persistedInvoice ? 'Gespeichertes PDF öffnen' : USE_API ? 'Entwurf speichern & PDF öffnen' : 'Lokale PDF-Vorschau erstellen'}
                </Button>
              )}
            </>
          }
        >
          <div className="min-w-0 space-y-5 [overflow-wrap:anywhere] [&_h3]:text-base [&_button]:h-auto [&_button]:min-h-11 [&_button]:whitespace-normal [&_input]:min-w-0 [&_textarea]:min-w-0">
            {!persistedInvoice && !uncertain ? <FormDraftNotice draft={draft} /> : null}
            {uncertain && draft.available ? <div className="space-y-2 rounded-lg border p-4 text-sm"><p>Gesicherte Eingaben lassen sich zum Abgleich lesen. Das bestätigt keine zentrale Anlage und entsperrt keine erneute Speicherung.</p><Button type="button" variant="outline" disabled={isGenerating || isSending} onClick={draft.restore}>Eingaben zum Abgleich wiederherstellen</Button></div> : null}
            {generationError || uncertain ? <p role="alert" className="rounded-lg border border-destructive/40 p-4 text-sm">{generationError || (lookupKey ? 'Eine frühere Rechnungsanlage ist ungeklärt. Mit „Gespeicherten Beleg suchen“ wird nur gelesen, keine zweite Rechnung angelegt. Auch bei „nicht gefunden“ bleibt die Neuanlage gesperrt.' : 'Eine frühere Rechnungsanlage ist ungeklärt; eine sichere Vorgangskennung fehlt. Bitte in der Rechnungsübersicht prüfen. Die erneute Anlage bleibt gesperrt.')}</p> : null}
            {persistedInvoice ? <p role="status" className="rounded-lg border bg-muted/20 p-4 text-sm">{persistedInvoice.status === 'draft' ? 'Entwurf' : 'Rechnung'} {persistedInvoice.number} ist zentral gespeichert. Status: {statusLabel[persistedInvoice.status]}. {persistedInvoice.status === 'cancelled' ? 'Der Beleg ist storniert; keine erneute Anlage oder PDF-Ausgabe aus diesem Fenster.' : 'Belegdaten sind hier gesperrt.'} Durch diese Aktion wird keine E-Mail versendet.</p> : null}
            <TabsContent value="details" className="space-y-6 mt-4">
              <fieldset disabled={locked} className="min-w-0 space-y-5">
              <div className="grid grid-cols-1 gap-6 dialog-lg:grid-cols-2">
                <Card>
                  <CardHeader>
                    <CardTitle>Rechnungsdetails</CardTitle>
                  </CardHeader>
                  <CardContent className="space-y-4">
                    <div className="space-y-2">
                      <Label htmlFor="number">Rechnungsnummer</Label>
                      <Input
                        id="number"
                        readOnly={USE_API}
                        value={USE_API ? persistedInvoice?.number || 'Wird beim zentralen Speichern vergeben' : invoiceData.number || ''}
                        onChange={event =>
                          setInvoiceData(prev => ({ ...prev, number: event.target.value }))
                        }
                      />
                    </div>
                    <div className="grid min-w-0 grid-cols-1 gap-4 dialog-sm:grid-cols-2">
                      <div className="space-y-2">
                        <Label htmlFor="date">Rechnungsdatum</Label>
                        <Input
                          id="date"
                          type="date"
                          value={invoiceData.date || ''}
                          onChange={event =>
                            setInvoiceData(prev => ({ ...prev, date: event.target.value }))
                          }
                        />
                      </div>
                      <div className="space-y-2">
                        <Label htmlFor="dueDate">Faelligkeitsdatum</Label>
                        <Input
                          id="dueDate"
                          type="date"
                          value={invoiceData.dueDate || ''}
                          onChange={event =>
                            setInvoiceData(prev => ({ ...prev, dueDate: event.target.value }))
                          }
                        />
                      </div>
                    </div>
                    {projectData && (
                      <div className="space-y-2">
                        <Label>Projekt</Label>
                        <div className="p-2 bg-muted rounded-md">
                          <Badge variant="secondary" className="max-w-full whitespace-normal">{projectData.name}</Badge>
                        </div>
                      </div>
                    )}
                  </CardContent>
                </Card>

                <Card>
                  <CardHeader>
                    <CardTitle>Kundendetails</CardTitle>
                    {hasCentralCustomer && <p className="text-sm text-muted-foreground">Aus den zentralen Firmendaten übernommen. Änderungen erfolgen dort, nicht in der Rechnung.</p>}
                  </CardHeader>
                  <CardContent className="space-y-4">
                    <div className="space-y-2">
                      <Label htmlFor="customerName">Kundenname</Label>
                      <Input
                        id="customerName"
                        value={invoiceData.customerName || ''}
                        disabled={hasCentralCustomer}
                        onChange={event =>
                          setInvoiceData(prev => ({ ...prev, customerName: event.target.value }))
                        }
                      />
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="customerAddress">Adresse</Label>
                      <Textarea
                        id="customerAddress"
                        rows={3}
                        value={invoiceData.customerAddress || ''}
                        disabled={hasCentralCustomer}
                        onChange={event =>
                          setInvoiceData(prev => ({ ...prev, customerAddress: event.target.value }))
                        }
                      />
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="customerEmail">E-Mail</Label>
                      <Input
                        id="customerEmail"
                        type="email"
                        value={invoiceData.customerEmail || ''}
                        disabled={hasCentralCustomer}
                        onChange={event =>
                          setInvoiceData(prev => ({ ...prev, customerEmail: event.target.value }))
                        }
                      />
                    </div>
                  </CardContent>
                </Card>
              </div>

              <Card>
                <CardHeader>
                  <CardTitle>Umsatzsteuer-Behandlung</CardTitle>
                </CardHeader>
                <CardContent className="space-y-4">
                  <div className="grid min-w-0 gap-3 dialog-sm:grid-cols-2">
                    <Button
                      type="button"
                      variant={taxTreatment === 'standard' ? 'default' : 'outline'}
                      onClick={() => handleTaxTreatmentChange('standard')}
                    >
                      Reguläre Umsatzsteuer
                    </Button>
                    <Button
                      type="button"
                      variant={taxTreatment === 'reverse_charge_13b' ? 'default' : 'outline'}
                      onClick={() => handleTaxTreatmentChange('reverse_charge_13b')}
                    >
                      Bauleistung nach § 13b UStG
                    </Button>
                  </div>
                  {taxTreatment === 'reverse_charge_13b' ? (
                    <div className="space-y-4 rounded-lg border border-amber-300 bg-amber-50 p-4 text-amber-950">
                      <p className="text-sm">
                        Die Rechnung wird netto ohne ausgewiesene Umsatzsteuer erstellt. Der Pflichttext
                        „{REVERSE_CHARGE_INVOICE_NOTE}“ steht unter den Summen.
                      </p>
                      <div className="space-y-2">
                        <Label htmlFor="taxEvidence">Nachweis / Prüfvermerk</Label>
                        <Input
                          id="taxEvidence"
                          maxLength={500}
                          value={taxEvidence}
                          onChange={event => setTaxEvidence(event.target.value)}
                          placeholder="z. B. gültige USt 1 TG geprüft am 10.09.2026"
                        />
                      </div>
                      <label className="flex items-start gap-3 text-sm">
                        <input
                          className="mt-1 h-4 w-4"
                          type="checkbox"
                          checked={reverseChargeConfirmed}
                          onChange={event => setReverseChargeConfirmed(event.target.checked)}
                        />
                        <span>Ich bestätige, dass die Voraussetzungen für § 13b UStG geprüft wurden.</span>
                      </label>
                    </div>
                  ) : (
                    <div className="space-y-2">
                      <Label htmlFor="taxNote">Steuerhinweis bei Positionen mit 0 %</Label>
                      <Input
                        id="taxNote"
                        maxLength={500}
                        value={taxNote}
                        onChange={event => setTaxNote(event.target.value)}
                        placeholder="Nur erforderlich, wenn regulär 0 % verwendet wird"
                      />
                    </div>
                  )}
                </CardContent>
              </Card>

              <Card>
                <CardHeader>
                  <CardTitle>{USE_API ? 'Belegtexte und Briefpapier' : 'Zahlungsbedingungen und Anmerkungen'}</CardTitle>
                </CardHeader>
                <CardContent className="space-y-4">
                  {!USE_API ? <div className="space-y-2">
                    <Label htmlFor="paymentTerms">Zahlungsbedingungen</Label>
                    <Textarea
                      id="paymentTerms"
                      rows={2}
                      value={invoiceData.paymentTerms || ''}
                      onChange={event =>
                        setInvoiceData(prev => ({ ...prev, paymentTerms: event.target.value }))
                      }
                    />
                  </div> : <p className="text-sm text-muted-foreground">Texte vor und nach den Positionen sowie Abstände über die Belegvorlage anpassen. Es werden keine ungespeicherten Zusatzfelder vorgetäuscht.</p>}
                  <div className="space-y-2">
                    <DocumentTemplateOverrideEditor kind="invoice" scopeKey={props.scope} customerId={invoiceData.customerId} value={persistedInvoice?.documentTemplate ?? invoiceData.documentTemplate} disabled={locked} onChange={documentTemplate => { if (!locked) setInvoiceData(prev => ({ ...prev, documentTemplate })); }} />
                    {!USE_API ? <><Label htmlFor="notes">Anmerkungen (optional)</Label>
                    <Textarea
                      id="notes"
                      rows={3}
                      placeholder="Zusaetzliche Informationen..."
                      value={invoiceData.notes || ''}
                      onChange={event =>
                        setInvoiceData(prev => ({ ...prev, notes: event.target.value }))
                      }
                    /></> : null}
                  </div>
                </CardContent>
              </Card>
              </fieldset>
            </TabsContent>

            <TabsContent value="positions" className="space-y-6 mt-4">
              <fieldset disabled={locked} className="min-w-0 space-y-5">
              <Card>
                <CardHeader>
                  <CardTitle className="flex items-center gap-2">
                    <Plus className="h-4 w-4" />
                    Position erfassen
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <p role="status" className="mb-4 text-sm text-muted-foreground">{positions.length} von maximal 500 Positionen. Erst „Position übernehmen“ fügt die Eingabe zum Beleg hinzu.</p>
                  {USE_API ? <p className="mb-4 text-xs text-muted-foreground">Abschnitte gliedern diesen Eingabeentwurf. Zentrale PDF-Positionen und Belegtexte kommen aus dem gespeicherten Beleg und der Belegvorlage.</p> : null}
                  <div aria-label="Neue Rechnungsposition" className="grid min-w-0 grid-cols-1 gap-4 dialog-sm:grid-cols-2 dialog-lg:grid-cols-6">
                    {open && USE_API ? <div className="dialog-sm:col-span-2 dialog-lg:col-span-6"><CompanyPositionPicker onSelect={template => { if (!locked) setNewPosition(prev => ({
                      ...prev, description: template.description, unit: template.unit, unitPrice: template.unitPrice,
                      taxRate: taxTreatment === 'reverse_charge_13b' ? 0 : template.taxRate,
                      category: template.category || undefined, sectionTitle: template.category || prev.sectionTitle || DEFAULT_SECTION_TITLE,
                    })); }} /></div> : null}
                    <div className="dialog-lg:col-span-3 space-y-2">
                      <Label htmlFor="newSectionTitle">Abschnittstitel</Label>
                      <Input
                        id="newSectionTitle"
                        maxLength={150}
                        value={newPosition.sectionTitle ?? ''}
                        onChange={event =>
                          setNewPosition(prev => ({ ...prev, sectionTitle: event.target.value }))
                        }
                        placeholder="z.B. Rohbau, Innenausbau"
                      />
                    </div>
                    <div className="dialog-lg:col-span-3 space-y-2">
                      <Label htmlFor="newDescription">Beschreibung</Label>
                      <Textarea
                        id="newDescription"
                        maxLength={500}
                        rows={2}
                        value={newPosition.description || ''}
                        onChange={event =>
                          setNewPosition(prev => ({ ...prev, description: event.target.value }))
                        }
                        placeholder="Beschreibung der Position"
                      />
                      <p className="text-xs text-muted-foreground">Bis zu 500 Zeichen im zentralen Rechnungsablauf. Keine automatische Textkürzung.</p>
                    </div>
                    <div className="dialog-lg:col-span-2 space-y-2">
                      <Label htmlFor="newQuantity">Menge</Label>
                      <Input
                        id="newQuantity"
                        type="number"
                        min="0"
                        step="0.00000001"
                        value={newPosition.quantity ?? 0}
                        onChange={event =>
                          setNewPosition(prev => ({
                            ...prev,
                            quantity: Number(event.target.value) || 0
                          }))
                        }
                      />
                    </div>
                    <div className="dialog-lg:col-span-2 space-y-2">
                      <Label htmlFor="newUnit">Einheit</Label>
                      <Input
                        id="newUnit"
                        maxLength={30}
                        value={newPosition.unit || 'Stk.'}
                        onChange={event =>
                          setNewPosition(prev => ({ ...prev, unit: event.target.value }))
                        }
                      />
                    </div>
                    <div className="dialog-lg:col-span-2 space-y-2">
                      <Label htmlFor="newUnitPrice">Einzelpreis (EUR)</Label>
                      <Input
                        id="newUnitPrice"
                        type="number"
                        min="0"
                        step="0.0001"
                        value={newPosition.unitPrice ?? 0}
                        onChange={event =>
                          setNewPosition(prev => ({
                            ...prev,
                            unitPrice: Number(event.target.value) || 0
                          }))
                        }
                      />
                    </div>
                    <div className="dialog-lg:col-span-2 space-y-2">
                      <Label htmlFor="newTaxRate">MwSt. %</Label>
                      <Input
                        id="newTaxRate"
                        type="number"
                        min="0"
                        step="0.1"
                        disabled={taxTreatment === 'reverse_charge_13b'}
                        value={newPosition.taxRate ?? 0}
                        onChange={event =>
                          setNewPosition(prev => ({
                            ...prev,
                            taxRate: Number(event.target.value) || 0
                          }))
                        }
                      />
                    </div>
                  </div>
                  <div className="mt-4 flex justify-end">
                    <Button type="button" onClick={handleAddPosition} disabled={positions.length >= 500 || !validPosition(newPosition)}>
                      <Plus className="h-4 w-4 mr-2" />
                      Position übernehmen
                    </Button>
                  </div>
                </CardContent>
              </Card>

              <Card>
                <CardHeader>
                  <CardTitle>Erfasste Positionen</CardTitle>
                </CardHeader>
                <CardContent>
                  {sections.length > 0 ? (
                    <div className="space-y-6">
                      {sections.map(section => (
                        <div
                          key={section.sectionId}
                          className="space-y-4 rounded-lg border border-border/60 p-4"
                        >
                          <div className="flex flex-col gap-3 dialog-md:flex-row dialog-md:items-center dialog-md:justify-between">
                            <div className="flex-1 space-y-2">
                              <Label htmlFor={`invoice-section-${section.sectionId}`}>
                                Abschnittstitel
                              </Label>
                              <Input
                                id={`invoice-section-${section.sectionId}`}
                                value={section.title}
                                onChange={event =>
                                  handleSectionTitleChange(section.sectionId, event.target.value)
                                }
                              />
                            </div>
                            <div className="flex gap-2">
                              <Button
                                type="button"
                                variant="ghost"
                                size="sm"
                                onClick={() => handleRemoveSection(section.sectionId)}
                                disabled={sections.length === 1}
                              >
                                <Trash2 className="h-4 w-4 mr-2" />
                                Abschnitt entfernen
                              </Button>
                            </div>
                          </div>

                          <div className="space-y-3">
                            {section.items.map(position => (
                              <div
                                key={position.id}
                                className="flex flex-col gap-3 rounded-lg border border-dashed border-border/60 bg-card/60 p-4 dialog-md:flex-row dialog-md:items-center dialog-md:justify-between"
                              >
                                <div className="flex-1">
                                  <div className="font-medium">{position.description}</div>
                                  <div className="text-sm text-muted-foreground">
                                    {position.quantity.toLocaleString('de-DE', { maximumFractionDigits: 8 })} {position.unit} × {position.unitPrice.toLocaleString('de-DE', { minimumFractionDigits: 2, maximumFractionDigits: 4 })} € = {money(USE_API && !persistedInvoice ? invoiceCreationTotals([position])?.subtotal ?? NaN : position.total)}
                                  </div>
                                  {position.category ? (
                                    <div className="mt-1 text-xs uppercase text-muted-foreground">
                                      Kategorie: {position.category}
                                    </div>
                                  ) : null}
                                </div>
                                <div className="flex items-center gap-2">
                                  <Badge variant="outline">
                                    {taxTreatment === 'reverse_charge_13b' ? '§ 13b' : `${position.taxRate}% MwSt`}
                                  </Badge>
                                  <Button
                                    type="button"
                                    variant="ghost"
                                    size="sm"
                                    onClick={() => handleRemovePosition(position.id)}
                                    aria-label="Position entfernen"
                                  >
                                    <Trash2 className="h-4 w-4" />
                                  </Button>
                                </div>
                              </div>
                            ))}
                          </div>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <div className="text-center py-8 text-muted-foreground">
                      Noch keine Positionen hinzugefuegt
                    </div>
                  )}
                </CardContent>
              </Card>

              {positions.length > 0 && (
                <Card>
                  <CardHeader>
                    <CardTitle className="flex items-center gap-2">
                      <Calculator className="h-4 w-4" />
                      Rechnungssumme
                    </CardTitle>
                  </CardHeader>
                  <CardContent>
                    <div className="space-y-2">
                      <div className="flex justify-between">
                        <span>Zwischensumme:</span>
                        <span>{money(persistedInvoice?.subtotalAmount ?? totals.subtotal)}</span>
                      </div>
                      {persistedInvoice ? <div className="flex flex-wrap justify-between gap-2"><span>Umsatzsteuer gesamt:</span><span>{money(persistedInvoice.taxAmount)}</span></div> : taxTreatment !== 'reverse_charge_13b' && totals.taxBreakdown.map((tax, index) => (
                        <div key={index} className="flex justify-between">
                          <span>MwSt. {tax.rate}%:</span>
                          <span>{money(tax.amount)}</span>
                        </div>
                      ))}
                      <Separator />
                      <div className="flex justify-between font-bold text-lg">
                        <span>Gesamtbetrag:</span>
                        <span>{money(persistedInvoice?.totalAmount ?? totals.total)}</span>
                      </div>
                      {taxTreatment === 'reverse_charge_13b' && (
                        <p className="pt-2 text-sm font-medium">
                          {persistedInvoice?.taxNote || REVERSE_CHARGE_INVOICE_NOTE}
                        </p>
                      )}
                    </div>
                  </CardContent>
                </Card>
              )}
              </fieldset>
            </TabsContent>

            <TabsContent value="preview" className="min-w-0 space-y-5 mt-4">
              <section aria-label="Rechnung prüfen und PDF öffnen" className="min-w-0 space-y-4">
                <h3 className="text-base font-semibold">Prüfen und PDF öffnen</h3>
                {USE_API && !persistedInvoice && <p className="text-sm text-muted-foreground">Positionsnetto wird auf Cent gerundet, die Steuer je Steuersatz berechnet. Mengen: höchstens 8 Nachkommastellen; Einzelpreise: 4; Steuersätze: 2. Gesamtbetrag: höchstens 1 Billion EUR.</p>}
                {USE_API && !persistedInvoice && positions.length > 0 && !Number.isFinite(totals.total) && <p role="alert" className="text-sm text-destructive">Nachkommastellen und Betragsgrenzen der Positionen prüfen. Eingaben werden nicht stillschweigend gerundet.</p>}
                <p className="text-sm text-muted-foreground">{persistedInvoice ? 'Hier wird der gespeicherte Beleg angezeigt. Das PDF wird für genau diese Rechnung geladen; es entsteht kein neuer Beleg und es wird nichts versendet.' : USE_API ? '„Entwurf speichern & PDF öffnen“ legt einen zentralen Rechnungsentwurf mit eigener Nummer an. Es ist keine unverbindliche PDF-Probe und kein Versand.' : 'Die lokale PDF-Vorschau legt keine zentrale Rechnung an und versendet keine E-Mail.'}</p>
                <dl className="min-w-0 space-y-3 rounded-lg border p-4 text-sm"><div className="flex flex-wrap justify-between gap-2"><dt>Summe netto</dt><dd className="tabular-nums">{money(persistedInvoice?.subtotalAmount ?? totals.subtotal)}</dd></div><div className="flex flex-wrap justify-between gap-2"><dt>Umsatzsteuer{taxTreatment === 'reverse_charge_13b' ? ' · § 13b' : ''}</dt><dd className="tabular-nums">{money(persistedInvoice?.taxAmount ?? totals.taxAmount)}</dd></div><div className="flex flex-wrap justify-between gap-2 border-t pt-3 font-semibold"><dt>Gesamtbetrag</dt><dd className="tabular-nums">{money(persistedInvoice?.totalAmount ?? totals.total)}</dd></div></dl>
                <div className="grid min-w-0 gap-4 dialog-sm:grid-cols-2"><label className="min-w-0 space-y-2 text-sm">PDF-Format<select aria-label="Rechnungsformat" className="mt-1 min-h-11 w-full min-w-0 rounded-md border bg-background px-3" disabled={isGenerating || isSending} value={pdfOrientation} onChange={event => { setPdfOrientation(event.target.value as typeof pdfOrientation); setPdfBlob(null); setPreviewUrl(null); }}><option value="portrait">A4 Hochformat</option><option value="landscape">A4 Querformat</option></select></label><PdfLetterheadToggle paper={paper} disabled={isGenerating || isSending} label="Mit Briefpapier für Rechnung" onChange={next => { setPaper(next); setPdfBlob(null); setPreviewUrl(null); }} /></div>
                {!persistedInvoice ? <><p role="status" className="text-sm text-muted-foreground">{pendingPosition ? 'Begonnene Position zuerst übernehmen oder ihre Beschreibung leeren.' : !templateValid ? 'Texte und Millimeterwerte unter Beleg und Kunde prüfen.' : !inputValid ? 'Gültige Positionen, Datum und Fälligkeit, Projekt/Kunde und notwendige Steuerangaben prüfen.' : 'Die Eingaben sind vollständig. Firmendaten und Berechtigungen werden beim Speichern zentral geprüft.'}</p><label className="flex items-start gap-3 rounded-lg border p-4 text-sm leading-relaxed"><input aria-label="Rechnungsentwurf geprüft" type="checkbox" className="mt-1 h-4 w-4 shrink-0" disabled={isGenerating || isSending || uncertain || !inputValid} checked={reviewed} onChange={event => setReviewed(event.target.checked)} />Ich habe Kunde, Leistungen, Preise, Steuerbehandlung und Fälligkeit geprüft. {USE_API ? 'Der nächste Schritt speichert einen zentralen Rechnungsentwurf.' : 'Der nächste Schritt erstellt eine lokale Vorschau.'}</label></> : <p className="text-sm text-muted-foreground">Versand bei Bedarf in der Rechnungsübersicht über „Mehr → Per E-Mail senden“ ausdrücklich vorbereiten. Hier wird nichts versendet.</p>}
              </section>
              {previewUrl ? (
                <div className="space-y-4">
                  <div className="flex justify-between items-center">
                    <h3 className="text-lg font-semibold">PDF Vorschau</h3>
                    <div className="flex min-w-0 flex-wrap gap-2">
                      {!USE_API && invoiceData.customerEmail && (
                        <Button onClick={handleSendEmail} disabled={isSending}>
                          {isSending ? (
                            <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                          ) : (
                            <Send className="h-4 w-4 mr-2" />
                          )}
                          Per E-Mail senden
                        </Button>
                      )}
                    </div>
                  </div>
                  <div className="min-w-0 border rounded-lg overflow-hidden h-[55vh] min-h-64">
                    <iframe src={previewUrl} className="w-full h-full" title="Rechnung PDF-Vorschau" />
                  </div>
                </div>
              ) : (
                <div className="text-center py-8 text-muted-foreground">
                  Noch kein PDF geöffnet. Erst nach bewusster Prüfung den Schritt unten auslösen.
                </div>
              )}
            </TabsContent>
          </div>
        </DialogFrame>
      </Tabs>
    </MultiWindowDialog>
  );
}

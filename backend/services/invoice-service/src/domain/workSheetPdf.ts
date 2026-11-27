import type { DocumentPaper, DocumentTemplate } from '@bauplan/common';
export { renderWorkSheetPrintLayout as renderWorkSheetPdf } from './workSheetPrintLayout';

type PartySnapshot = {
  name?: string | null; displayName?: string | null; number?: string | null;
  street?: string | null; postalCode?: string | null; city?: string | null; countryCode?: string | null;
  phone?: string | null; email?: string | null; website?: string | null;
  logoUrl?: string | null; primaryColor?: string | null; documentFooter?: string | null;
  address?: { street?: string | null; additionalLine?: string | null; postalCode?: string | null; city?: string | null; countryCode?: string | null } | { legacyAddress?: string | null } | null;
};

export interface WorkSheetPdfSnapshot {
  documentTemplate?: DocumentTemplate;
  orientation?: 'portrait' | 'landscape';
  paper?: DocumentPaper;
  issuer: PartySnapshot;
  customer: PartySnapshot;
  workSheet: {
    number: string; version: number; status: string; workDate: Date; technicianName: string;
    serviceLocation: string | null; customerContact: string | null; workDescription: string | null;
    confirmedAt: Date | null; customerConfirmedName: string | null; confirmationNote: string | null; customerSignature: Buffer | null;
  };
  project: { number: string; name: string };
  lines: Array<{ position: number; type: string; title?: string; description: string; quantity: unknown; unit: string }>;
}

export const workSheetPdfFilename = (numberValue: string, version: number) =>
  `Arbeitszettel-${numberValue.replace(/[^a-zA-Z0-9._-]/g, '-')}-R${version}.pdf`;

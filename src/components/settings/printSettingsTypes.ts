import type { PostalAddress } from "@/domain/workspace";
import type { EInvoiceProfile } from "@/domain/eInvoiceReadiness";

export type PrintSettings = {
  letterheadBackground?: import('@/domain/documentTemplates').DocumentLetterhead;
  paper?: "digital" | "letterhead";
  logoDataUrl: string;
  logoName: string;
  logoSize: "small" | "medium" | "large";
  logoPlacement: "beside" | "above";
  letterhead: string;
  footer: string;
  paperSize: "A4" | "Letter";
  orientation: "portrait" | "landscape";
  marginPreset: "compact" | "normal" | "wide";
};

export type BillingProfile = {
  supplierName: string;
  supplierAddress: string;
  supplierPostalAddress: PostalAddress;
  supplierTaxId: string;
  supplierPhone: string;
  supplierElectronicAddress: string;
  supplierElectronicAddressScheme: string;
  bankName: string;
  iban: string;
  bic: string;
  paymentMeansCode: "30" | "58";
  eInvoiceProfile?: EInvoiceProfile;
  paymentNote: string;
  defaultTaxRate: number;
  defaultPaymentTermsDays: number;
};

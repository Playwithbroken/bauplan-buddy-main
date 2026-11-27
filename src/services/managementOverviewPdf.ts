import { jsPDF } from 'jspdf';
import { autoTable } from 'jspdf-autotable';
import { formatReportMoney } from '@/domain/reportMoney';
import type { ManagementBankPaymentTotals, ManagementReport, ManagementTotals } from '@/services/api/managementReportApi';

type Overview = {
  report: ManagementReport;
  periodLabel: string;
  month?: number;
  selected: ManagementTotals;
  previous: ManagementTotals;
  bank: ManagementBankPaymentTotals | null;
};

const germanDate = new Intl.DateTimeFormat('de-DE', { timeZone: 'UTC', dateStyle: 'medium' });
const displayDate = (date: string) => germanDate.format(new Date(date + 'T00:00:00Z'));
const sheetWidth = 210;
const margin = 19;

export function createManagementOverviewPdf({ report, periodLabel, month, selected, previous, bank }: Overview) {
  const doc = new jsPDF({ format: 'a4' });
  const width = sheetWidth - 2 * margin;
  const year = report.year;
  const from = `${year}-${String(month ?? 1).padStart(2, '0')}-01`;
  const end = new Date(Date.UTC(year, month ?? 12, 0)).toISOString().slice(0, 10);
  const through = end < report.periodCutoffDate ? end : report.periodCutoffDate;
  doc.setProperties({ title: `Kleine BWA – ${periodLabel}`, subject: 'Vorläufige betriebliche Belegübersicht' });
  doc.setFillColor(15, 118, 110);
  doc.rect(margin, 17, width, 1, 'F');
  doc.setTextColor(15, 118, 110);
  doc.setFont('helvetica', 'bold').setFontSize(11);
  doc.text('GESCHÄFTSFÜHRUNG', margin, 26);
  doc.setTextColor(15, 23, 42);
  doc.setFontSize(24);
  doc.text('Kleine BWA', margin, 39);
  doc.setFont('helvetica', 'normal').setFontSize(12);
  doc.text(periodLabel, margin, 47);
  doc.setFontSize(10);
  const company = doc.splitTextToSize(report.organizationName.replace(/[\u0000-\u001f\u007f]/g, ' ').slice(0, 360), width) as string[];
  doc.text(company, margin, 56);
  const upper = 58 + company.length * 4;
  doc.text(`Belegzeitraum ${displayDate(from)} bis ${displayDate(through)}`, margin, upper);

  const tableStyles = {
    margin: { left: margin, right: margin },
    theme: 'striped' as const,
    styles: { fontSize: 10, cellPadding: 3, textColor: [15, 23, 42] as [number, number, number] },
    headStyles: { fillColor: [15, 118, 110] as [number, number, number], textColor: 255 },
  };
  const comparisonRows: Array<[string, string, string]> = [
    ['Fakturierte Ausgangsrechnungen netto', selected.billedNet, previous.billedNet],
    ['Freigegebene Eingangsrechnungen netto', selected.approvedCostsNet, previous.approvedCostsNet],
    ['Belegsaldo netto', selected.documentBalanceNet, previous.documentBalanceNet],
    ['Eingangsrechnungen in Prüfung netto', selected.reviewNet, previous.reviewNet],
  ];
  autoTable(doc, {
    ...tableStyles, startY: upper + 7, head: [['Belegübersicht', 'Zeitraum', 'Vorjahr']],
    body: comparisonRows.map(([label, amount, comparison]) => [label, formatReportMoney(amount), formatReportMoney(comparison)]),
    columnStyles: { 1: { halign: 'right' }, 2: { halign: 'right' } },
    didParseCell: ({ cell, column }) => { if (column.index > 0) cell.styles.halign = 'right'; },
  });
  const tableEnd = () => (doc as jsPDF & { lastAutoTable: { finalY: number } }).lastAutoTable.finalY;

  if (bank) {
    autoTable(doc, {
      ...tableStyles, startY: tableEnd() + 8, head: [['Bestätigte Bankzahlungen', 'Betrag']],
      body: [
        ['Kundenzahlungen', formatReportMoney(bank.customerReceipts)],
        ['Kundenrückzahlungen', formatReportMoney(bank.customerRefunds)],
        ['Lieferantenzahlungen', formatReportMoney(bank.supplierPayments)],
        ['Lieferantenskonto', formatReportMoney(bank.supplierDiscounts)],
      ],
      didParseCell: ({ cell, column }) => { if (column.index === 1) cell.styles.halign = 'right'; },
    });
  }
  const notes = [
    'Vorläufige Belegübersicht. Löhne, Bestände und weitere Buchungen aus der Finanzbuchhaltung sind noch nicht vollständig enthalten.',
    `Datenstand ${displayDate(report.asOfDate)}. Fremdwährungsbelege außerhalb der EUR-Auswertung: ${report.quality.excludedCurrencyCount}.`,
  ];
  let noteY = tableEnd() + 10;
  doc.setFont('helvetica', 'normal').setFontSize(9).setTextColor(71, 85, 105);
  for (const note of notes) {
    const lines = doc.splitTextToSize(note, width) as string[];
    doc.text(lines, margin, noteY);
    noteY += lines.length * 4 + 2;
  }
  return doc.output('blob');
}

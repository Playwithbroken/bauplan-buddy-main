export const BANK_PAYMENT_EXPORT_LIMIT = 5000;
export const BANK_PAYMENT_EXPORT_COLUMNS = [
  'Kategorie', 'Bankdatum', 'Bankreferenz', 'CAMT-Einzelumsatz', 'Belegnummer',
  'Lieferanten-Rechnungsnummer', 'Geschäftspartner', 'Zugeordneter Bankbetrag EUR',
  'Skonto EUR', 'Nachweis-ID',
] as const;

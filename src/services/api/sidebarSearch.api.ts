import { searchInvoiceSuggestions } from '@/services/api/invoiceWorkflowApi';
import { customerOrderConfirmationApi } from '@/services/api/customerOrderConfirmationApi';
import { projectsApi } from '@/services/api/projects.api';
import { quotesApi } from '@/services/api/quotes.api';
import { procurementApi } from '@/services/api/procurement.api';
import { ApiError } from '@/services/apiClient';

export type SidebarSearchCategory =
  | 'invoice'
  | 'order_confirmation'
  | 'project'
  | 'quote'
  | 'document'
  | 'customer'
  | 'supplier';

export interface SidebarSearchSuggestion {
  id: string;
  category: SidebarSearchCategory;
  categoryLabel: string;
  title: string;
  description: string;
  url: string;
}

export interface SidebarSearchResponse {
  items: SidebarSearchSuggestion[];
  failedCategories: string[];
  restrictedCategories: string[];
  localFolderStatus?: 'connected' | 'not_connected' | 'unsupported';
}

const normalize = (value: string) =>
  value
    .toLocaleLowerCase('de-DE')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/ß/g, 'ss');

function matchesQuery(haystack: string, query: string): boolean {
  const tokens = normalize(query).split(/\s+/).filter(Boolean);
  if (!tokens.length) return false;
  const target = normalize(haystack);
  return tokens.every(token => target.includes(token));
}

function isForbidden(reason: unknown): boolean {
  return reason instanceof ApiError && reason.statusCode === 403;
}

export async function searchSidebarSuggestions(
  rawQuery: string,
  allowedUrls: readonly string[] | undefined,
  signal: AbortSignal,
  centralIdentity?: string,
): Promise<SidebarSearchResponse> {
  const query = rawQuery.trim();
  if (query.length < 2 || query.length > 100) {
    return { items: [], failedCategories: [], restrictedCategories: [] };
  }

  const canAccess = (url: string) => !allowedUrls || allowedUrls.includes(url);

  const tasks: Array<{
    label: string;
    run: () => Promise<SidebarSearchSuggestion[]>;
  }> = [];

  if (canAccess('/invoices')) {
    tasks.push({
      label: 'Ausgangsrechnungen',
      run: async () => {
        const rows = await searchInvoiceSuggestions(query);
        return rows.slice(0, 4).map(invoice => ({
          id: `invoice-${invoice.id}`,
          category: 'invoice',
          categoryLabel: 'Ausgangsrechnung',
          title: invoice.number,
          description: `Ausgangsrechnung · ${invoice.customer} · ${invoice.project}`,
          url: `/invoices?tab=invoices&search=${encodeURIComponent(invoice.number)}`,
        }));
      },
    });
    tasks.push({
      label: 'Auftragsbestätigungen',
      run: async () => {
        const page = await customerOrderConfirmationApi.search({ search: query }, signal);
        return page.data.slice(0, 4).map(oc => ({
          id: `oc-${oc.id}`,
          category: 'order_confirmation',
          categoryLabel: 'Auftragsbestätigung',
          title: oc.number,
          description: `Auftragsbestätigung · ${oc.snapshot.customer.name} · ${oc.snapshot.quote.projectName}`,
          url: `/invoices?tab=order-confirmations&search=${encodeURIComponent(oc.number)}`,
        }));
      },
    });
  }

  if (canAccess('/projects')) {
    tasks.push({
      label: 'Bauvorhaben',
      run: async () => {
        const rows = await projectsApi.getAll({ search: query });
        return rows
          .filter(p => matchesQuery(`${p.name} ${p.customerName} ${p.address ?? ''}`, query))
          .slice(0, 4)
          .map(project => ({
            id: `project-${project.id}`,
            category: 'project',
            categoryLabel: 'Bauvorhaben',
            title: project.name,
            description: `Bauvorhaben · ${project.customerName}`,
            url: `/projects?search=${encodeURIComponent(project.name)}`,
          }));
      },
    });
  }

  if (canAccess('/quotes')) {
    tasks.push({
      label: 'Angebote',
      run: async () => {
        const rows = await quotesApi.getAll({ search: query });
        return rows
          .filter(q => matchesQuery(`${q.number} ${q.customerName} ${q.projectName}`, query))
          .slice(0, 4)
          .map(quote => ({
            id: `quote-${quote.id}`,
            category: 'quote',
            categoryLabel: 'Angebot',
            title: quote.number,
            description: `Angebot · ${quote.customerName} · ${quote.projectName}`,
            url: `/quotes?search=${encodeURIComponent(quote.number)}`,
          }));
      },
    });
  }

  if (canAccess('/operations')) {
    tasks.push({
      label: 'Eingangsbelege & Dokumente',
      run: async () => {
        const page = await procurementApi.getDocumentInboxPage(
          { query, limit: 4 },
          { signal },
        );
        return page.items.slice(0, 4).map(doc => ({
          id: `doc-${doc.id}`,
          category: 'document',
          categoryLabel: 'Dokument',
          title: doc.fileName,
          description: `Dokument · ${doc.documentType ?? doc.emailSubject ?? 'Eingang'}`,
          url: `/operations?search=${encodeURIComponent(doc.fileName)}`,
        }));
      },
    });
    tasks.push({
      label: 'Lieferanten',
      run: async () => {
        const partners = await procurementApi.getBusinessPartnerOptions('SUPPLIER', { signal });
        return partners
          .filter(p => matchesQuery(`${p.displayName ?? ''} ${p.legalName} ${p.number ?? ''}`, query))
          .slice(0, 3)
          .map(partner => {
            const label = partner.displayName || partner.legalName;
            return {
              id: `supplier-${partner.id}`,
              category: 'supplier',
              categoryLabel: 'Lieferant',
              title: label,
              description: `Lieferant${partner.number ? ` · ${partner.number}` : ''}`,
              url: `/operations?search=${encodeURIComponent(label)}`,
            };
          });
      },
    });
  }

  if (canAccess('/customers')) {
    tasks.push({
      label: 'Kunden',
      run: async () => {
        const partners = await procurementApi.getBusinessPartnerOptions('CUSTOMER', { signal });
        return partners
          .filter(p => matchesQuery(`${p.displayName ?? ''} ${p.legalName} ${p.number ?? ''}`, query))
          .slice(0, 3)
          .map(partner => {
            const label = partner.displayName || partner.legalName;
            return {
              id: `customer-${partner.id}`,
              category: 'customer',
              categoryLabel: 'Kunde',
              title: label,
              description: `Kunde${partner.number ? ` · ${partner.number}` : ''}`,
              url: `/customers?search=${encodeURIComponent(label)}`,
            };
          });
      },
    });
  }

  const settled = await Promise.allSettled(tasks.map(task => task.run()));
  if (signal.aborted) {
    return { items: [], failedCategories: [], restrictedCategories: [] };
  }

  const items: SidebarSearchSuggestion[] = [];
  const failedCategories: string[] = [];
  const restrictedCategories: string[] = [];

  settled.forEach((result, index) => {
    const label = tasks[index].label;
    if (result.status === 'fulfilled') {
      items.push(...result.value);
    } else if (isForbidden(result.reason)) {
      restrictedCategories.push(label);
    } else {
      failedCategories.push(label);
    }
  });

  let localFolderStatus: 'connected' | 'not_connected' | 'unsupported' = 'unsupported';
  if (centralIdentity && canAccess('/projects')) {
    try {
      const [orgId, userId] = centralIdentity.split(':');
      const archiveMod = await import('@/services/quoteCalculationArchive');
      if (archiveMod.supportsArchiveFolder()) {
        const key = archiveMod.archiveAccountKey(orgId, userId);
        const dest = key ? await archiveMod.readCalculationArchiveDestination(key) : null;
        if (dest) {
          localFolderStatus = 'connected';
          if (matchesQuery(`${dest.name} projektmappe ordner archiv`, query)) {
            items.push({
              id: `local-folder-${dest.name}`,
              category: 'document',
              categoryLabel: 'Projektmappe',
              title: dest.name,
              description: 'Lokale Projektmappe verbunden · Dateien im Projekt öffnen',
              url: `/projects?search=${encodeURIComponent(query)}`,
            });
          }
        } else {
          localFolderStatus = 'not_connected';
        }
      }
    } catch {
      localFolderStatus = 'not_connected';
    }
  }

  return { items, failedCategories, restrictedCategories, localFolderStatus };
}

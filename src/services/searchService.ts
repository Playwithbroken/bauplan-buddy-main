import Fuse from 'fuse.js';

export interface SearchResultItem {
  id: string;
  type: 'project' | 'invoice' | 'customer' | 'quote' | 'appointment' | 'document' | 'action';
  title: string;
  subtitle: string;
  url?: string;
  tags?: string[];
  metadata?: unknown;
}

// Local desktop search seed for valid beta routes only.
const MOCK_DATA: SearchResultItem[] = [
  { id: 'p1', type: 'project', title: 'Wohnhaus Suedtor', subtitle: 'Projekt - aktiv', url: '/projects' },
  { id: 'p2', type: 'project', title: 'Sanierung Altbau Mitte', subtitle: 'Projekt - Planung', url: '/projects' },
  { id: 'q1', type: 'quote', title: 'Angebot Metallbau Eingang', subtitle: 'Angebot - Entwurf', url: '/quotes' },
  { id: 'i1', type: 'invoice', title: 'Rechnung RE-001', subtitle: 'Rechnung - offen', url: '/invoices' },
  { id: 'c1', type: 'customer', title: 'Familie Mueller', subtitle: 'Kunde - aktiv', url: '/customers' },
  { id: 'c2', type: 'customer', title: 'Schmidt Bau GmbH', subtitle: 'Kunde - Firma', url: '/customers' },
  { id: 'a1', type: 'appointment', title: 'Baustellenbegehung', subtitle: 'Termin - Kalender', url: '/calendar' },
  { id: 'd1', type: 'document', title: 'Bauzeitenplan.pdf', subtitle: 'Dokument - lokal', url: '/documents' },
  { id: 'a2', type: 'action', title: 'Neue Rechnung erfassen', subtitle: 'Aktion', url: '/invoices' },
  { id: 'a3', type: 'action', title: 'Neues Projekt anlegen', subtitle: 'Aktion', url: '/projects' },
];

class SearchService {
  private fuse: Fuse<SearchResultItem>;

  constructor() {
    const options = {
      keys: ['title', 'subtitle', 'type', 'tags'],
      threshold: 0.3,
      distance: 100,
    };
    this.fuse = new Fuse(MOCK_DATA, options);
  }

  search(query: string): SearchResultItem[] {
    if (!query) return [];
    return this.fuse.search(query).map((result) => result.item);
  }

  async indexData(data: SearchResultItem[]) {
    this.fuse.setCollection(data);
  }
}

export const searchService = new SearchService();
export default searchService;

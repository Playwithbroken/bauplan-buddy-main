import React from 'react';
import { MemoryRouter } from 'react-router-dom';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { SearchForm } from './search-form';
import { SidebarProvider } from '@/components/ui/sidebar';
import { searchSidebarSuggestions } from '@/services/api/sidebarSearch.api';

jest.mock('@/services/api/sidebarSearch.api', () => ({
  searchSidebarSuggestions: jest.fn(),
}));

const mockedSearch = searchSidebarSuggestions as jest.MockedFunction<typeof searchSidebarSuggestions>;

function renderSearch(centralIdentity = 'org-1:user-1') {
  return render(
    <MemoryRouter>
      <SidebarProvider>
        <SearchForm
          allowedUrls={['/dashboard', '/projects', '/quotes', '/invoices', '/operations', '/customers']}
          centralIdentity={centralIdentity}
        />
      </SidebarProvider>
    </MemoryRouter>,
  );
}

describe('SearchForm (unified sidebar search)', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('offers document search hints only after the central search returns no matches', async () => {
    const user = userEvent.setup();
    mockedSearch.mockResolvedValue({
      items: [],
      failedCategories: [],
      restrictedCategories: [],
    });

    renderSearch();
    await user.type(screen.getByRole('combobox'), 'zzzzzz');

    expect(await screen.findByText(/Keine passenden Treffer gefunden/)).toHaveTextContent('Belegnummer');
    expect(screen.queryByText(/Keine passende Seite gefunden/)).not.toBeInTheDocument();
    expect(mockedSearch).toHaveBeenCalled();
  });

  it('displays unified suggestions across invoices, projects, quotes and shows partial failure notice', async () => {
    const user = userEvent.setup();
    mockedSearch.mockResolvedValue({
      items: [
        {
          id: 'project-p1',
          category: 'project',
          categoryLabel: 'Bauvorhaben',
          title: 'Halle Nord',
          description: 'Bauvorhaben · Muster GmbH',
          url: '/projects?search=Halle%20Nord',
        },
        {
          id: 'invoice-i1',
          category: 'invoice',
          categoryLabel: 'Ausgangsrechnung',
          title: 'RE-2026-042',
          description: 'Ausgangsrechnung · Muster GmbH · Halle Nord',
          url: '/invoices?tab=invoices&search=RE-2026-042',
        },
      ],
      failedCategories: ['Dokumente'],
      restrictedCategories: [],
    });

    renderSearch();
    const input = screen.getByRole('combobox');
    await user.click(input);
    await user.type(input, 'Halle');

    expect(await screen.findByText('Halle Nord')).toBeInTheDocument();
    expect(screen.getByText('RE-2026-042')).toBeInTheDocument();
    expect(screen.getByText(/Nicht erreichbar: Dokumente/)).toBeInTheDocument();
  });

  it('prevents stale responses from overwriting newer search queries', async () => {
    const user = userEvent.setup();
    let resolveFirst!: (val: Awaited<ReturnType<typeof searchSidebarSuggestions>>) => void;
    const firstPromise = new Promise<Awaited<ReturnType<typeof searchSidebarSuggestions>>>(resolve => {
      resolveFirst = resolve;
    });

    mockedSearch
      .mockReturnValueOnce(firstPromise)
      .mockResolvedValueOnce({
        items: [
          {
            id: 'quote-q2',
            category: 'quote',
            categoryLabel: 'Angebot',
            title: 'ANG-999',
            description: 'Angebot · Neu AG · Neubau',
            url: '/quotes?search=ANG-999',
          },
        ],
        failedCategories: [],
        restrictedCategories: [],
      });

    renderSearch();
    const input = screen.getByRole('combobox');
    await user.click(input);
    await user.type(input, 'Alt');
    await waitFor(() => expect(mockedSearch).toHaveBeenCalledTimes(1));

    await user.clear(input);
    await user.type(input, 'Neu');
    expect(await screen.findByText('ANG-999')).toBeInTheDocument();

    // Resolve stale first request after second already rendered
    resolveFirst({
      items: [
        {
          id: 'quote-stale',
          category: 'quote',
          categoryLabel: 'Angebot',
          title: 'STALE-OLD-RESULT',
          description: 'Angebot · Alt',
          url: '/quotes',
        },
      ],
      failedCategories: [],
      restrictedCategories: [],
    });

    await waitFor(() => {
      expect(screen.queryByText('STALE-OLD-RESULT')).not.toBeInTheDocument();
      expect(screen.getByText('ANG-999')).toBeInTheDocument();
    });
  });
});

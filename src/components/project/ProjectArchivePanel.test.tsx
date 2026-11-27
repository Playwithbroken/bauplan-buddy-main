import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { ProjectArchivePanel } from './ProjectArchivePanel';
import { calculationArchiveProject, calculationProjectSections } from '@/domain/quoteCalculationArchive';
import { useCalculationArchive } from '@/hooks/useCalculationArchive';
import { authorizeCalculationArchive, downloadProjectArchiveFile, listProjectArchiveFiles } from '@/services/quoteCalculationArchive';
import { quotesApi } from '@/services/api/quotes.api';

jest.mock('@/hooks/useCalculationArchive');
jest.mock('@/services/quoteCalculationArchive', () => ({ authorizeCalculationArchive: jest.fn(), listProjectArchiveFiles: jest.fn(), downloadProjectArchiveFile: jest.fn(), addProjectArchiveFile: jest.fn() }));
jest.mock('@/services/api/quotes.api', () => ({ quotesApi: { getById: jest.fn() } }));
jest.mock('@/domain/quoteCalculationArchive', () => ({
  calculationArchiveProject: jest.fn(), calculationProjectSections: ['Kalkulationen', 'Einkauf'], projectArchiveFileExtensions: ['pdf'], workbookArchiveSection: 'Kalkulationen',
}));

it('searches every project folder and downloads the selected file from its actual folder', async () => {
  const destination = { kind: 'desktop', id: 'root', name: 'Ablage' };
  const project = { yearFolder: 'Kalkulation 2027', letter: 'W', project: 'Werkhalle' };
  jest.mocked(useCalculationArchive).mockReturnValue({ supported: true, destination, pending: false, feedback: null, choose: jest.fn() } as never);
  jest.mocked(quotesApi.getById).mockResolvedValue({ id: 'q1', linkedProjectId: 'p1', status: 'accepted' } as never);
  jest.mocked(calculationArchiveProject).mockReturnValue(project as never);
  jest.mocked(listProjectArchiveFiles).mockImplementation(async (_dest, _project, folder) => ({ location: project,
    files: folder === 'Kalkulationen' ? ['Angebot.pdf'] : ['Lieferant Rechnung.pdf'], truncated: false }));
  jest.mocked(authorizeCalculationArchive).mockResolvedValue(undefined);
  jest.mocked(downloadProjectArchiveFile).mockResolvedValue(undefined);
  render(<ProjectArchivePanel organizationId="org" userId="user" projectId="p1" quoteId="q1" />);
  const search = await screen.findByRole('searchbox', { name: 'Dateien in der Projektmappe suchen' });
  fireEvent.change(search, { target: { value: 'rechnung' } });
  const result = await screen.findByText('Lieferant Rechnung.pdf');
  expect(result.parentElement).toHaveTextContent('Einkauf');
  expect(screen.queryByText('Angebot.pdf')).not.toBeInTheDocument();
  fireEvent.click(within(result.closest('li')!).getByRole('button', { name: 'Lieferant Rechnung.pdf aus Einkauf herunterladen' }));
  await waitFor(() => expect(downloadProjectArchiveFile).toHaveBeenCalledWith(destination, project, 'Einkauf', 'Lieferant Rechnung.pdf', expect.any(AbortSignal)));
  expect(calculationProjectSections).toHaveLength(2);
});

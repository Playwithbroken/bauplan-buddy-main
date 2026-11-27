import { render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import CentralWorkspacePage from './CentralWorkspacePage';

let mockMode: string | undefined = 'false';
let mockAuthenticated = true;
let mockLoading = false;
const mockQuoteRender = jest.fn();
const mockProjectRender = jest.fn();
const mockQuoteLoad = jest.fn();
const mockProjectLoad = jest.fn();
jest.mock('react-router-dom', () => {
  Object.assign(globalThis, { TextEncoder: jest.requireActual('node:util').TextEncoder });
  return jest.requireActual('react-router-dom');
});
jest.mock('@/utils/env', () => ({ getEnvVar: () => mockMode }));
jest.mock('@/contexts/AuthContext', () => ({ useAuth: () => ({ isAuthenticated: mockAuthenticated, isLoading: mockLoading, user: null }) }));
jest.mock('@/pages/Quotes', () => {
  mockQuoteLoad();
  return { __esModule: true, default: () => { mockQuoteRender(); return <p>Zentrale Angebotsseite</p>; } };
});
jest.mock('@/pages/Projects', () => {
  mockProjectLoad();
  return { __esModule: true, default: () => { mockProjectRender(); return <p>Zentrale Projektseite</p>; } };
});

const view = (page: 'quotes' | 'projects' = 'quotes') => render(
  <MemoryRouter initialEntries={['/workspace']}>
    <Routes>
      <Route path="/workspace" element={<CentralWorkspacePage page={page} />} />
      <Route path="/dashboard" element={<p>Lokaler Arbeitsbereich</p>} />
      <Route path="/login" element={<p>Anmeldung erforderlich</p>} />
    </Routes>
  </MemoryRouter>,
);

beforeEach(() => { jest.useRealTimers(); jest.clearAllMocks(); mockMode = 'false'; mockAuthenticated = true; mockLoading = false; });

it.each(['false', undefined, '', 'TRUE'])('does not import or render either API workspace for mode %s', mode => {
  mockMode = mode; view();
  expect(screen.getByText('Lokaler Arbeitsbereich')).toBeInTheDocument();
  expect(mockQuoteLoad).not.toHaveBeenCalled(); expect(mockProjectLoad).not.toHaveBeenCalled();
  expect(mockQuoteRender).not.toHaveBeenCalled(); expect(mockProjectRender).not.toHaveBeenCalled();
});

it('does not load a workspace before login or while the session is being checked', () => {
  mockMode = 'true'; mockAuthenticated = false;
  const first = view(); expect(screen.getByText('Anmeldung erforderlich')).toBeInTheDocument(); first.unmount();
  mockAuthenticated = true; mockLoading = true; view();
  expect(mockQuoteLoad).not.toHaveBeenCalled(); expect(mockProjectLoad).not.toHaveBeenCalled();
  expect(mockQuoteRender).not.toHaveBeenCalled(); expect(mockProjectRender).not.toHaveBeenCalled();
});

it('rejects an unknown runtime page key instead of reading a prototype member', () => {
  mockMode = 'true'; view('constructor' as 'quotes');
  expect(screen.getByText('Lokaler Arbeitsbereich')).toBeInTheDocument();
  expect(mockQuoteRender).not.toHaveBeenCalled(); expect(mockProjectRender).not.toHaveBeenCalled();
});

it.each(['quotes', 'projects'] as const)('renders only the selected %s workspace after central login', async page => {
  mockMode = 'true'; view(page);
  expect(await screen.findByText(page === 'quotes' ? 'Zentrale Angebotsseite' : 'Zentrale Projektseite')).toBeInTheDocument();
  expect(page === 'quotes' ? mockQuoteRender : mockProjectRender).toHaveBeenCalled();
  expect(page === 'quotes' ? mockProjectRender : mockQuoteRender).not.toHaveBeenCalled();
});

it('does not mount an already imported workspace if central mode is subsequently disabled', () => {
  view('projects');
  expect(screen.getByText('Lokaler Arbeitsbereich')).toBeInTheDocument();
  expect(mockProjectRender).not.toHaveBeenCalled(); expect(mockQuoteRender).not.toHaveBeenCalled();
});

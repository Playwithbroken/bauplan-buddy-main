import React from 'react';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import CentralProjectDrawings from './CentralProjectDrawings';
import { projectDrawingsApi } from '@/services/api/projectDrawings.api';

jest.mock('@/services/api/projectDrawings.api', () => ({
  projectDrawingsApi: {
    getProjectDrawings: jest.fn(),
    createDrawing: jest.fn(),
    updateDrawing: jest.fn(),
  },
}));

const mockedApi = projectDrawingsApi as jest.Mocked<typeof projectDrawingsApi>;

describe('CentralProjectDrawings', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('renders drawings with section filter and allows manager workshop release', async () => {
    const user = userEvent.setup();
    mockedApi.getProjectDrawings.mockResolvedValue({
      organizationId: 'org-1',
      projectId: 'proj-1',
      projectName: 'Halle Nord',
      viewerId: 'user-1',
      canEdit: true,
      canApprove: true,
      sections: [{ id: 'sec-a', name: 'Abschnitt A', position: 1, startDate: '2026-11-01', endDate: '2026-12-01' }],
      reviewers: [{ id: 'u-mgr', name: 'Max Prüfer' }],
      drawings: [
        {
          id: 'drw-1',
          projectId: 'proj-1',
          projectName: 'Halle Nord',
          projectNumber: 'P-100',
          sectionId: 'sec-a',
          sectionName: 'Abschnitt A',
          drawingNumber: 'Z-101',
          title: 'Stahlträger Achse A',
          revision: 'B',
          status: 'APPROVED',
          measurementDate: '2026-11-10',
          dueDate: '2026-11-20',
          authorUserId: 'u-1',
          authorName: 'Anna Zeichner',
          reviewerUserId: 'u-mgr',
          reviewerName: 'Max Prüfer',
          reviewedAt: '2026-11-18T10:00:00.000Z',
          releasedByUserId: null,
          releasedByName: null,
          releasedToWorkshopAt: null,
          notes: 'Feuerverzinkt nach DIN',
          version: 3,
          createdAt: '2026-11-01T08:00:00.000Z',
          updatedAt: '2026-11-18T10:00:00.000Z',
        },
      ],
    });
    mockedApi.updateDrawing.mockResolvedValue({} as never);

    render(<CentralProjectDrawings projectId="proj-1" />);

    expect(await screen.findByText(/Z-101 · Rev\. B/)).toBeInTheDocument();
    expect(screen.getByText('Stahlträger Achse A')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'An Werkstatt übergeben' }));

    await waitFor(() => {
      expect(mockedApi.updateDrawing).toHaveBeenCalledWith('proj-1', 'drw-1', {
        version: 3,
        status: 'RELEASED_TO_WORKSHOP',
      });
    });
  });

  it('hides approval and workshop release actions for non-approver role', async () => {
    mockedApi.getProjectDrawings.mockResolvedValue({
      organizationId: 'org-1',
      projectId: 'proj-1',
      projectName: 'Halle Nord',
      viewerId: 'user-2',
      canEdit: true,
      canApprove: false,
      sections: [],
      reviewers: [],
      drawings: [
        {
          id: 'drw-2',
          projectId: 'proj-1',
          projectName: 'Halle Nord',
          projectNumber: 'P-100',
          sectionId: null,
          sectionName: null,
          drawingNumber: 'Z-202',
          title: 'Treppe Süd',
          revision: 'A',
          status: 'IN_REVIEW',
          measurementDate: null,
          dueDate: null,
          authorUserId: 'user-2',
          authorName: 'Anna Zeichner',
          reviewerUserId: null,
          reviewerName: null,
          reviewedAt: null,
          releasedByUserId: null,
          releasedByName: null,
          releasedToWorkshopAt: null,
          notes: null,
          version: 1,
          createdAt: '2026-11-01T08:00:00.000Z',
          updatedAt: '2026-11-01T08:00:00.000Z',
        },
      ],
    });

    render(<CentralProjectDrawings projectId="proj-1" />);

    expect(await screen.findByText(/Z-202 · Rev\. A/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Prüfung freigeben' })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Zurück zu Entwurf' })).toBeInTheDocument();
  });
});

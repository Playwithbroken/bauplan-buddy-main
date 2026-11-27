import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { WageAndRecipeCatalogPanel } from './WageAndRecipeCatalogPanel';
import { calculationCatalogApi } from '@/services/api/calculationCatalogApi';

jest.mock('@/contexts/AuthContext', () => ({
  useAuth: () => ({
    user: { id: 'user-1', organizationId: 'org-1', role: 'ADMIN' },
    hasRole: (roles: string[]) => roles.includes('ADMIN'),
  }),
}));

jest.mock('@/services/api/calculationCatalogApi', () => ({
  calculationCatalogApi: {
    listWageGroups: jest.fn(),
    createWageGroup: jest.fn(),
    listServiceRecipes: jest.fn(),
    createServiceRecipe: jest.fn(),
    previewServiceRecipe: jest.fn(),
  },
}));

const mockedApi = calculationCatalogApi as jest.Mocked<typeof calculationCatalogApi>;

describe('WageAndRecipeCatalogPanel', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('displays wage groups and previews service recipe scaling with one-time setup', async () => {
    mockedApi.listWageGroups.mockResolvedValue([
      {
        id: 'wg-1',
        code: 'LG-GES-01',
        name: 'Facharbeiter Montage',
        category: 'JOURNEYMAN',
        hourlyCostRate: '34.50',
        overheadPercent: '20.00',
        hourlySellRate: '68.00',
        effectiveHourlyCostRate: '41.40',
        marginPerHour: '26.60',
        marginPercent: '39.12',
        validFrom: '2026-01-01',
        validTo: null,
        sourceNote: 'Tarif 2026',
        active: true,
        version: 1,
        updatedAt: '2026-11-12T00:00:00Z',
      },
    ]);
    mockedApi.listServiceRecipes.mockResolvedValue([
      {
        id: 'rec-1',
        code: 'REZ-STAHL-01',
        name: 'Stahlträger HEA 160 liefern & montieren',
        positionTitle: 'Stahlträger HEA 160',
        description: 'Lieferung und Montage inkl. Rüstkosten',
        unit: 'm',
        taxRate: '19.00',
        validFrom: null,
        validTo: null,
        sourceNote: 'Werkstattkalkulation',
        active: true,
        version: 1,
        updatedAt: '2026-11-12T00:00:00Z',
        items: [],
        unitSummary: {
          targetQuantity: '1.0000',
          taxRate: '19.00',
          unitCostTotal: '60.00',
          unitSellTotal: '90.00',
          setupCostTotal: '80.00',
          setupSellTotal: '120.00',
          totalCostAmount: '140.00',
          totalSellAmount: '210.00',
          marginAmount: '70.00',
          marginPercent: '33.33',
          taxAmount: '39.90',
          grossAmount: '249.90',
          lines: [],
        },
      },
    ]);
    mockedApi.previewServiceRecipe.mockResolvedValue({
      recipeId: 'rec-1',
      recipeCode: 'REZ-STAHL-01',
      recipeVersion: 1,
      unit: 'm',
      calculation: {
        targetQuantity: '10.0000',
        taxRate: '19.00',
        unitCostTotal: '60.00',
        unitSellTotal: '90.00',
        setupCostTotal: '80.00',
        setupSellTotal: '120.00',
        totalCostAmount: '680.00',
        totalSellAmount: '1020.00',
        marginAmount: '340.00',
        marginPercent: '33.33',
        taxAmount: '193.80',
        grossAmount: '1213.80',
        lines: [],
      },
      frozenCalculationTrace: {
        recipeId: 'rec-1',
        recipeCode: 'REZ-STAHL-01',
        recipeVersion: 1,
        sourceNote: 'Werkstattkalkulation',
        validFrom: null,
        validTo: null,
        calculatedAt: '2026-11-12T00:00:00Z',
      },
    });

    const user = userEvent.setup();
    render(<WageAndRecipeCatalogPanel />);

    expect(await screen.findByText(/LG-GES-01 · Facharbeiter Montage/)).toBeInTheDocument();
    expect(screen.getByText(/REZ-STAHL-01 · Stahlträger HEA 160 liefern & montieren/)).toBeInTheDocument();

    const qtyInput = screen.getByLabelText('Menge für REZ-STAHL-01');
    await user.clear(qtyInput);
    await user.type(qtyInput, '10');
    await user.click(screen.getByRole('button', { name: /Kalkulation prüfen/i }));

    await waitFor(() => {
      expect(mockedApi.previewServiceRecipe).toHaveBeenCalledWith('rec-1', '10');
    });
    expect(await screen.findByText(/Menge 10\.0000 m:/)).toBeInTheDocument();

    mockedApi.createServiceRecipe.mockResolvedValue({
      id: 'rec-2',
      code: 'REZ-02',
      name: 'Geländer Montage',
      positionTitle: null,
      description: 'Geländer Montage',
      unit: 'm',
      taxRate: '19.00',
      validFrom: null,
      validTo: null,
      sourceNote: null,
      active: true,
      version: 1,
      updatedAt: '2026-11-12T00:00:00Z',
      items: [],
      unitSummary: null,
    });

    await user.click(screen.getByRole('button', { name: /Neues Leistungsrezept/i }));
    await user.type(screen.getByPlaceholderText('Rezept-Code (z. B. REZ-01)'), 'REZ-02');
    await user.type(screen.getByPlaceholderText('Rezept-Name'), 'Geländer Montage');
    await user.click(screen.getByRole('button', { name: /Rezept speichern/i }));

    await waitFor(() => {
      expect(mockedApi.createServiceRecipe).toHaveBeenCalledWith(
        expect.objectContaining({
          code: 'REZ-02',
          name: 'Geländer Montage',
        }),
      );
    });
  });
});

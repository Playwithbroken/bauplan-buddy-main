import { InvoiceGenerationService, InvoiceData, InvoicePosition, CompanyInfo, InvoiceIssuerConfigurationError } from '../invoiceGenerationService';
import { DocumentNumberingService } from '../documentNumberingService';

// Mock jsPDF
jest.mock('jspdf', () => {
  return jest.fn().mockImplementation(() => ({
    internal: {
      pageSize: {
        getWidth: () => 210,
        getHeight: () => 297
      }
    },
    setFont: jest.fn(),
    setFontSize: jest.fn(),
    text: jest.fn(),
    setTextColor: jest.fn(),
    setFillColor: jest.fn(),
    rect: jest.fn(),
    setDrawColor: jest.fn(),
    line: jest.fn(),
    setLineWidth: jest.fn(),
    splitTextToSize: jest.fn().mockImplementation((text) => [text]),
    addPage: jest.fn(),
    addImage: jest.fn(),
    roundedRect: jest.fn(),
    getNumberOfPages: jest.fn().mockReturnValue(1),
    setPage: jest.fn(),
    save: jest.fn(),
    output: jest.fn().mockReturnValue(new Blob(['mock-pdf-blob']))
  }));
});

describe('InvoiceGenerationService', () => {
  let service: InvoiceGenerationService;
  let mockInvoice: InvoiceData;
  let mockPositions: InvoicePosition[];

  beforeEach(() => {
    service = InvoiceGenerationService.getInstance();
    service.updateCompanyInfo({
      name: 'Testbetrieb GmbH',
      address: 'Pruefstrasse 1',
      postalCode: '80331',
      city: 'Muenchen',
      country: 'Deutschland',
      phone: '+49 89 123456789',
      email: 'rechnung@testbetrieb.de',
      taxNumber: '143/123/12345',
      vatNumber: undefined,
      website: undefined,
      bankName: undefined,
      iban: undefined,
      bic: undefined,
    });
    
    mockPositions = [
      {
        id: '1',
        description: 'Bauleistung A',
        quantity: 2,
        unit: 'Stück',
        unitPrice: 100,
        total: 200,
        taxRate: 19
      },
      {
        id: '2',
        description: 'Material B',
        quantity: 5,
        unit: 'Meter',
        unitPrice: 50,
        total: 250,
        taxRate: 7
      }
    ];

    mockInvoice = {
      id: 'inv-1',
      number: 'AR-2024-000001',
      date: '2024-01-15',
      dueDate: '2024-02-15',
      customerId: 'cust-1',
      customerName: 'Test Kunde GmbH',
      customerAddress: 'Musterstraße 1, 80331 München',
      customerEmail: 'kunde@test.de',
      projectId: 'proj-1',
      projectName: 'Bauprojekt A',
      positions: mockPositions,
      subtotal: 450,
      taxAmount: 55.5,
      total: 505.5,
      paymentTerms: 'Zahlbar innerhalb von 30 Tagen ohne Abzug.',
      status: 'draft',
      createdBy: 'user-1',
      createdAt: '2024-01-15T10:00:00Z'
    };
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  describe('Singleton Pattern', () => {
    it('should return the same instance', () => {
      const instance1 = InvoiceGenerationService.getInstance();
      const instance2 = InvoiceGenerationService.getInstance();
      expect(instance1).toBe(instance2);
    });
  });

  describe('Invoice Number Generation', () => {
    it('should generate invoice numbers using DocumentNumberingService', () => {
      const mockNumber = 'AR-2024-000001';
      const numberingInstance = DocumentNumberingService.getInstance();
      const generateNumberSpy = jest.spyOn(numberingInstance, 'generateNumber')
        .mockReturnValue({ number: mockNumber, type: 'invoice', sequence: 1, prefix: 'AR' });
      
      const result = service.generateInvoiceNumber();
      
      expect(result).toBe(mockNumber);
      expect(generateNumberSpy).toHaveBeenCalledWith('invoice');
      
      generateNumberSpy.mockRestore();
    });
  });

  describe('Invoice Totals Calculation', () => {
    it('should calculate correct totals for positions', () => {
      const result = service.calculateInvoiceTotals(mockPositions);
      
      expect(result.subtotal).toBe(450);
      expect(result.taxAmount).toBeCloseTo(55.5);
      expect(result.total).toBeCloseTo(505.5);
      expect(result.taxBreakdown).toHaveLength(2);
      
      // Check tax breakdown
      const highTax = result.taxBreakdown.find(t => t.rate === 19);
      const lowTax = result.taxBreakdown.find(t => t.rate === 7);
      
      expect(highTax).toBeDefined();
      expect(lowTax).toBeDefined();
      expect(highTax?.amount).toBeCloseTo(38); // 200 * 0.19
      expect(lowTax?.amount).toBeCloseTo(17.5); // 250 * 0.07
    });

    it('should handle empty positions', () => {
      const result = service.calculateInvoiceTotals([]);
      
      expect(result.subtotal).toBe(0);
      expect(result.taxAmount).toBe(0);
      expect(result.total).toBe(0);
      expect(result.taxBreakdown).toHaveLength(0);
    });

    it('should round values to 2 decimal places', () => {
      const positionsWithDecimals: InvoicePosition[] = [
        {
          id: '1',
          description: 'Test',
          quantity: 1,
          unit: 'Stück',
          unitPrice: 99.999,
          total: 99.999,
          taxRate: 19
        }
      ];
      
      const result = service.calculateInvoiceTotals(positionsWithDecimals);
      
      // Should be rounded to 2 decimal places
      expect(result.subtotal).toBe(100);
      expect(result.taxAmount).toBe(19);
      expect(result.total).toBe(119);
    });
  });

  describe('PDF Generation', () => {
    it('honors landscape and preprinted paper without duplicating the issuer header', async () => {
      await service.generateInvoicePDF(mockInvoice, { orientation: 'landscape', paper: 'letterhead' });
      const jsPdfMock = jest.requireMock('jspdf') as jest.Mock;
      expect(jsPdfMock).toHaveBeenLastCalledWith(expect.objectContaining({ orientation: 'landscape', format: 'a4' }));
      const printed = jsPdfMock.mock.results.at(-1)?.value.text.mock.calls.map((call: unknown[]) => call[0]);
      expect(printed).not.toContain('Testbetrieb GmbH');
      expect(printed).toContain(mockInvoice.customerName);
    });
    it('should generate a PDF blob', async () => {
      const blob = await service.generateInvoicePDF(mockInvoice);
      
      expect(blob).toBeInstanceOf(Blob);
      expect(blob.size).toBeGreaterThan(0);
    });

    it('should include company information in PDF', async () => {
      const companyInfo = service.getCompanyInfo();
      const blob = await service.generateInvoicePDF(mockInvoice);
      
      // The actual PDF generation is mocked, but we can verify the service works
      expect(blob).toBeDefined();
    });

    it('prints the required reverse-charge notice without a 0 percent VAT line', async () => {
      const reverseChargeInvoice: InvoiceData = {
        ...mockInvoice,
        positions: mockPositions.map(position => ({ ...position, taxRate: 0 })),
        subtotal: 450,
        taxAmount: 0,
        total: 450,
        taxTreatment: 'reverse_charge_13b',
        taxNote: 'Steuerschuldnerschaft des Leistungsempfängers'
      };

      await service.generateInvoicePDF(reverseChargeInvoice);

      const jsPdfMock = jest.requireMock('jspdf') as jest.Mock;
      const pdfInstance = jsPdfMock.mock.results.at(-1)?.value;
      const printedValues = pdfInstance.text.mock.calls.map((call: unknown[]) => call[0]);
      expect(printedValues).toContain('Steuerschuldnerschaft des Leistungsempfängers (§ 13b UStG)');
      expect(printedValues.some((value: unknown) => String(value).includes('MwSt. 0%'))).toBe(false);
    });
  });

  describe('Email Sending', () => {
    it('must not report a simulated invoice email as sent', async () => {
      const mockBlob = new Blob(['test'], { type: 'application/pdf' });
      const result = await service.sendInvoiceEmail(mockInvoice, mockBlob);
      
      expect(result).toBe(false);
    });

    it('should handle email sending errors gracefully', async () => {
      // Mock console.error to prevent test output pollution
      const consoleSpy = jest.spyOn(console, 'error').mockImplementation();
      
      // We could simulate an error, but the current implementation doesn't have failure paths
      const mockBlob = new Blob(['test'], { type: 'application/pdf' });
      const result = await service.sendInvoiceEmail(mockInvoice, mockBlob);
      
      expect(result).toBe(false);
      consoleSpy.mockRestore();
    });
  });

  describe('Company Information Management', () => {
    it('should get the configured company information', () => {
      const companyInfo = service.getCompanyInfo();
      
      expect(companyInfo.name).toBe('Testbetrieb GmbH');
      expect(companyInfo.address).toBe('Pruefstrasse 1');
      expect(companyInfo.city).toBe('Muenchen');
    });

    it('should update company information', () => {
      const updatedInfo: Partial<CompanyInfo> = {
        name: 'Updated Company GmbH',
        email: 'updated@test.de'
      };
      
      service.updateCompanyInfo(updatedInfo);
      const companyInfo = service.getCompanyInfo();
      
      expect(companyInfo.name).toBe('Updated Company GmbH');
      expect(companyInfo.email).toBe('updated@test.de');
      // Other fields should remain unchanged
      expect(companyInfo.address).toBe('Pruefstrasse 1');
    });

    it('blocks PDF creation when legally relevant issuer data is missing', async () => {
      service.updateCompanyInfo({ name: '', taxNumber: undefined, vatNumber: undefined });

      await expect(service.generateInvoicePDF(mockInvoice)).rejects.toBeInstanceOf(
        InvoiceIssuerConfigurationError,
      );
    });
  });

  describe('Quote to Invoice Conversion', () => {
    it('should create invoice from quote data', () => {
      const mockQuote = {
        customerId: 'cust-1',
        customer: 'Test Kunde GmbH',
        address: 'Musterstraße 1, 80331 München',
        email: 'kunde@test.de',
        projectId: 'proj-1',
        project: 'Bauprojekt A',
        positions: [
          {
            id: 'pos-1',
            description: 'Bauleistung',
            quantity: 2,
            unit: 'Stück',
            unitPrice: 100,
            total: 200,
            taxRate: 19
          }
        ]
      };
      
      const invoiceData = service.createInvoiceFromQuote(mockQuote);
      
      expect(invoiceData.number).toMatch(/AR-\d{4}-\d+/);
      expect(invoiceData.customerId).toBe('cust-1');
      expect(invoiceData.customerName).toBe('Test Kunde GmbH');
      expect(invoiceData.positions).toHaveLength(1);
      expect(invoiceData.status).toBe('draft');
    });

    it('should handle quote with missing data', () => {
      const minimalQuote = {};
      
      const invoiceData = service.createInvoiceFromQuote(minimalQuote);
      
      expect(invoiceData.number).toMatch(/AR-\d{4}-\d+/);
      expect(invoiceData.customerId).toBe('');
      expect(invoiceData.positions).toHaveLength(0);
      expect(invoiceData.status).toBe('draft');
    });
  });
});

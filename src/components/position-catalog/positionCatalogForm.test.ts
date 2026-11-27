import { catalogFormPayload, emptyCatalogForm, formFromTemplate, workSheetTextFromCompanyTemplate, type CatalogForm } from './positionCatalogForm';
import type { PositionTemplateRecord } from '@/services/api/fieldServiceApi';

const valid = (): CatalogForm => ({ ...emptyCatalogForm(), code: ' mat-1 ', name: ' Stahl ', description: ' Profil ', unit: ' kg ', unitPrice: '45,50' });
describe('central position catalog form', () => {
  it('requires a conscious selling price and never seeds example prices or costs', () => {
    expect(emptyCatalogForm().unitPrice).toBe(''); expect(emptyCatalogForm().costPrice).toBe('');
    expect(() => catalogFormPayload({ ...valid(), unitPrice: '' })).toThrow();
  });
  it('trims and normalizes decimal amounts while unknown costs stay null', () => {
    expect(catalogFormPayload(valid())).toEqual({ code: 'MAT-1', name: 'Stahl', title: null, description: 'Profil', type: 'material', category: null, unit: 'kg', unitPrice: 45.5, taxRate: 19, costPrice: null, costNote: null });
    expect(catalogFormPayload({ ...valid(), costPrice: '0', costNote: ' Geprüft ' })).toMatchObject({ costPrice: 0, costNote: 'Geprüft' });
  });
  it.each(['-1', '1.00001', '1e2', '1,2,3', 'NaN', '1000000000001'])('rejects invalid cost %s', costPrice => {
    expect(() => catalogFormPayload({ ...valid(), costPrice })).toThrow();
  });
  it('bounds tax and notes and rejects prototype property position types', () => {
    expect(() => catalogFormPayload({ ...valid(), taxRate: '101' })).toThrow();
    expect(() => catalogFormPayload({ ...valid(), taxRate: '19.001' })).toThrow();
    expect(() => catalogFormPayload({ ...valid(), costNote: 'x'.repeat(501) })).toThrow();
    expect(() => catalogFormPayload({ ...valid(), type: 'toString' as CatalogForm['type'] })).toThrow();
  });
  it('preserves four-decimal material prices without premature rounding', () => {
    expect(catalogFormPayload({ ...valid(), unitPrice: '0,5678', costPrice: '0,4567' })).toMatchObject({ unitPrice: 0.5678, costPrice: 0.4567 });
  });
  it('stores an optional customer heading independently of the internal name and multiline description', () => {
    const form = { ...valid(), title: ' Stahlgeländer ', description: ' Zuschnitt nach Zeichnung.\nMontage bauseits. ' };
    expect(catalogFormPayload(form)).toMatchObject({ name: 'Stahl', title: 'Stahlgeländer', description: 'Zuschnitt nach Zeichnung.\nMontage bauseits.' });
    expect(catalogFormPayload({ ...valid(), title: ' '.repeat(5) }).title).toBeNull();
    expect(catalogFormPayload({ ...valid(), title: 'A'.repeat(150), description: 'L'.repeat(4000) })).toMatchObject({ title: 'A'.repeat(150), description: 'L'.repeat(4000) });
    for (const title of ['A'.repeat(151), 'Bad\nheading', 'Bad\u0000heading']) expect(() => catalogFormPayload({ ...valid(), title })).toThrow();
    expect(() => catalogFormPayload({ ...valid(), description: 'L'.repeat(4001) })).toThrow();
  });
  it('keeps existing zero different from unknown costs in the editor', () => {
    const entry: PositionTemplateRecord = { id: '1', code: '1', name: 'Test', description: 'Test', type: 'labor', unit: 'Std.', unitPrice: 0, taxRate: 0, costPrice: 0, active: true, version: 3 };
    expect(formFromTemplate(entry)).toMatchObject({ unitPrice: '0', costPrice: '0', taxRate: '0' });
    expect(formFromTemplate({ ...entry, costPrice: null }).costPrice).toBe('');
    expect(formFromTemplate(entry).title).toBe('');
    expect(formFromTemplate({ ...entry, title: 'Montage' }).title).toBe('Montage');
  });
  it('copies the complete worksheet text and heading without any pricing or costs', () => {
    const entry: PositionTemplateRecord = { id: '1', code: '1', name: 'Internal name', title: 'Montage', description: 'L'.repeat(4000), type: 'labor', unit: 'Std.', unitPrice: 65, costPrice: 35, costNote: 'Private', taxRate: 19, active: true, version: 1 };
    expect(workSheetTextFromCompanyTemplate(entry)).toEqual({ positionTemplateId: '1', title: 'Montage', type: 'labor', description: entry.description, unit: 'Std.' });
    expect(workSheetTextFromCompanyTemplate({ ...entry, title: undefined })).toMatchObject({ title: '' });
    expect(workSheetTextFromCompanyTemplate({ ...entry, description: 'L'.repeat(4001) })).toBeNull();
    expect(workSheetTextFromCompanyTemplate({ ...entry, active: false })).toBeNull();
  });
});

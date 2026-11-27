import { quoteItemFromCompanyTemplate, quotePositionDraftFromCompanyTemplate,calculationPositionFromCompanyTemplate } from './companyTemplateQuoteItem';
import type { PositionTemplateRecord } from '@/services/api/fieldServiceApi';
const template: PositionTemplateRecord = { id: '1', code: 'M1', name: 'Material', description: 'Profil', type: 'material', unit: 'kg', active: true, version: 1, unitPrice: 0.5678, costPrice: 0.4567, costNote: 'Private cost basis' };
it('prepares a separate calculation position from public document text and selling price without copying catalog costs or internal names',()=>{
  const value=calculationPositionFromCompanyTemplate({...template,title:'Profil nach Zeichnung',name:'PRIVATE-CATALOG-NAME',taxRate:19},'p2');
  expect(value).toMatchObject({id:'p2',title:'Profil nach Zeichnung',description:'Profil',quantity:'1',unit:'kg',laborRate:'',costs:{materialCost:'',laborHours:'',explicitUnitPrice:'0.5678'}});
  expect(JSON.stringify(value)).not.toMatch(/Private cost basis|PRIVATE-CATALOG-NAME|costPrice|costNote/);
});
it('keeps missing public headings empty instead of substituting an internal catalog name',()=>{
  const value=calculationPositionFromCompanyTemplate({...template,name:'INTERNAL',taxRate:19},'p2');expect(value?.title).toBe('');expect(value?.description).toBe('Profil');
});
it('refuses mismatched tax, invalid versions, unavailable prices and unsupported calculation lengths',()=>{
  for(const patch of [{taxRate:0},{taxRate:7},{active:false},{unitPrice:undefined},{version:0},{description:''},{unit:'x'.repeat(21)}])expect(calculationPositionFromCompanyTemplate({...template,taxRate:19,...patch},'p2')).toBeNull();
});
it.each([['kg', 'kg'], ['m³', 'm3'], ['Std.', 'h'], ['Stück', 'stk'], ['Gebinde', 'Gebinde'], ['constructor', 'constructor']])('keeps the catalog unit %s as %s and uses selling price, not cost', (input, unit) => {
  const item = quoteItemFromCompanyTemplate({ ...template, unit: input }, 'new-item');
  expect(item).toEqual({ id: 'new-item', type: 'item', description: 'Profil', quantity: 1, unit, unitPrice: 0.5678, total: 0.5678, presetId: '1' });
  expect(item).not.toHaveProperty('costPrice'); expect(item).not.toHaveProperty('costNote');
});
it('fills the active quote form without copying internal costs or changing all-line tax', () => {
  expect(quotePositionDraftFromCompanyTemplate({ ...template, taxRate: 19, category: 'Stahl' }, 19)).toEqual({ title: '', description: 'Profil', unit: 'kg', unitPrice: 0.5678, category: 'Stahl' });
  expect(quotePositionDraftFromCompanyTemplate({ ...template, taxRate: 0 }, 19)).toBeNull();
  expect(quotePositionDraftFromCompanyTemplate(template, 19)).toBeNull();
});
it('copies the explicit customer heading and complete long text without deriving a heading from the catalog name', () => {
  const titled = { ...template, title: ' Stahlgeländer ', description: 'Zuschnitt.\n'.repeat(100), taxRate: 19 };
  expect(quoteItemFromCompanyTemplate(titled, '2')).toMatchObject({ title: 'Stahlgeländer', description: titled.description });
  expect(quotePositionDraftFromCompanyTemplate(titled, 19)).toMatchObject({ title: 'Stahlgeländer', description: titled.description });
  expect(quoteItemFromCompanyTemplate(template, '3')).not.toHaveProperty('title');
});
it('refuses unavailable or unpriced records and preserves explicit zero', () => {
  expect(quoteItemFromCompanyTemplate({ ...template, unitPrice: undefined }, '2')).toBeNull();
  expect(quoteItemFromCompanyTemplate({ ...template, active: false }, '2')).toBeNull();
  expect(quoteItemFromCompanyTemplate({ ...template, unitPrice: NaN }, '2')).toBeNull();
  expect(quoteItemFromCompanyTemplate({ ...template, unitPrice: 0 }, '2')?.unitPrice).toBe(0);
});

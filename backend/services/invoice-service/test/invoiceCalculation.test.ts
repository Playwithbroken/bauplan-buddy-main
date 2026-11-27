import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Prisma } from '@bauplan/database';
import { calculateInvoiceV1, pdfDocumentTotals } from '@bauplan/common';
import { freezeInvoiceCalculation, savedInvoiceCalculation } from '../src/domain/invoiceCalculation';

const line = (quantity = 2, unitPrice = 185.5678, taxRate = 19) => ({ quantity, unitPrice, taxRate });
const fixture = () => {
  const input = [line(), line(1, 100, 7)]; const calculation = calculateInvoiceV1(input)!;
  return { ...calculation, items: input.map((item, index) => ({ ...item, id: `item-${index}` })), calculationSnapshot: freezeInvoiceCalculation(calculation, ['item-0', 'item-1']) };
};
test('V1 freezes exact amounts and item IDs; database row order cannot reorder the document', () => {
  const invoice = fixture(); invoice.items.reverse(); const saved = savedInvoiceCalculation(invoice);
  assert.deepEqual(saved.items.map(item => item.id), ['item-0', 'item-1']);
  assert.equal(saved.calculation!.totalAmount, '548.66'); assert.equal(saved.calculation!.lines[0].unitPrice, '185.5678');
});
test('NULL snapshots leave historical raw totals and row order alone, never guess a version', () => {
  const invoice = { ...fixture(), calculationSnapshot: null, subtotalAmount: '371.1356', taxAmount: '70.515764', totalAmount: '441.651364' };
  assert.equal(savedInvoiceCalculation(invoice).calculation, null);
  assert.equal(invoice.totalAmount, '441.651364');
});
test('missing, duplicate, added or changed item bindings fail closed', () => {
  for (const mutate of [
    (v: ReturnType<typeof fixture>) => { v.items.pop(); },
    (v: ReturnType<typeof fixture>) => { v.items[0].id = 'foreign'; },
    (v: ReturnType<typeof fixture>) => { v.items[0].unitPrice += 0.0001; },
    (v: ReturnType<typeof fixture>) => { v.calculationSnapshot.lines[0].itemId = 'item-1'; },
    (v: ReturnType<typeof fixture>) => { v.calculationSnapshot.lines[0].netAmount = '371.13'; },
    (v: ReturnType<typeof fixture>) => { v.totalAmount = '548.65'; },
    (v: ReturnType<typeof fixture>) => { v.calculationSnapshot.taxBreakdown[0].taxAmount = '8.00'; },
  ]) { const invoice = fixture(); mutate(invoice); assert.throws(() => savedInvoiceCalculation(invoice), /invoice_calculation_snapshot_invalid/); }
  for (const snapshot of [{}, [], { ...fixture().calculationSnapshot, policy: 'unknown' }]) assert.throws(() => savedInvoiceCalculation({ ...fixture(), calculationSnapshot: snapshot }), /invoice_calculation_snapshot_invalid/);
});
test('strict input parsing rejects coercions, excessive precision, unsupported currencies and unsafe totals', () => {
  for (const patch of [{ quantity: true }, { quantity: null }, { unitPrice: '' }, { unitPrice: {} }, { unitPrice: -1 }, { unitPrice: NaN }, { quantity: '1.000000001' }, { unitPrice: '1.00001' }, { taxRate: '19.001' }, { quantity: 1e9, unitPrice: 1e12 }, { unitPrice: '1e999999' }]) assert.equal(calculateInvoiceV1([{ ...line(), ...patch }]), null);
  assert.equal(calculateInvoiceV1([line()], 'USD'), null); assert.equal(calculateInvoiceV1([]), null);
  assert.equal(calculateInvoiceV1(Array.from({ length: 501 }, () => line())), null);
  assert.equal(calculateInvoiceV1([{ quantity: '2.00000000', unitPrice: '185.567800', taxRate: '19.000' }])?.totalAmount, '441.66');
});
test('1,000 independent Prisma Decimal samples match line-net/group-VAT HALF_UP and exact summation', () => {
  let seed = 191026; const next = () => { seed = (1664525 * seed + 1013904223) >>> 0; return seed; };
  for (let sample = 0; sample < 1000; sample++) {
    const rows = Array.from({ length: 1 + next() % 20 }, () => line((1 + next() % 1000000) / 10000, next() % 10000000 / 10000, [0, 7, 19][next() % 3]));
    const groups = new Map<number, Prisma.Decimal>(); let net = new Prisma.Decimal(0), tax = new Prisma.Decimal(0);
    for (const row of rows) { const amount = new Prisma.Decimal(row.quantity).times(row.unitPrice).toDecimalPlaces(2, Prisma.Decimal.ROUND_HALF_UP); net = net.plus(amount); groups.set(row.taxRate, (groups.get(row.taxRate) ?? new Prisma.Decimal(0)).plus(amount)); }
    for (const [rate, base] of groups) tax = tax.plus(base.times(rate).dividedBy(100).toDecimalPlaces(2, Prisma.Decimal.ROUND_HALF_UP));
    const result = calculateInvoiceV1(rows)!;
    assert.deepEqual([result.subtotalAmount, result.taxAmount, result.totalAmount], [net, tax, net.plus(tax)].map(value => value.toFixed(2)), `sample ${sample}`);
  }
});
test('versioned VAT summaries paginate every row and reserve space for the final payment text', () => {
  let page=1; const drawn:Array<{ page:number;y:number;text:string }>=[];
  const pdf={ y:110,font:(_name:string)=>pdf,fontSize:(_size:number)=>pdf,fillColor:(_color:string)=>pdf,heightOfString:()=>12,
    text:(text:string,_x:number,y:number,_options:unknown)=>{ drawn.push({ page,y,text }); return pdf; } };
  const rows:Array<[string,string]>=Array.from({ length:40 },(_,index)=>[`VAT ${index}`,`${index}.00`]); rows.push(['Total','780.00']);
  pdfDocumentTotals(pdf,{ left:0,width:500,bottom:150 } as Parameters<typeof pdfDocumentTotals>[1],rows,'#0f766e',{ nextPage:()=>{ page++;pdf.y=20; },reserveAfter:50 });
  assert(page>2); assert.equal(drawn.length,82); assert(drawn.every(row=>row.y>=20 && row.y+23<=150));
  assert(pdf.y+50<=150); assert.equal(drawn.at(-2)!.text,'Total');
  assert.deepEqual(drawn.filter((_row,index)=>index%2===0).map(row=>row.text),rows.map(row=>row[0]));
});

import { buildCalculationAssistantDraft, createCalculationAssistantPosition } from "./calculationAssistantDraft";
import { parseCalculationAssistantRecovery } from './calculationAssistantRecovery';
const rates = { laborRate: "60", overheadPercent: "10", riskPercent: "5", marginPercent: "12" };
const position = { ...createCalculationAssistantPosition("1"), title: "Geländer", quantity: "3", costs: { materialCost: "1.000,00", laborHours: "5", equipmentCost: "150", subcontractorCost: "250", explicitUnitPrice: "" } };
it('supports independent labor cost rates per position while empty overrides inherit the common rate',()=>{
  const a={...createCalculationAssistantPosition('1'),title:'Helfer',quantity:'2',laborRate:'35',costs:{...createCalculationAssistantPosition('1').costs,laborHours:'1'}};
  const b={...createCalculationAssistantPosition('2'),title:'Meister',laborRate:'65',costs:{...a.costs}};
  const common={laborRate:'60',overheadPercent:'',riskPercent:'',marginPercent:''};const own=buildCalculationAssistantDraft([a,b],common);
  expect(own.errors).toEqual([]);expect(own).toMatchObject({netTotal:135,plannedCostTotal:135,plannedResult:0});expect(own.rows.map(row=>row.recipe.laborRate)).toEqual([35,65]);
  expect(buildCalculationAssistantDraft([a,{...b,laborRate:''}],{...common,laborRate:'75'}).netTotal).toBe(145);
});
it('rejects invalid or missing explicit labor rates without silently falling back to a common positive rate',()=>{
  for(const laborRate of ['0','-1','not-a-rate','1000001']){const draft=buildCalculationAssistantDraft([{...position,laborRate}],rates);expect(draft.errors.length).toBeGreaterThan(0);expect(draft.costBasisComplete).toBe(false);}
});
it('restores old drafts with inherited rates and new per-position rates without trusting injected catalog provenance',()=>{
  const {laborRate:_rate,...old}=position;const value={schemaVersion:1,projectName:'Labor',rates,positions:[old,{...position,laborRate:'37,50',catalogSource:{id:'INJECTED'}}]};const recovered=parseCalculationAssistantRecovery(value)!;
  expect(recovered.positions.map(row=>row.laborRate)).toEqual(['','37,50']);expect(recovered.positions[1]).not.toHaveProperty('catalogSource');
  expect(parseCalculationAssistantRecovery({...value,positions:[{...position,laborRate:60}]})).toBeNull();
});

it("calculates the established independent example and labels markup as markup", () => {
  const draft = buildCalculationAssistantDraft([position], rates);
  expect(draft.errors).toEqual([]);
  expect(draft).toMatchObject({ netTotal: 6597.36, plannedCostTotal: 5890.5, plannedResult: 706.86, costBasisComplete: true });
  expect(draft.rows[0].result.unitPrice).toBe(2199.12);
});
it("does not invent costs or profit for an accepted historical sales price", () => {
  const draft = buildCalculationAssistantDraft([{ ...position, costs: { materialCost: "", laborHours: "", equipmentCost: "", subcontractorCost: "", explicitUnitPrice: "200" } }], rates);
  expect(draft.errors).toEqual([]);
  expect(draft).toMatchObject({ netTotal: 600, costBasisComplete: false, plannedCostTotal: null, plannedResult: null });
});
it.each(["-10", "abc", "1e6", "1,2,3", "Infinity"])("blocks invalid cost %s instead of silently replacing it with zero", value => {
  expect(buildCalculationAssistantDraft([{ ...position, costs: { ...position.costs, materialCost: value } }], rates).errors.length).toBeGreaterThan(0);
});
it("blocks missing quantity, unit, labor rate and percentages outside the supported range", () => {
  const draft = buildCalculationAssistantDraft([{ ...position, quantity: "", unit: "" }], { ...rates, laborRate: "", marginPercent: "501" });
  expect(draft.errors.join(" ")).toMatch(/Menge/);
  expect(draft.errors.join(" ")).toMatch(/Einheit/);
  expect(draft.errors.join(" ")).toMatch(/Lohnkostensatz/);
  expect(draft.plannedResult).toBeNull();
});

it('provides position-specific guidance and identifies an oversized amount as such', () => {
  const missing = { ...position, quantity: '', costs: { ...position.costs, materialCost: 'ungültig' } };
  const oversized = { ...position, id: '2', quantity: '1000000' };
  const draft = buildCalculationAssistantDraft([missing, oversized], rates);
  expect(draft.rows[0].issues.map(issue => issue.field)).toEqual(['quantity', 'materialCost']);
  expect(draft.rows[1].issues).toEqual([{ field: 'costs', text: 'Positionsbetrag überschreitet den unterstützten Wertebereich.' }]);
  expect(draft.errors).toContain('Position 2: Positionsbetrag überschreitet den unterstützten Wertebereich.');
  expect(draft.plannedCostTotal).toBeNull();
});

it('recovers unfinished input but strips approvals, customer IDs, source claims and injected row identities', () => {
  const restored = parseCalculationAssistantRecovery({ schemaVersion: 1, projectName: 'Halle', rates: { ...rates, laborRate: '60,' },
    positions: [{ ...position, id: '__proto__', metadata: { approved: true } }, { ...position, id: '__proto__' }],
    reviewed: true, customerId: 'foreign', references: { '1': { origin: 'central-quote' } }, netTotal: 999 });
  expect(restored).toEqual({ schemaVersion: 1, projectName: 'Halle', rates: { ...rates, laborRate: '60,' },
    positions: [{ ...position, id: '1' }, { ...position, id: '2' }] });
});

it.each([
  null, { schemaVersion: 2 }, { schemaVersion: 1, projectName: 'x', rates, positions: [] },
  { schemaVersion: 1, projectName: 'x', rates, positions: Array(101).fill(position) },
  { schemaVersion: 1, projectName: 'x', rates: { ...rates, laborRate: 60 }, positions: [position] },
  { schemaVersion: 1, projectName: 'x', rates, positions: [{ ...position, description: 'x'.repeat(4001) }] },
  { schemaVersion: 1, projectName: 'x', rates, positions: [{ ...position, costs: { ...position.costs, materialCost: [] } }] },
])('rejects malformed or oversized structured calculation drafts %#', value => {
  expect(parseCalculationAssistantRecovery(value)).toBeNull();
});

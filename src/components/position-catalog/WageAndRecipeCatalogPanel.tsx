import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import { Calculator, Plus, RefreshCw } from 'lucide-react';
import type { RecipeComponentKind, WageGroupCategory } from '../../../backend/common/src/calculationRecipes';
import { useAuth } from '@/contexts/AuthContext';
import {
  calculationCatalogApi,
  type CommercialServiceRecipeRecord,
  type CommercialWageGroupRecord,
  type CreateCommercialServiceRecipeItemInput,
  type ServiceRecipePreviewResult,
} from '@/services/api/calculationCatalogApi';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';

const CATEGORY_LABELS: Record<WageGroupCategory, string> = {
  HELPER: 'Helfer',
  JOURNEYMAN: 'Geselle',
  MASTER: 'Meister',
  WORKSHOP: 'Werkstatt',
  MONTAGE: 'Montage',
  OTHER: 'Sonstige',
};

const formatEur = (value: string | null | undefined) => {
  if (!value) return '–';
  const num = Number(value);
  if (!Number.isFinite(num)) return value;
  return new Intl.NumberFormat('de-DE', { style: 'currency', currency: 'EUR' }).format(num);
};

export function WageAndRecipeCatalogPanel({ active = true }: { active?: boolean } = {}) {
  const { user, hasRole } = useAuth();
  const canManage = hasRole(['ADMIN', 'MANAGER']);
  const identity = `${user?.organizationId}:${user?.id}:${user?.role}`;
  const identityRef = useRef(identity);
  identityRef.current = identity;

  const [wageGroups, setWageGroups] = useState<CommercialWageGroupRecord[]>([]);
  const [recipes, setRecipes] = useState<CommercialServiceRecipeRecord[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  // New wage group form
  const [showWageForm, setShowWageForm] = useState(false);
  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [category, setCategory] = useState<WageGroupCategory>('JOURNEYMAN');
  const [hourlyCostRate, setHourlyCostRate] = useState('34.50');
  const [overheadPercent, setOverheadPercent] = useState('20.00');
  const [hourlySellRate, setHourlySellRate] = useState('68.00');
  const [sourceNote, setSourceNote] = useState('');
  const [saving, setSaving] = useState(false);

  // New recipe form
  const [showRecipeForm, setShowRecipeForm] = useState(false);
  const [recipeCode, setRecipeCode] = useState('');
  const [recipeName, setRecipeName] = useState('');
  const [recipeUnit, setRecipeUnit] = useState('Stk.');
  const [recipeDesc, setRecipeDesc] = useState('');
  const [recipeItems, setRecipeItems] = useState<CreateCommercialServiceRecipeItemInput[]>([
    {
      kind: 'LABOR',
      description: 'Arbeitszeit Montage',
      unit: 'Std.',
      quantity: '1',
      costUnitPrice: '40.00',
      sellUnitPrice: '65.00',
      isOneTimeSetup: false,
    },
  ]);

  // Recipe preview
  const [previewQuantity, setPreviewQuantity] = useState<Record<string, string>>({});
  const [previewResult, setPreviewResult] = useState<Record<string, ServiceRecipePreviewResult>>({});

  const load = useCallback(async () => {
    const startedFor = identityRef.current;
    setLoading(true);
    setError('');
    try {
      const [wg, rec] = await Promise.all([
        calculationCatalogApi.listWageGroups(),
        calculationCatalogApi.listServiceRecipes(),
      ]);
      if (identityRef.current !== startedFor) return;
      setWageGroups(wg);
      setRecipes(rec);
    } catch {
      if (identityRef.current !== startedFor) return;
      setError('Lohngruppen und Leistungsrezepte konnten nicht geladen werden.');
    } finally {
      if (identityRef.current === startedFor) setLoading(false);
    }
  }, []);

  useEffect(() => {
    setWageGroups([]);
    setRecipes([]);
    setPreviewResult({});
    setShowWageForm(false);
    setShowRecipeForm(false);
    setNotice('');
  }, [identity]);

  useEffect(() => {
    if (!active) return;
    void load();
  }, [active, identity, load]);

  const handleCreateWageGroup = async (event: FormEvent) => {
    event.preventDefault();
    if (!canManage || saving) return;
    setSaving(true);
    setError('');
    setNotice('');
    try {
      await calculationCatalogApi.createWageGroup({
        code: code.trim(),
        name: name.trim(),
        category,
        hourlyCostRate: hourlyCostRate.trim(),
        overheadPercent: overheadPercent.trim() || '0',
        hourlySellRate: hourlySellRate.trim(),
        sourceNote: sourceNote.trim() || null,
      });
      setCode('');
      setName('');
      setSourceNote('');
      setShowWageForm(false);
      setNotice('Lohngruppe gespeichert.');
      await load();
    } catch {
      setError('Lohngruppe konnte nicht gespeichert werden.');
    } finally {
      setSaving(false);
    }
  };

  const handleCreateRecipe = async (event: FormEvent) => {
    event.preventDefault();
    if (!canManage || saving) return;
    setSaving(true);
    setError('');
    setNotice('');
    try {
      await calculationCatalogApi.createServiceRecipe({
        code: recipeCode.trim(),
        name: recipeName.trim(),
        description: recipeDesc.trim() || recipeName.trim(),
        unit: recipeUnit.trim(),
        items: recipeItems,
      });
      setRecipeCode('');
      setRecipeName('');
      setRecipeDesc('');
      setShowRecipeForm(false);
      setNotice('Leistungsrezept gespeichert.');
      await load();
    } catch {
      setError('Leistungsrezept konnte nicht gespeichert werden.');
    } finally {
      setSaving(false);
    }
  };

  const handlePreviewRecipe = async (recipeId: string) => {
    const qty = (previewQuantity[recipeId] || '1').trim();
    setError('');
    try {
      const result = await calculationCatalogApi.previewServiceRecipe(recipeId, qty);
      setPreviewResult(current => ({ ...current, [recipeId]: result }));
    } catch {
      setError('Rezeptvorschau konnte nicht berechnet werden.');
    }
  };

  return (
    <section aria-label="Lohngruppen und Leistungsrezepte" className="min-w-0 space-y-4 pt-4 border-t">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3 className="text-base font-semibold">Lohngruppen &amp; Zentrale Leistungsrezepte</h3>
          <p className="text-sm text-muted-foreground">
            Getrennte Arbeitgeber-Selbstkosten, Lohnnebenkosten und Verkaufssätze sowie mehrstufige Leistungsrezepte mit einmaligen Rüst-/Frachtkosten.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button type="button" variant="outline" size="sm" disabled={loading} onClick={() => void load()}>
            <RefreshCw className="mr-1.5 h-4 w-4" aria-hidden="true" />
            Aktualisieren
          </Button>
          {canManage ? (
            <>
              <Button type="button" size="sm" onClick={() => setShowWageForm(v => !v)}>
                <Plus className="mr-1.5 h-4 w-4" aria-hidden="true" />
                Neue Lohngruppe
              </Button>
              <Button type="button" variant="secondary" size="sm" onClick={() => setShowRecipeForm(v => !v)}>
                <Plus className="mr-1.5 h-4 w-4" aria-hidden="true" />
                Neues Leistungsrezept
              </Button>
            </>
          ) : null}
        </div>
      </header>

      {error ? <p role="alert" className="text-sm text-destructive">{error}</p> : null}
      {notice ? <p role="status" className="text-sm text-emerald-700">{notice}</p> : null}

      {showWageForm && canManage ? (
        <Card>
          <CardHeader><CardTitle className="text-sm">Lohngruppe anlegen</CardTitle></CardHeader>
          <CardContent>
            <form onSubmit={e => void handleCreateWageGroup(e)} className="grid gap-3 sm:grid-cols-3">
              <Input placeholder="Code (z. B. LG-GES-01)" value={code} onChange={e => setCode(e.target.value)} required />
              <Input placeholder="Bezeichnung (z. B. Facharbeiter Montage)" value={name} onChange={e => setName(e.target.value)} required />
              <select
                aria-label="Kategorie"
                className="h-9 rounded-md border bg-background px-3 text-sm"
                value={category}
                onChange={e => setCategory(e.target.value as WageGroupCategory)}
              >
                {Object.entries(CATEGORY_LABELS).map(([key, label]) => (
                  <option key={key} value={key}>{label}</option>
                ))}
              </select>
              <Input placeholder="Selbstkosten/Std. (€)" value={hourlyCostRate} onChange={e => setHourlyCostRate(e.target.value)} required />
              <Input placeholder="Lohnnebenkosten (%)" value={overheadPercent} onChange={e => setOverheadPercent(e.target.value)} />
              <Input placeholder="Verkaufssatz/Std. (€)" value={hourlySellRate} onChange={e => setHourlySellRate(e.target.value)} required />
              <Input className="sm:col-span-2" placeholder="Quelle / Tarifstand (optional)" value={sourceNote} onChange={e => setSourceNote(e.target.value)} />
              <div className="flex justify-end gap-2">
                <Button type="button" variant="outline" size="sm" onClick={() => setShowWageForm(false)}>Abbrechen</Button>
                <Button type="submit" size="sm" disabled={saving}>Speichern</Button>
              </div>
            </form>
          </CardContent>
        </Card>
      ) : null}

      {showRecipeForm && canManage ? (
        <Card>
          <CardHeader><CardTitle className="text-sm">Leistungsrezept anlegen</CardTitle></CardHeader>
          <CardContent>
            <form onSubmit={e => void handleCreateRecipe(e)} className="space-y-3">
              <div className="grid gap-3 sm:grid-cols-3">
                <Input placeholder="Rezept-Code (z. B. REZ-01)" value={recipeCode} onChange={e => setRecipeCode(e.target.value)} required />
                <Input placeholder="Rezept-Name" value={recipeName} onChange={e => setRecipeName(e.target.value)} required />
                <Input placeholder="Einheit (z. B. m, Stk.)" value={recipeUnit} onChange={e => setRecipeUnit(e.target.value)} required />
              </div>
              <Input placeholder="Leistungsbeschreibung (optional)" value={recipeDesc} onChange={e => setRecipeDesc(e.target.value)} />
              <div className="space-y-2">
                {recipeItems.map((item, idx) => (
                  <div key={idx} className="grid gap-2 sm:grid-cols-6">
                    <select
                      aria-label={`Komponentenart ${idx + 1}`}
                      className="h-9 rounded-md border bg-background px-2 text-sm"
                      value={item.kind}
                      onChange={e => setRecipeItems(cur => cur.map((r, i) => i === idx ? { ...r, kind: e.target.value as RecipeComponentKind, isOneTimeSetup: e.target.value === 'SETUP_FREIGHT' } : r))}
                    >
                      <option value="LABOR">Lohn</option>
                      <option value="MATERIAL">Material</option>
                      <option value="EQUIPMENT">Gerät</option>
                      <option value="SUBCONTRACTOR">Fremdleistung</option>
                      <option value="SETUP_FREIGHT">Rüst/Fracht (1x)</option>
                    </select>
                    <Input
                      placeholder="Komponente"
                      value={item.description}
                      onChange={e => setRecipeItems(cur => cur.map((r, i) => i === idx ? { ...r, description: e.target.value } : r))}
                      required
                    />
                    <Input
                      placeholder="Menge"
                      value={item.quantity}
                      onChange={e => setRecipeItems(cur => cur.map((r, i) => i === idx ? { ...r, quantity: e.target.value } : r))}
                      required
                    />
                    <Input
                      placeholder="Einheit"
                      value={item.unit}
                      onChange={e => setRecipeItems(cur => cur.map((r, i) => i === idx ? { ...r, unit: e.target.value } : r))}
                      required
                    />
                    <Input
                      placeholder="SK (€)"
                      value={item.costUnitPrice}
                      onChange={e => setRecipeItems(cur => cur.map((r, i) => i === idx ? { ...r, costUnitPrice: e.target.value } : r))}
                      required
                    />
                    <Input
                      placeholder="VK (€)"
                      value={item.sellUnitPrice}
                      onChange={e => setRecipeItems(cur => cur.map((r, i) => i === idx ? { ...r, sellUnitPrice: e.target.value } : r))}
                      required
                    />
                  </div>
                ))}
              </div>
              <div className="flex flex-wrap justify-between gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setRecipeItems(cur => [...cur, { kind: 'MATERIAL', description: 'Material', unit: 'Stk.', quantity: '1', costUnitPrice: '10.00', sellUnitPrice: '15.00', isOneTimeSetup: false }])}
                >
                  + Komponente
                </Button>
                <div className="flex gap-2">
                  <Button type="button" variant="outline" size="sm" onClick={() => setShowRecipeForm(false)}>Abbrechen</Button>
                  <Button type="submit" size="sm" disabled={saving}>Rezept speichern</Button>
                </div>
              </div>
            </form>
          </CardContent>
        </Card>
      ) : null}

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="text-sm">Lohngruppen ({wageGroups.length})</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2">
            {wageGroups.length === 0 ? (
              <p className="text-sm text-muted-foreground">Noch keine zentralen Lohngruppen angelegt.</p>
            ) : (
              wageGroups.map(wg => (
                <div key={wg.id} className="rounded-md border p-3 text-sm space-y-1">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-medium">{wg.code} · {wg.name}</span>
                    <Badge variant="outline">{CATEGORY_LABELS[wg.category]} · v{wg.version}</Badge>
                  </div>
                  <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
                    <span>Selbstkosten: {formatEur(wg.hourlyCostRate)} (+{wg.overheadPercent}% = {formatEur(wg.effectiveHourlyCostRate)})</span>
                    <span>Verkauf: {formatEur(wg.hourlySellRate)}</span>
                    <span>Marge: {formatEur(wg.marginPerHour)}/Std.{wg.marginPercent ? ` (${wg.marginPercent}%)` : ''}</span>
                  </div>
                  {wg.sourceNote ? <p className="text-xs text-muted-foreground">Quelle: {wg.sourceNote}</p> : null}
                </div>
              ))
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-sm">Leistungsrezepte ({recipes.length})</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            {recipes.length === 0 ? (
              <p className="text-sm text-muted-foreground">Noch keine zentralen Leistungsrezepte angelegt.</p>
            ) : (
              recipes.map(recipe => {
                const preview = previewResult[recipe.id];
                return (
                  <div key={recipe.id} className="rounded-md border p-3 text-sm space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-medium">{recipe.code} · {recipe.name}</span>
                      <Badge variant="secondary">{recipe.unit} · v{recipe.version}</Badge>
                    </div>
                    {recipe.unitSummary ? (
                      <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
                        <span>Je {recipe.unit}: SK {formatEur(recipe.unitSummary.unitCostTotal)} / VK {formatEur(recipe.unitSummary.unitSellTotal)}</span>
                        <span>Einmalig Rüst/Fracht: SK {formatEur(recipe.unitSummary.setupCostTotal)} / VK {formatEur(recipe.unitSummary.setupSellTotal)}</span>
                      </div>
                    ) : null}
                    <div className="flex flex-wrap items-center gap-2">
                      <Input
                        aria-label={`Menge für ${recipe.code}`}
                        className="h-8 w-24"
                        value={previewQuantity[recipe.id] ?? '1'}
                        onChange={e => setPreviewQuantity(current => ({ ...current, [recipe.id]: e.target.value }))}
                      />
                      <Button type="button" variant="outline" size="sm" onClick={() => void handlePreviewRecipe(recipe.id)}>
                        <Calculator className="mr-1.5 h-3.5 w-3.5" aria-hidden="true" />
                        Kalkulation prüfen
                      </Button>
                    </div>
                    {preview ? (
                      <div className="rounded bg-muted/50 p-2 text-xs space-y-0.5">
                        <div>
                          Menge {preview.calculation.targetQuantity} {preview.unit}: Netto {formatEur(preview.calculation.totalSellAmount)} · Selbstkosten {formatEur(preview.calculation.totalCostAmount)} · Marge {formatEur(preview.calculation.marginAmount)}
                        </div>
                        <div className="text-muted-foreground">
                          Brutto ({preview.calculation.taxRate}% USt): {formatEur(preview.calculation.grossAmount)}
                        </div>
                      </div>
                    ) : null}
                  </div>
                );
              })
            )}
          </CardContent>
        </Card>
      </div>
    </section>
  );
}

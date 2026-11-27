import { useMemo, useState } from 'react';
import { Box, CheckCircle2, FileUp, RotateCcw, Ruler } from 'lucide-react';
import {
  SAMPLE_3D_MODELS,
  calculationPositionFromConfirmed3dMeasurement,
  checkModel3dRevisionDrift,
  confirm3dMeasurement,
  createProposed3dMeasurement,
  parseModel3dContent,
  type Model3dMeasurementKind,
  type Model3dMeasurementRecord,
  type Model3dScene,
  type Point3D,
} from '@/domain/model3dMeasurement';
import type { CalculationAssistantPosition } from '@/domain/calculationAssistantDraft';
import type { CommercialServiceRecipeRecord } from '@/services/api/calculationCatalogApi';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';

interface Model3dMeasurementDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  serviceRecipes: CommercialServiceRecipeRecord[];
  remainingSlots: number;
  disabled?: boolean;
  allocateId: () => string;
  onAdoptPosition: (position: CalculationAssistantPosition, sourceNote: string) => void;
}

const KIND_LABELS: Record<Model3dMeasurementKind, string> = {
  distance: 'Punkt-zu-Punkt-Strecke (m)',
  height: 'Höhenunterschied ΔZ (m)',
  area: 'Oberfläche / 3D-Fläche (m²)',
  volume: 'Bauteilvolumen (m³)',
};

export function Model3dMeasurementDialog({
  open,
  onOpenChange,
  serviceRecipes,
  remainingSlots,
  disabled = false,
  allocateId,
  onAdoptPosition,
}: Model3dMeasurementDialogProps) {
  const [models, setModels] = useState<Model3dScene[]>(() => SAMPLE_3D_MODELS);
  const [activeModelId, setActiveModelId] = useState<string>(() => SAMPLE_3D_MODELS[0]?.id ?? '');
  const [selectedElementId, setSelectedElementId] = useState<string>(
    () => SAMPLE_3D_MODELS[0]?.elements[0]?.id ?? '',
  );
  const [yawDeg, setYawDeg] = useState<number>(35);
  const [pitchDeg, setPitchDeg] = useState<number>(25);
  const [zoom, setZoom] = useState<number>(1);
  const [sectionZRatio, setSectionZRatio] = useState<number>(100);
  const [measurementKind, setMeasurementKind] = useState<Model3dMeasurementKind>('distance');
  const [customLabel, setCustomLabel] = useState<string>('');
  const [measurements, setMeasurements] = useState<Model3dMeasurementRecord[]>([]);
  const [selectedRecipeId, setSelectedRecipeId] = useState<string>('');

  const activeScene = useMemo(
    () => models.find(entry => entry.id === activeModelId) ?? models[0],
    [models, activeModelId],
  );

  const selectedElement = useMemo(
    () =>
      activeScene?.elements.find(el => el.id === selectedElementId) ??
      activeScene?.elements[0] ??
      null,
    [activeScene, selectedElementId],
  );

  const projectPoint2D = (pt: Point3D): { x: number; y: number } => {
    const bounds = activeScene?.bounds ?? {
      min: { x: 0, y: 0, z: 0 },
      max: { x: 10, y: 10, z: 10 },
    };
    const cx = (bounds.min.x + bounds.max.x) / 2;
    const cy = (bounds.min.y + bounds.max.y) / 2;
    const cz = (bounds.min.z + bounds.max.z) / 2;
    const span = Math.max(
      1,
      bounds.max.x - bounds.min.x,
      bounds.max.y - bounds.min.y,
      bounds.max.z - bounds.min.z,
    );
    const nx = ((pt.x - cx) / span) * 140 * zoom;
    const ny = ((pt.y - cy) / span) * 140 * zoom;
    const nz = ((pt.z - cz) / span) * 140 * zoom;

    const yaw = (yawDeg * Math.PI) / 180;
    const pitch = (pitchDeg * Math.PI) / 180;
    const rx = nx * Math.cos(yaw) - ny * Math.sin(yaw);
    const ry = nx * Math.sin(yaw) + ny * Math.cos(yaw);
    const screenX = 180 + rx;
    const screenY = 120 - (nz * Math.cos(pitch) - ry * Math.sin(pitch));
    return { x: Math.round(screenX * 10) / 10, y: Math.round(screenY * 10) / 10 };
  };

  const maxCutZ = useMemo(() => {
    if (!activeScene) return Infinity;
    const minZ = activeScene.bounds.min.z;
    const maxZ = activeScene.bounds.max.z;
    return minZ + ((maxZ - minZ) * sectionZRatio) / 100;
  }, [activeScene, sectionZRatio]);

  if (!open) {
    return null;
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-5xl max-h-[92vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-xl font-bold">
            <Box className="h-5 w-5" aria-hidden="true" />
            3D-Modell-Viewer &amp; 3D-Mengenmessung (IFC / OBJ / GLTF)
          </DialogTitle>
          <DialogDescription>
            Offene 3D-Modelle drehen, zoomen, schneiden und Bauteile einzeln auswählen. Mengen aus
            3D-Koordinaten werden erst nach menschlicher Bestätigung (Vorschlag → Bestätigt) in die
            Kalkulation übernommen.
          </DialogDescription>
        </DialogHeader>

        {activeScene ? (
          <div className="grid gap-4 lg:grid-cols-5">
            <div className="space-y-3 lg:col-span-3">
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border bg-muted/20 p-2.5 text-xs">
                <div className="flex flex-wrap items-center gap-2">
                  <label className="font-medium">
                    3D-Modell:
                    <select
                      aria-label="3D-Modell auswählen"
                      className="ml-1.5 h-8 rounded border bg-background px-2 text-xs"
                      value={activeScene.id}
                      onChange={event => {
                        const nextId = event.target.value;
                        setActiveModelId(nextId);
                        const nextScene = models.find(m => m.id === nextId);
                        setSelectedElementId(nextScene?.elements[0]?.id ?? '');
                      }}
                    >
                      {models.map(model => (
                        <option key={model.id} value={model.id}>
                          {model.modelName} ({model.format})
                        </option>
                      ))}
                    </select>
                  </label>
                  <Badge variant="outline">Revision: {activeScene.revisionHash}</Badge>
                </div>

                <label className="inline-flex cursor-pointer items-center gap-1.5 rounded border bg-background px-2.5 py-1 font-medium hover:bg-muted/40">
                  <FileUp className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>3D-Datei laden (.ifc/.obj/.gltf)</span>
                  <input
                    type="file"
                    className="sr-only"
                    accept=".ifc,.obj,.gltf,.glb"
                    onChange={async event => {
                      const file = event.target.files?.[0];
                      event.target.value = '';
                      if (!file) return;
                      const text = await file.text();
                      const parsed = parseModel3dContent(file.name, text);
                      setModels(prev => [parsed, ...prev.filter(m => m.id !== parsed.id)]);
                      setActiveModelId(parsed.id);
                      setSelectedElementId(parsed.elements[0]?.id ?? '');
                    }}
                  />
                </label>
              </div>

              <div className="rounded-lg border bg-slate-950 p-3 text-slate-100">
                <div className="mb-2 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-300">
                  <span>
                    Ansicht: Azimut {yawDeg}° · Neigung {pitchDeg}° · Zoom {Math.round(zoom * 100)}%
                    · Schnittebene Z {sectionZRatio}%
                  </span>
                  <Button
                    type="button"
                    size="sm"
                    variant="secondary"
                    className="h-7 px-2 text-xs"
                    onClick={() => {
                      setYawDeg(35);
                      setPitchDeg(25);
                      setZoom(1);
                      setSectionZRatio(100);
                    }}
                  >
                    <RotateCcw className="mr-1 h-3 w-3" aria-hidden="true" />
                    Ansicht zurücksetzen
                  </Button>
                </div>

                <svg
                  role="img"
                  aria-label={`3D-Ansicht ${activeScene.modelName}`}
                  viewBox="0 0 360 240"
                  className="h-60 w-full rounded border border-slate-800 bg-slate-900"
                >
                  {activeScene.elements.map(el => {
                    const isSelected = el.id === selectedElement?.id;
                    const visibleVertices = el.vertices.filter(v => v.z <= maxCutZ + 0.001);
                    if (visibleVertices.length < 2) return null;
                    const projected = visibleVertices.map(projectPoint2D);
                    const polygonPoints = projected.map(p => `${p.x},${p.y}`).join(' ');
                    return (
                      <g
                        key={el.id}
                        className="cursor-pointer"
                        onClick={() => setSelectedElementId(el.id)}
                      >
                        <polygon
                          points={polygonPoints}
                          fill={isSelected ? 'rgba(56, 189, 248, 0.28)' : 'rgba(148, 163, 184, 0.14)'}
                          stroke={isSelected ? '#38bdf8' : '#94a3b8'}
                          strokeWidth={isSelected ? 2.2 : 1.2}
                        />
                        <text
                          x={projected[0].x + 4}
                          y={projected[0].y - 4}
                          fill={isSelected ? '#7dd3fc' : '#cbd5e1'}
                          fontSize="9"
                        >
                          {el.name}
                        </text>
                      </g>
                    );
                  })}
                </svg>

                <div className="mt-3 grid grid-cols-2 gap-3 text-xs sm:grid-cols-4">
                  <label className="space-y-1">
                    <span>Drehen (Azimut)</span>
                    <input
                      type="range"
                      aria-label="Drehen Azimut"
                      min={-180}
                      max={180}
                      value={yawDeg}
                      onChange={e => setYawDeg(Number(e.target.value))}
                      className="w-full"
                    />
                  </label>
                  <label className="space-y-1">
                    <span>Neigung</span>
                    <input
                      type="range"
                      aria-label="Neigung"
                      min={-60}
                      max={80}
                      value={pitchDeg}
                      onChange={e => setPitchDeg(Number(e.target.value))}
                      className="w-full"
                    />
                  </label>
                  <label className="space-y-1">
                    <span>Zoom</span>
                    <input
                      type="range"
                      aria-label="Zoom"
                      min={50}
                      max={200}
                      value={Math.round(zoom * 100)}
                      onChange={e => setZoom(Number(e.target.value) / 100)}
                      className="w-full"
                    />
                  </label>
                  <label className="space-y-1">
                    <span>Schnittebene Z (%)</span>
                    <input
                      type="range"
                      aria-label="Schnittebene Z"
                      min={10}
                      max={100}
                      value={sectionZRatio}
                      onChange={e => setSectionZRatio(Number(e.target.value))}
                      className="w-full"
                    />
                  </label>
                </div>
              </div>

              <div className="space-y-2 rounded-md border bg-card p-3">
                <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                  Bauteile im 3D-Modell ({activeScene.elements.length})
                </p>
                <div className="grid gap-2 sm:grid-cols-2">
                  {activeScene.elements.map(el => {
                    const isSelected = el.id === selectedElement?.id;
                    return (
                      <button
                        key={el.id}
                        type="button"
                        onClick={() => setSelectedElementId(el.id)}
                        className={`rounded-md border p-2 text-left text-xs transition ${
                          isSelected
                            ? 'border-primary bg-primary/10 font-medium'
                            : 'bg-background hover:bg-muted/40'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-1">
                          <span className="truncate">{el.name}</span>
                          <Badge variant="outline" className="text-[10px]">
                            {el.category}
                          </Badge>
                        </div>
                        <p className="mt-1 text-[11px] text-muted-foreground">
                          L {el.lengthMeters} m · H {el.heightMeters} m · A {el.areaSqm} m² · V{' '}
                          {el.volumeCbm} m³
                        </p>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            <div className="space-y-3 lg:col-span-2">
              <div className="space-y-2.5 rounded-md border bg-card p-3">
                <h4 className="flex items-center gap-1.5 text-sm font-semibold">
                  <Ruler className="h-4 w-4" aria-hidden="true" />
                  3D-Mengenmessung aus Modellkoordinaten
                </h4>

                <label className="block text-xs font-medium">
                  Messgröße wählen
                  <select
                    aria-label="3D-Messgröße wählen"
                    className="mt-1 h-9 w-full rounded-md border bg-background px-2 text-xs"
                    value={measurementKind}
                    onChange={event =>
                      setMeasurementKind(event.target.value as Model3dMeasurementKind)
                    }
                  >
                    {(Object.keys(KIND_LABELS) as Model3dMeasurementKind[]).map(kind => (
                      <option key={kind} value={kind}>
                        {KIND_LABELS[kind]}
                      </option>
                    ))}
                  </select>
                </label>

                <Input
                  aria-label="Positionsbezeichnung für 3D-Messwert"
                  value={customLabel}
                  placeholder={
                    selectedElement
                      ? `${selectedElement.name} (${KIND_LABELS[measurementKind]})`
                      : 'Positionsbezeichnung…'
                  }
                  onChange={event => setCustomLabel(event.target.value)}
                />

                <Button
                  type="button"
                  size="sm"
                  className="w-full"
                  disabled={!selectedElement}
                  onClick={() => {
                    if (!selectedElement) return;
                    const next = createProposed3dMeasurement({
                      id: `m3d-${Date.now()}-${measurements.length + 1}`,
                      label: customLabel.trim() || selectedElement.name,
                      kind: measurementKind,
                      scene: activeScene,
                      elementId: selectedElement.id,
                      points: selectedElement.vertices.slice(0, 4),
                    });
                    setMeasurements(prev => [next, ...prev]);
                    setCustomLabel('');
                  }}
                >
                  3D-Messung als Vorschlag erfassen (proposed)
                </Button>
              </div>

              <div className="space-y-2 rounded-md border bg-card p-3">
                <div className="flex items-center justify-between gap-2">
                  <h4 className="text-sm font-semibold">
                    Erfasste 3D-Messwerte ({measurements.length})
                  </h4>
                  <Badge variant="outline">Prüfpflicht: proposed → confirmed</Badge>
                </div>

                {serviceRecipes.length > 0 ? (
                  <label className="block text-xs">
                    Leistungsrezept bei Übernahme (optional):
                    <select
                      aria-label="Rezept für 3D-Messwert"
                      className="mt-1 h-8 w-full rounded border bg-background px-2 text-xs"
                      value={selectedRecipeId}
                      onChange={event => setSelectedRecipeId(event.target.value)}
                    >
                      <option value="">Ohne Rezept übernehmen</option>
                      {serviceRecipes.map(recipe => (
                        <option key={recipe.id} value={recipe.id}>
                          {recipe.code} · {recipe.name} ({recipe.unit})
                        </option>
                      ))}
                    </select>
                  </label>
                ) : null}

                {measurements.length === 0 ? (
                  <p className="text-xs text-muted-foreground">
                    Noch keine 3D-Messung erfasst. Wählen Sie links ein Bauteil und klicken Sie auf
                    „3D-Messung als Vorschlag erfassen“.
                  </p>
                ) : (
                  <ul className="max-h-72 space-y-2 overflow-y-auto pr-1">
                    {measurements.map(item => {
                      const drift = checkModel3dRevisionDrift(
                        item.modelRevisionHash,
                        activeScene.revisionHash,
                      );
                      const chosenRecipe =
                        serviceRecipes.find(r => r.id === selectedRecipeId) ?? null;
                      return (
                        <li
                          key={item.id}
                          className="space-y-1.5 rounded border bg-background p-2.5 text-xs"
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div>
                              <p className="font-medium">{item.label}</p>
                              <p className="text-muted-foreground">
                                Messwert: <strong>{item.quantity}</strong> {item.unit} · Modell:{' '}
                                {item.modelName} ({item.modelRevisionHash})
                              </p>
                            </div>
                            <Badge
                              variant={item.status === 'confirmed' ? 'default' : 'secondary'}
                            >
                              {item.status === 'confirmed' ? 'Bestätigt (confirmed)' : 'Vorschlag (proposed)'}
                            </Badge>
                          </div>

                          {drift.drifted && drift.warning ? (
                            <p
                              role="alert"
                              className="rounded border border-amber-500/40 bg-amber-500/10 p-1.5 text-[11px] text-amber-800 dark:text-amber-300"
                            >
                              {drift.warning}
                            </p>
                          ) : null}

                          <div className="flex flex-wrap justify-end gap-1.5 pt-1">
                            {item.status !== 'confirmed' ? (
                              <Button
                                type="button"
                                size="sm"
                                variant="outline"
                                onClick={() =>
                                  setMeasurements(prev =>
                                    prev.map(entry =>
                                      entry.id === item.id
                                        ? confirm3dMeasurement(
                                            entry,
                                            'Kalkulation',
                                            new Date().toISOString().slice(0, 10),
                                          )
                                        : entry,
                                    ),
                                  )
                                }
                              >
                                <CheckCircle2 className="mr-1 h-3.5 w-3.5" aria-hidden="true" />
                                Messwert bestätigen
                              </Button>
                            ) : null}
                            <Button
                              type="button"
                              size="sm"
                              disabled={
                                disabled ||
                                remainingSlots <= 0 ||
                                item.status !== 'confirmed'
                              }
                              onClick={() => {
                                const pos = calculationPositionFromConfirmed3dMeasurement(
                                  item,
                                  allocateId(),
                                  { recipe: chosenRecipe },
                                );
                                if (!pos) return;
                                onAdoptPosition(
                                  pos,
                                  `3D-Aufmaß ${item.label} (${item.quantity} ${item.unit} · ${item.modelRevisionHash})`,
                                );
                              }}
                            >
                              In Entwurf übernehmen
                            </Button>
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </div>
            </div>
          </div>
        ) : null}
      </DialogContent>
    </Dialog>
  );
}

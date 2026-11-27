import {
  createCalculationAssistantPosition,
  type CalculationAssistantPosition,
} from '@/domain/calculationAssistantDraft';
import { calculationPositionFromServiceRecipe } from '@/components/quote/companyTemplateQuoteItem';
import type { CommercialServiceRecipeRecord } from '@/services/api/calculationCatalogApi';

export type Model3dFormat = 'IFC' | 'OBJ' | 'GLTF';
export type Model3dMeasurementKind = 'distance' | 'height' | 'area' | 'volume';
export type Model3dMeasurementStatus = 'proposed' | 'confirmed';

export interface Point3D {
  x: number;
  y: number;
  z: number;
}

export interface Model3dFace {
  indices: number[];
  elementId?: string;
}

export interface Model3dElement {
  id: string;
  name: string;
  category: string;
  vertices: Point3D[];
  lengthMeters: number;
  heightMeters: number;
  areaSqm: number;
  volumeCbm: number;
}

export interface Model3dScene {
  id: string;
  modelName: string;
  format: Model3dFormat;
  revisionHash: string;
  vertices: Point3D[];
  faces: Model3dFace[];
  elements: Model3dElement[];
  bounds: {
    min: Point3D;
    max: Point3D;
  };
}

export interface Model3dMeasurementRecord {
  id: string;
  label: string;
  kind: Model3dMeasurementKind;
  quantity: number;
  unit: 'm' | 'm2' | 'm3';
  modelName: string;
  modelRevisionHash: string;
  elementId?: string;
  points: Point3D[];
  status: Model3dMeasurementStatus;
  confirmedBy?: string;
  confirmedAt?: string;
}

const round3 = (value: number): number => Math.round(value * 1000) / 1000;
const round2 = (value: number): number => Math.round(value * 100) / 100;

export function computeModel3dRevisionHash(rawContent: string): string {
  let hash = 0x811c9dc5;
  for (let i = 0; i < rawContent.length; i += 1) {
    hash ^= rawContent.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return `rev-${hash.toString(16).padStart(8, '0')}`;
}

export function measure3dDistance(a: Point3D, b: Point3D): number {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const dz = b.z - a.z;
  return round3(Math.sqrt(dx * dx + dy * dy + dz * dz));
}

export function measure3dHeightDelta(a: Point3D, b: Point3D): number {
  return round3(Math.abs(b.z - a.z));
}

export function measure3dPolygonArea(points: Point3D[]): number {
  if (points.length < 3) return 0;
  const origin = points[0];
  let totalArea = 0;
  for (let i = 1; i < points.length - 1; i += 1) {
    const u = {
      x: points[i].x - origin.x,
      y: points[i].y - origin.y,
      z: points[i].z - origin.z,
    };
    const v = {
      x: points[i + 1].x - origin.x,
      y: points[i + 1].y - origin.y,
      z: points[i + 1].z - origin.z,
    };
    const crossX = u.y * v.z - u.z * v.y;
    const crossY = u.z * v.x - u.x * v.z;
    const crossZ = u.x * v.y - u.y * v.x;
    totalArea += 0.5 * Math.sqrt(crossX * crossX + crossY * crossY + crossZ * crossZ);
  }
  return round3(totalArea);
}

export function computeBoundingBox(vertices: Point3D[]): { min: Point3D; max: Point3D } {
  if (vertices.length === 0) {
    return {
      min: { x: 0, y: 0, z: 0 },
      max: { x: 1, y: 1, z: 1 },
    };
  }
  let minX = Infinity;
  let minY = Infinity;
  let minZ = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  let maxZ = -Infinity;
  for (const pt of vertices) {
    if (pt.x < minX) minX = pt.x;
    if (pt.y < minY) minY = pt.y;
    if (pt.z < minZ) minZ = pt.z;
    if (pt.x > maxX) maxX = pt.x;
    if (pt.y > maxY) maxY = pt.y;
    if (pt.z > maxZ) maxZ = pt.z;
  }
  return {
    min: { x: round3(minX), y: round3(minY), z: round3(minZ) },
    max: { x: round3(maxX), y: round3(maxY), z: round3(maxZ) },
  };
}

function buildElementFromBox(
  id: string,
  name: string,
  category: string,
  min: Point3D,
  max: Point3D,
): Model3dElement {
  const dx = Math.max(0.05, Math.abs(max.x - min.x));
  const dy = Math.max(0.05, Math.abs(max.y - min.y));
  const dz = Math.max(0.05, Math.abs(max.z - min.z));
  const vertices: Point3D[] = [
    { x: min.x, y: min.y, z: min.z },
    { x: max.x, y: min.y, z: min.z },
    { x: max.x, y: max.y, z: min.z },
    { x: min.x, y: max.y, z: min.z },
    { x: min.x, y: min.y, z: max.z },
    { x: max.x, y: min.y, z: max.z },
    { x: max.x, y: max.y, z: max.z },
    { x: min.x, y: max.y, z: max.z },
  ];
  return {
    id,
    name,
    category,
    vertices,
    lengthMeters: round3(Math.max(dx, dy)),
    heightMeters: round3(dz),
    areaSqm: round3(2 * (dx * dy + dx * dz + dy * dz)),
    volumeCbm: round3(dx * dy * dz),
  };
}

export function parseModel3dContent(fileName: string, rawContent: string): Model3dScene {
  const lower = fileName.trim().toLowerCase();
  const revisionHash = computeModel3dRevisionHash(rawContent);

  if (lower.endsWith('.obj') || rawContent.includes('\nv ')) {
    const vertices: Point3D[] = [];
    const faces: Model3dFace[] = [];
    const elementGroups = new Map<string, Point3D[]>();
    let currentGroup = 'Hauptbauteil';

    for (const rawLine of rawContent.split(/\r?\n/)) {
      const line = rawLine.trim();
      if (!line || line.startsWith('#')) continue;
      if (line.startsWith('o ') || line.startsWith('g ')) {
        currentGroup = line.slice(2).trim() || currentGroup;
      } else if (line.startsWith('v ')) {
        const parts = line.split(/\s+/).slice(1).map(Number);
        if (parts.length >= 3 && parts.every(Number.isFinite)) {
          const pt = { x: round3(parts[0]), y: round3(parts[1]), z: round3(parts[2]) };
          vertices.push(pt);
          const groupPts = elementGroups.get(currentGroup) ?? [];
          groupPts.push(pt);
          elementGroups.set(currentGroup, groupPts);
        }
      } else if (line.startsWith('f ')) {
        const indices = line
          .split(/\s+/)
          .slice(1)
          .map(token => Number.parseInt(token.split('/')[0], 10) - 1)
          .filter(idx => Number.isInteger(idx) && idx >= 0);
        if (indices.length >= 3) {
          faces.push({ indices, elementId: currentGroup });
        }
      }
    }

    const elements: Model3dElement[] = [];
    let index = 1;
    for (const [groupName, pts] of elementGroups.entries()) {
      const box = computeBoundingBox(pts);
      elements.push(
        buildElementFromBox(`el-${index}`, groupName, 'OBJ-Bauteil', box.min, box.max),
      );
      index += 1;
    }

    return {
      id: `scene-${revisionHash}`,
      modelName: fileName,
      format: 'OBJ',
      revisionHash,
      vertices,
      faces,
      elements,
      bounds: computeBoundingBox(vertices),
    };
  }

  if (lower.endsWith('.gltf') || lower.endsWith('.glb') || rawContent.trim().startsWith('{')) {
    const vertices: Point3D[] = [];
    const elements: Model3dElement[] = [];
    try {
      const parsed = JSON.parse(rawContent) as {
        nodes?: Array<{ name?: string; translation?: number[]; scale?: number[] }>;
        accessors?: Array<{ min?: number[]; max?: number[] }>;
      };
      const accessors = Array.isArray(parsed.accessors) ? parsed.accessors : [];
      accessors.forEach((acc, idx) => {
        if (Array.isArray(acc.min) && Array.isArray(acc.max) && acc.min.length >= 3 && acc.max.length >= 3) {
          const min = { x: Number(acc.min[0]) || 0, y: Number(acc.min[1]) || 0, z: Number(acc.min[2]) || 0 };
          const max = { x: Number(acc.max[0]) || 1, y: Number(acc.max[1]) || 1, z: Number(acc.max[2]) || 1 };
          const nodeName = parsed.nodes?.[idx]?.name || `GLTF-Knoten ${idx + 1}`;
          const el = buildElementFromBox(`gltf-${idx + 1}`, nodeName, 'GLTF-Mesh', min, max);
          elements.push(el);
          vertices.push(...el.vertices);
        }
      });
    } catch {
      // Fallback if JSON is partial
    }
    if (elements.length === 0) {
      const fallback = buildElementFromBox(
        'gltf-1',
        'GLTF-Hauptkörper',
        'GLTF-Mesh',
        { x: 0, y: 0, z: 0 },
        { x: 6, y: 4, z: 3 },
      );
      elements.push(fallback);
      vertices.push(...fallback.vertices);
    }
    return {
      id: `scene-${revisionHash}`,
      modelName: fileName,
      format: 'GLTF',
      revisionHash,
      vertices,
      faces: [],
      elements,
      bounds: computeBoundingBox(vertices),
    };
  }

  // Default: IFC STEP parser
  const vertices: Point3D[] = [];
  const elements: Model3dElement[] = [];
  const pointRegex = /IFCCARTESIANPOINT\(\(\s*([-\d.E+]+)\s*,\s*([-\d.E+]+)\s*,\s*([-\d.E+]+)\s*\)\)/gi;
  let match: RegExpExecArray | null = pointRegex.exec(rawContent);
  while (match) {
    const x = Number.parseFloat(match[1]);
    const y = Number.parseFloat(match[2]);
    const z = Number.parseFloat(match[3]);
    if (Number.isFinite(x) && Number.isFinite(y) && Number.isFinite(z)) {
      vertices.push({ x: round3(x), y: round3(y), z: round3(z) });
    }
    match = pointRegex.exec(rawContent);
  }

  const entityRegex = /#(1\d*|\d+)\s*=\s*(IFCBEAM|IFCCOLUMN|IFCSLAB|IFCWALL|IFCSTAIR|IFCBUILDINGELEMENTPROXY)\s*\(\s*'[^']*'\s*,\s*[^,]*,\s*'([^']+)'/gi;
  let entityMatch: RegExpExecArray | null = entityRegex.exec(rawContent);
  let idx = 0;
  while (entityMatch) {
    const category = entityMatch[2].toUpperCase();
    const name = entityMatch[3].trim();
    const baseOffset = idx * 4;
    const min = vertices[baseOffset] ?? { x: idx * 5, y: 0, z: 0 };
    const max = vertices[baseOffset + 1] ?? { x: idx * 5 + 4.5, y: 0.4, z: 3.6 };
    const el = buildElementFromBox(`ifc-${idx + 1}`, name, category, min, max);
    elements.push(el);
    idx += 1;
    entityMatch = entityRegex.exec(rawContent);
  }

  if (elements.length === 0) {
    const box = computeBoundingBox(vertices);
    const el = buildElementFromBox('ifc-1', 'IFC-Bauteilkörper', 'IFCBUILDINGELEMENT', box.min, box.max);
    elements.push(el);
    if (vertices.length === 0) {
      vertices.push(...el.vertices);
    }
  }

  return {
    id: `scene-${revisionHash}`,
    modelName: fileName,
    format: 'IFC',
    revisionHash,
    vertices,
    faces: [],
    elements,
    bounds: computeBoundingBox(vertices),
  };
}

export const SAMPLE_3D_MODELS: Model3dScene[] = [
  parseModel3dContent(
    'Stahlhalle-Achse-A-D.ifc',
    [
      'ISO-10303-21;',
      "IFCCARTESIANPOINT((0.0,0.0,0.0));",
      "IFCCARTESIANPOINT((24.0,0.35,6.8));",
      "IFCCARTESIANPOINT((0.0,12.0,0.0));",
      "IFCCARTESIANPOINT((24.0,12.35,6.8));",
      "IFCCARTESIANPOINT((0.0,0.0,6.8));",
      "IFCCARTESIANPOINT((24.0,12.0,7.4));",
      "#101=IFCCOLUMN('1a',#1,'Stuetzenreihe Achse A (HEA 240)');",
      "#102=IFCBEAM('2b',#1,'Dachtraeger Achse B-C (IPE 360)');",
      "#103=IFCSLAB('3c',#1,'Bodenplatte Hallenfeld Nord C25/30');",
    ].join('\n'),
  ),
  parseModel3dContent(
    'Treppenturm-Suedhang.obj',
    [
      '# OBJ Fluchttreppenturm Stahl verzinkt',
      'o Treppenwangen_HEA180',
      'v 0 0 0',
      'v 4.2 0.3 0',
      'v 4.2 1.4 9.6',
      'v 0 1.4 9.6',
      'f 1 2 3 4',
      'o Podestbuehne_Gitterrost',
      'v 0 0 4.8',
      'v 3.2 0 4.8',
      'v 3.2 2.5 5.0',
      'v 0 2.5 5.0',
      'f 5 6 7 8',
    ].join('\n'),
  ),
];

export function createProposed3dMeasurement(params: {
  id: string;
  label: string;
  kind: Model3dMeasurementKind;
  scene: Model3dScene;
  elementId?: string;
  points?: Point3D[];
}): Model3dMeasurementRecord {
  const points = params.points ?? [];
  const element = params.elementId
    ? params.scene.elements.find(entry => entry.id === params.elementId)
    : undefined;

  let quantity = 0;
  let unit: 'm' | 'm2' | 'm3' = 'm';

  if (params.kind === 'distance') {
    unit = 'm';
    if (points.length >= 2) {
      quantity = measure3dDistance(points[0], points[1]);
    } else if (element) {
      quantity = element.lengthMeters;
    }
  } else if (params.kind === 'height') {
    unit = 'm';
    if (points.length >= 2) {
      quantity = measure3dHeightDelta(points[0], points[1]);
    } else if (element) {
      quantity = element.heightMeters;
    }
  } else if (params.kind === 'area') {
    unit = 'm2';
    if (points.length >= 3) {
      quantity = measure3dPolygonArea(points);
    } else if (element) {
      quantity = element.areaSqm;
    }
  } else {
    unit = 'm3';
    if (element) {
      quantity = element.volumeCbm;
    } else if (points.length >= 2) {
      const box = computeBoundingBox(points);
      quantity = round3(
        Math.max(0.01, box.max.x - box.min.x) *
          Math.max(0.01, box.max.y - box.min.y) *
          Math.max(0.01, box.max.z - box.min.z),
      );
    }
  }

  return {
    id: params.id,
    label: params.label.trim() || `${element?.name ?? '3D-Messung'} (${params.kind})`,
    kind: params.kind,
    quantity: round2(Math.max(0.01, quantity)),
    unit,
    modelName: params.scene.modelName,
    modelRevisionHash: params.scene.revisionHash,
    elementId: element?.id,
    points,
    status: 'proposed',
  };
}

export function confirm3dMeasurement(
  record: Model3dMeasurementRecord,
  confirmedBy: string,
  confirmedAt: string,
): Model3dMeasurementRecord {
  return {
    ...record,
    status: 'confirmed',
    confirmedBy: confirmedBy.trim() || 'Kalkulation',
    confirmedAt,
  };
}

export function checkModel3dRevisionDrift(
  measurementRevisionHash: string,
  activeSceneRevisionHash: string,
): { drifted: boolean; warning: string | null } {
  if (measurementRevisionHash === activeSceneRevisionHash) {
    return { drifted: false, warning: null };
  }
  return {
    drifted: true,
    warning: `Revisionsabweichung zwischen 3D-Messung (${measurementRevisionHash}) und aktivem 3D-Modell (${activeSceneRevisionHash}). Bitte Messwert vor Angebotsfreigabe neu bestätigen.`,
  };
}

export function calculationPositionFromConfirmed3dMeasurement(
  measurement: Model3dMeasurementRecord,
  positionId: string,
  options?: { recipe?: CommercialServiceRecipeRecord | null },
): CalculationAssistantPosition | null {
  if (measurement.status !== 'confirmed') {
    return null;
  }
  const qty = Math.max(0.01, round2(measurement.quantity));
  const quantityStr = String(qty);
  const fullTitle = `${measurement.label} · 3D-Aufmaß`.slice(0, 200);
  const fullDescription = `${measurement.label} · 3D-Aufmaß (${measurement.modelName} · ${measurement.modelRevisionHash})`;
  const recipe = options?.recipe ?? null;
  if (recipe) {
    const fromRecipe = calculationPositionFromServiceRecipe(recipe, positionId);
    if (!fromRecipe) return null;
    return {
      ...fromRecipe,
      title: fullTitle,
      description: fullDescription,
      quantity: quantityStr,
      unit: measurement.unit,
    };
  }
  return {
    ...createCalculationAssistantPosition(positionId),
    title: fullTitle,
    description: fullDescription,
    quantity: quantityStr,
    unit: measurement.unit,
  };
}

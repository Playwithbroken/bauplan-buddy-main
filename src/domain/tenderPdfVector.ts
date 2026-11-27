import type { TenderPlanPoint } from "@/domain/tenderPlanGeometry";

export type TenderPdfVectorOperatorCodes = {
  save: number;
  restore: number;
  transform: number;
  constructPath: number;
  strokeOperations: number[];
};

export type TenderPdfVectorPathCandidate = {
  id: string;
  kind: "length" | "area";
  points: TenderPlanPoint[];
  pixelLength: number;
  pixelArea?: number;
  segmentCount: number;
};

export type TenderPdfVectorSymbolCandidate = {
  id: string;
  count: number;
  points: TenderPlanPoint[];
  sourceCandidateIds: string[];
  pixelArea: number;
};

type Matrix = [number, number, number, number, number, number];

const MAX_OPERATORS = 100_000;
const MAX_PATH_VALUES = 20_000;
const MAX_CANDIDATES = 500;
const MIN_PATH_LENGTH = 8;
const MIN_PATH_AREA = 64;

function multiplyMatrices(left: Matrix, right: Matrix): Matrix {
  return [
    left[0] * right[0] + left[2] * right[1],
    left[1] * right[0] + left[3] * right[1],
    left[0] * right[2] + left[2] * right[3],
    left[1] * right[2] + left[3] * right[3],
    left[0] * right[4] + left[2] * right[5] + left[4],
    left[1] * right[4] + left[3] * right[5] + left[5],
  ];
}

function transformPoint(matrix: Matrix, x: number, y: number) {
  return {
    x: matrix[0] * x + matrix[2] * y + matrix[4],
    y: matrix[1] * x + matrix[3] * y + matrix[5],
  };
}

function pathLength(points: TenderPlanPoint[]) {
  return points.slice(1).reduce((sum, point, index) => {
    const previous = points[index];
    return sum + Math.hypot(point.x - previous.x, point.y - previous.y);
  }, 0);
}

function polygonArea(points: TenderPlanPoint[]) {
  const doubledArea = points.reduce((sum, point, index) => {
    const next = points[(index + 1) % points.length];
    return sum + point.x * next.y - next.x * point.y;
  }, 0);
  return Math.abs(doubledArea) / 2;
}

function polygonCentroid(points: TenderPlanPoint[]) {
  return {
    x: points.reduce((sum, point) => sum + point.x, 0) / points.length,
    y: points.reduce((sum, point) => sum + point.y, 0) / points.length,
  };
}

function normalizeClosedPolygonPoints(points: TenderPlanPoint[]) {
  if (points.length < 4) return points;
  const first = points[0];
  const last = points[points.length - 1];
  return Math.hypot(last.x - first.x, last.y - first.y) <= 0.01
    ? points.slice(0, -1)
    : points;
}

function canonicalShapeSignature(points: TenderPlanPoint[]) {
  const normalizedPoints = normalizeClosedPolygonPoints(points);
  if (normalizedPoints.length < 3) return "";
  const quantize = (value: number) => Math.round(value * 2) / 2;
  const variants: string[] = [];

  [normalizedPoints, [...normalizedPoints].reverse()].forEach((direction) => {
    direction.forEach((_, startIndex) => {
      const ordered = [
        ...direction.slice(startIndex),
        ...direction.slice(0, startIndex),
      ];
      const origin = ordered[0];
      const firstEdgeX = ordered[1].x - origin.x;
      const firstEdgeY = ordered[1].y - origin.y;
      const firstEdgeLength = Math.hypot(firstEdgeX, firstEdgeY);
      if (!Number.isFinite(firstEdgeLength) || firstEdgeLength < 0.5) return;
      const cosine = firstEdgeX / firstEdgeLength;
      const sine = firstEdgeY / firstEdgeLength;
      variants.push(
        ordered
          .map((point) => {
            const relativeX = point.x - origin.x;
            const relativeY = point.y - origin.y;
            const normalizedX = quantize(relativeX * cosine + relativeY * sine);
            const normalizedY = quantize(
              -relativeX * sine + relativeY * cosine,
            );
            return `${normalizedX}:${normalizedY}`;
          })
          .join("|"),
      );
    });
  });

  return variants.sort()[0] ?? "";
}

function stableSignatureHash(value: string) {
  let hash = 2166136261;
  for (let index = 0; index < value.length; index += 1) {
    hash ^= value.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0).toString(16).padStart(8, "0");
}

function candidateKey(points: TenderPlanPoint[]) {
  const serialize = (values: TenderPlanPoint[]) =>
    values
      .map((point) => `${point.x.toFixed(1)}:${point.y.toFixed(1)}`)
      .join("|");
  const forward = serialize(points);
  const reverse = serialize([...points].reverse());
  return forward < reverse ? forward : reverse;
}

function asFiniteMatrix(value: unknown): Matrix | null {
  if (!Array.isArray(value) || value.length < 6) return null;
  const values = value.slice(0, 6).map(Number);
  return values.every(Number.isFinite) ? (values as Matrix) : null;
}

function getPathData(args: unknown): ArrayLike<number> | null {
  if (!Array.isArray(args) || !Array.isArray(args[1])) return null;
  const data = args[1][0];
  if (!data || typeof data !== "object" || !("length" in data)) return null;
  return data as ArrayLike<number>;
}

export function extractTenderPdfVectorPaths(input: {
  fnArray: ArrayLike<number>;
  argsArray: unknown[];
  viewportTransform: number[];
  codes: TenderPdfVectorOperatorCodes;
  kind?: "length" | "area";
}): TenderPdfVectorPathCandidate[] {
  const viewport = asFiniteMatrix(input.viewportTransform);
  if (!viewport) return [];

  const operatorCount = Math.min(input.fnArray.length, input.argsArray.length);
  if (operatorCount > MAX_OPERATORS) return [];

  const strokeOperations = new Set(input.codes.strokeOperations);
  const requestedKind = input.kind ?? "length";
  const stack: Matrix[] = [];
  let matrix = viewport;
  const candidates: TenderPdfVectorPathCandidate[] = [];
  const seen = new Set<string>();

  for (
    let operatorIndex = 0;
    operatorIndex < operatorCount;
    operatorIndex += 1
  ) {
    const operator = Number(input.fnArray[operatorIndex]);
    const args = input.argsArray[operatorIndex];

    if (operator === input.codes.save) {
      stack.push([...matrix] as Matrix);
      continue;
    }
    if (operator === input.codes.restore) {
      matrix = stack.pop() ?? viewport;
      continue;
    }
    if (operator === input.codes.transform) {
      const transform = asFiniteMatrix(args);
      if (transform) matrix = multiplyMatrices(matrix, transform);
      continue;
    }
    if (operator !== input.codes.constructPath || !Array.isArray(args)) {
      continue;
    }

    const paintOperation = Number(args[0]);
    const data = getPathData(args);
    if (
      !strokeOperations.has(paintOperation) ||
      !data ||
      data.length > MAX_PATH_VALUES
    ) {
      continue;
    }

    let cursor = 0;
    let subpathIndex = 0;
    let points: TenderPlanPoint[] = [];
    let containsCurve = false;
    let closed = false;

    const flush = () => {
      const validLengthPath =
        requestedKind === "length" && !closed && points.length >= 2;
      const validAreaPath =
        requestedKind === "area" && closed && points.length >= 3;
      if (!containsCurve && (validLengthPath || validAreaPath)) {
        const length = pathLength(closed ? [...points, points[0]] : points);
        const area = closed ? polygonArea(points) : undefined;
        const key = `${requestedKind}:${candidateKey(points)}`;
        if (
          Number.isFinite(length) &&
          length >= MIN_PATH_LENGTH &&
          (requestedKind === "length" ||
            (typeof area === "number" && area >= MIN_PATH_AREA)) &&
          !seen.has(key)
        ) {
          seen.add(key);
          candidates.push({
            id: `vector-path-${operatorIndex}-${subpathIndex}`,
            kind: requestedKind,
            points,
            pixelLength: length,
            pixelArea: area,
            segmentCount: closed ? points.length : points.length - 1,
          });
        }
      }
      subpathIndex += 1;
      points = [];
      containsCurve = false;
      closed = false;
    };

    while (cursor < data.length && candidates.length < MAX_CANDIDATES) {
      const drawOperator = Number(data[cursor++]);
      if (drawOperator === 0 || drawOperator === 1) {
        const x = Number(data[cursor++]);
        const y = Number(data[cursor++]);
        if (!Number.isFinite(x) || !Number.isFinite(y)) {
          points = [];
          containsCurve = true;
          continue;
        }
        if (drawOperator === 0 && points.length) flush();
        points.push(transformPoint(matrix, x, y));
        continue;
      }
      if (drawOperator === 2) {
        cursor += 6;
        containsCurve = true;
        continue;
      }
      if (drawOperator === 3) {
        cursor += 4;
        containsCurve = true;
        continue;
      }
      if (drawOperator === 4) {
        closed = true;
        continue;
      }
      break;
    }
    flush();
    if (candidates.length >= MAX_CANDIDATES) break;
  }

  return candidates.sort((left, right) =>
    requestedKind === "area"
      ? (right.pixelArea ?? 0) - (left.pixelArea ?? 0)
      : right.pixelLength - left.pixelLength,
  );
}

export function snapTenderPlanPointToVectorEndpoint(
  point: TenderPlanPoint,
  candidates: TenderPdfVectorPathCandidate[],
  maxDistance = 12,
) {
  if (
    !Number.isFinite(point.x) ||
    !Number.isFinite(point.y) ||
    !Number.isFinite(maxDistance) ||
    maxDistance <= 0
  ) {
    return point;
  }

  let nearest: TenderPlanPoint | null = null;
  let nearestDistance = maxDistance;
  candidates.forEach((candidate) => {
    candidate.points.forEach((candidatePoint) => {
      const distance = Math.hypot(
        candidatePoint.x - point.x,
        candidatePoint.y - point.y,
      );
      if (distance <= nearestDistance) {
        nearest = candidatePoint;
        nearestDistance = distance;
      }
    });
  });

  return nearest ? { ...nearest } : point;
}

export function groupTenderPdfVectorSymbols(
  candidates: TenderPdfVectorPathCandidate[],
): TenderPdfVectorSymbolCandidate[] {
  const groups = new Map<string, TenderPdfVectorPathCandidate[]>();
  candidates.forEach((candidate) => {
    if (candidate.kind !== "area" || candidate.points.length < 3) return;
    const signature = canonicalShapeSignature(candidate.points);
    if (!signature) return;
    groups.set(signature, [...(groups.get(signature) ?? []), candidate]);
  });

  return [...groups.entries()]
    .filter(([, matches]) => matches.length >= 2)
    .map(([signature, matches]) => ({
      id: `vector-symbol-${stableSignatureHash(signature)}`,
      count: matches.length,
      points: matches.map((candidate) =>
        polygonCentroid(normalizeClosedPolygonPoints(candidate.points)),
      ),
      sourceCandidateIds: matches.map((candidate) => candidate.id),
      pixelArea: matches[0].pixelArea ?? 0,
    }))
    .sort(
      (left, right) =>
        right.count - left.count || right.pixelArea - left.pixelArea,
    )
    .slice(0, 20);
}

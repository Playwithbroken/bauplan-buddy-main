export type TenderPlanPoint = {
  x: number;
  y: number;
};

export type TenderPlanWorkArea = {
  x: number;
  y: number;
  width: number;
  height: number;
};

export type TenderPlanCalibration = {
  referencePixelLength: number;
  referenceLengthMeters: number;
  pixelsPerMeter: number;
};

function assertFinitePoint(point: TenderPlanPoint) {
  if (!Number.isFinite(point.x) || !Number.isFinite(point.y)) {
    throw new Error("Der Messpunkt enthaelt ungueltige Koordinaten.");
  }
}

function pointDistance(left: TenderPlanPoint, right: TenderPlanPoint) {
  assertFinitePoint(left);
  assertFinitePoint(right);
  return Math.hypot(right.x - left.x, right.y - left.y);
}

function assertCalibration(calibration: TenderPlanCalibration) {
  if (
    !Number.isFinite(calibration.pixelsPerMeter) ||
    calibration.pixelsPerMeter <= 0
  ) {
    throw new Error("Der Plan ist nicht gueltig kalibriert.");
  }
}

export function normalizeTenderPlanMeasurement(value: number) {
  if (!Number.isFinite(value) || value < 0) {
    throw new Error("Der Planmesswert muss eine gueltige positive Zahl sein.");
  }
  return Math.round((value + Number.EPSILON) * 1000) / 1000;
}

export function createTenderPlanWorkArea(
  points: TenderPlanPoint[],
  pageWidth: number,
  pageHeight: number,
  padding = 40,
): TenderPlanWorkArea | undefined {
  if (!Number.isFinite(pageWidth) || pageWidth <= 0) return undefined;
  if (!Number.isFinite(pageHeight) || pageHeight <= 0) return undefined;
  const validPoints = points.filter((point) => {
    try {
      assertFinitePoint(point);
      return true;
    } catch {
      return false;
    }
  });
  if (!validPoints.length) return undefined;

  const minX = Math.min(...validPoints.map((point) => point.x));
  const maxX = Math.max(...validPoints.map((point) => point.x));
  const minY = Math.min(...validPoints.map((point) => point.y));
  const maxY = Math.max(...validPoints.map((point) => point.y));
  const safePadding = Number.isFinite(padding) && padding > 0 ? padding : 0;
  const x = Math.max(0, minX - safePadding);
  const y = Math.max(0, minY - safePadding);
  const right = Math.min(pageWidth, maxX + safePadding);
  const bottom = Math.min(pageHeight, maxY + safePadding);

  return {
    x: normalizeTenderPlanMeasurement(x),
    y: normalizeTenderPlanMeasurement(y),
    width: normalizeTenderPlanMeasurement(Math.max(1, right - x)),
    height: normalizeTenderPlanMeasurement(Math.max(1, bottom - y)),
  };
}

export function createTenderPlanCalibration(
  start: TenderPlanPoint,
  end: TenderPlanPoint,
  referenceLengthMeters: number,
): TenderPlanCalibration {
  const referencePixelLength = pointDistance(start, end);
  if (referencePixelLength <= 0) {
    throw new Error(
      "Die Kalibrierstrecke muss zwei verschiedene Punkte haben.",
    );
  }
  if (!Number.isFinite(referenceLengthMeters) || referenceLengthMeters <= 0) {
    throw new Error("Die bekannte Referenzlaenge muss groesser als null sein.");
  }

  return {
    referencePixelLength,
    referenceLengthMeters,
    pixelsPerMeter: referencePixelLength / referenceLengthMeters,
  };
}

export function measureTenderPlanPolyline(
  points: TenderPlanPoint[],
  calibration: TenderPlanCalibration,
) {
  assertCalibration(calibration);
  if (points.length < 2) {
    throw new Error("Eine Laengenmessung braucht mindestens zwei Punkte.");
  }

  const pixelLength = points
    .slice(1)
    .reduce(
      (sum, point, index) => sum + pointDistance(points[index], point),
      0,
    );
  return pixelLength / calibration.pixelsPerMeter;
}

function orientation(
  first: TenderPlanPoint,
  second: TenderPlanPoint,
  third: TenderPlanPoint,
) {
  const value =
    (second.y - first.y) * (third.x - second.x) -
    (second.x - first.x) * (third.y - second.y);
  if (Math.abs(value) < Number.EPSILON) return 0;
  return value > 0 ? 1 : 2;
}

function segmentsIntersect(
  firstStart: TenderPlanPoint,
  firstEnd: TenderPlanPoint,
  secondStart: TenderPlanPoint,
  secondEnd: TenderPlanPoint,
) {
  return (
    orientation(firstStart, firstEnd, secondStart) !==
      orientation(firstStart, firstEnd, secondEnd) &&
    orientation(secondStart, secondEnd, firstStart) !==
      orientation(secondStart, secondEnd, firstEnd)
  );
}

function hasSelfIntersection(points: TenderPlanPoint[]) {
  for (let firstIndex = 0; firstIndex < points.length; firstIndex += 1) {
    const firstEndIndex = (firstIndex + 1) % points.length;
    for (
      let secondIndex = firstIndex + 1;
      secondIndex < points.length;
      secondIndex += 1
    ) {
      const secondEndIndex = (secondIndex + 1) % points.length;
      const sharesEndpoint =
        firstIndex === secondIndex ||
        firstIndex === secondEndIndex ||
        firstEndIndex === secondIndex ||
        firstEndIndex === secondEndIndex;
      if (sharesEndpoint) continue;

      if (
        segmentsIntersect(
          points[firstIndex],
          points[firstEndIndex],
          points[secondIndex],
          points[secondEndIndex],
        )
      ) {
        return true;
      }
    }
  }
  return false;
}

export function measureTenderPlanPolygonArea(
  sourcePoints: TenderPlanPoint[],
  calibration: TenderPlanCalibration,
) {
  assertCalibration(calibration);
  const points = [...sourcePoints];
  if (
    points.length > 1 &&
    points[0].x === points[points.length - 1].x &&
    points[0].y === points[points.length - 1].y
  ) {
    points.pop();
  }
  if (points.length < 3) {
    throw new Error("Eine Flaechenmessung braucht mindestens drei Punkte.");
  }
  points.forEach(assertFinitePoint);
  if (hasSelfIntersection(points)) {
    throw new Error("Die Messflaeche darf sich nicht selbst schneiden.");
  }

  const doubledPixelArea = points.reduce((sum, point, index) => {
    const next = points[(index + 1) % points.length];
    return sum + point.x * next.y - next.x * point.y;
  }, 0);
  const pixelArea = Math.abs(doubledPixelArea) / 2;
  if (pixelArea <= 0) {
    throw new Error("Die Messflaeche muss groesser als null sein.");
  }

  return pixelArea / calibration.pixelsPerMeter ** 2;
}

export function countTenderPlanObjects(objectIds: string[]) {
  const normalizedIds = objectIds.map((id) => id.trim()).filter(Boolean);
  return new Set(normalizedIds).size;
}

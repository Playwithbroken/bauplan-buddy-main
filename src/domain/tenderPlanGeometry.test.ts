import {
  countTenderPlanObjects,
  createTenderPlanCalibration,
  createTenderPlanWorkArea,
  measureTenderPlanPolygonArea,
  measureTenderPlanPolyline,
  normalizeTenderPlanMeasurement,
} from "@/domain/tenderPlanGeometry";
import {
  extractTenderPdfVectorPaths,
  groupTenderPdfVectorSymbols,
  snapTenderPlanPointToVectorEndpoint,
} from "@/domain/tenderPdfVector";

describe("tender plan geometry", () => {
  it("calibrates a page from a known reference and measures a polyline", () => {
    const calibration = createTenderPlanCalibration(
      { x: 0, y: 0 },
      { x: 200, y: 0 },
      10,
    );

    expect(calibration.pixelsPerMeter).toBe(20);
    expect(
      measureTenderPlanPolyline(
        [
          { x: 0, y: 0 },
          { x: 60, y: 80 },
          { x: 120, y: 80 },
        ],
        calibration,
      ),
    ).toBe(8);
  });

  it("calculates calibrated polygon areas", () => {
    const calibration = createTenderPlanCalibration(
      { x: 0, y: 0 },
      { x: 20, y: 0 },
      1,
    );

    expect(
      measureTenderPlanPolygonArea(
        [
          { x: 0, y: 0 },
          { x: 40, y: 0 },
          { x: 40, y: 20 },
          { x: 0, y: 20 },
          { x: 0, y: 0 },
        ],
        calibration,
      ),
    ).toBe(2);
  });

  it("is independent of the rendered zoom level when calibration scales equally", () => {
    const normal = createTenderPlanCalibration(
      { x: 0, y: 0 },
      { x: 100, y: 0 },
      5,
    );
    const zoomed = createTenderPlanCalibration(
      { x: 0, y: 0 },
      { x: 250, y: 0 },
      5,
    );

    expect(
      measureTenderPlanPolyline(
        [
          { x: 0, y: 0 },
          { x: 140, y: 0 },
        ],
        normal,
      ),
    ).toBe(7);
    expect(
      measureTenderPlanPolyline(
        [
          { x: 0, y: 0 },
          { x: 350, y: 0 },
        ],
        zoomed,
      ),
    ).toBe(7);
  });

  it("rejects invalid calibration and self-intersecting areas", () => {
    expect(() =>
      createTenderPlanCalibration({ x: 1, y: 1 }, { x: 1, y: 1 }, 5),
    ).toThrow("zwei verschiedene Punkte");

    const calibration = createTenderPlanCalibration(
      { x: 0, y: 0 },
      { x: 10, y: 0 },
      1,
    );
    expect(() =>
      measureTenderPlanPolygonArea(
        [
          { x: 0, y: 0 },
          { x: 20, y: 20 },
          { x: 0, y: 20 },
          { x: 20, y: 0 },
        ],
        calibration,
      ),
    ).toThrow("nicht selbst schneiden");
  });

  it("counts each marked plan object only once", () => {
    expect(
      countTenderPlanObjects(["leiter-a", "leiter-b", "leiter-a", " "]),
    ).toBe(2);
  });

  it("normalizes persisted quantities to LV precision", () => {
    expect(normalizeTenderPlanMeasurement(15.000000000000002)).toBe(15);
    expect(normalizeTenderPlanMeasurement(12.34567)).toBe(12.346);
    expect(() => normalizeTenderPlanMeasurement(Number.NaN)).toThrow(
      "gueltige positive Zahl",
    );
  });

  it("creates a bounded work area around marked plan points", () => {
    expect(
      createTenderPlanWorkArea(
        [
          { x: 10, y: 20 },
          { x: 110, y: 80 },
        ],
        200,
        120,
        25,
      ),
    ).toEqual({
      x: 0,
      y: 0,
      width: 135,
      height: 105,
    });

    expect(createTenderPlanWorkArea([], 200, 120)).toBeUndefined();
    expect(
      createTenderPlanWorkArea([{ x: Number.NaN, y: 1 }], 200, 120),
    ).toBeUndefined();
  });

  it("extracts transformed straight PDF vector paths conservatively", () => {
    const paths = extractTenderPdfVectorPaths({
      fnArray: [10, 12, 91, 11, 91],
      argsArray: [
        [],
        [2, 0, 0, 2, 10, 20],
        [20, [new Float32Array([0, 0, 0, 1, 50, 0])]],
        [],
        [20, [new Float32Array([0, 0, 0, 1, 100, 0])]],
      ],
      viewportTransform: [1, 0, 0, -1, 0, 400],
      codes: {
        save: 10,
        restore: 11,
        transform: 12,
        constructPath: 91,
        strokeOperations: [20],
      },
    });

    expect(paths).toHaveLength(2);
    expect(paths[0]).toMatchObject({ pixelLength: 100, segmentCount: 1 });
    expect(paths[0].points).toEqual([
      { x: 10, y: 380 },
      { x: 110, y: 380 },
    ]);
    expect(paths[1]).toMatchObject({ pixelLength: 100, segmentCount: 1 });
    expect(paths[1].points).toEqual([
      { x: 0, y: 400 },
      { x: 100, y: 400 },
    ]);
  });

  it("ignores filled, curved, closed and oversized PDF paths", () => {
    expect(
      extractTenderPdfVectorPaths({
        fnArray: [91, 91, 91],
        argsArray: [
          [19, [new Float32Array([0, 0, 0, 1, 20, 0])]],
          [20, [new Float32Array([0, 0, 0, 2, 1, 1, 2, 2, 3, 3])]],
          [20, [new Float32Array([0, 0, 0, 1, 20, 0, 4])]],
        ],
        viewportTransform: [1, 0, 0, 1, 0, 0],
        codes: {
          save: 10,
          restore: 11,
          transform: 12,
          constructPath: 91,
          strokeOperations: [20],
        },
      }),
    ).toEqual([]);
  });

  it("extracts only closed straight contours as PDF vector areas", () => {
    const areas = extractTenderPdfVectorPaths({
      fnArray: [91, 91],
      argsArray: [
        [
          20,
          [new Float32Array([0, 0, 0, 1, 200, 0, 1, 200, 100, 1, 0, 100, 4])],
        ],
        [20, [new Float32Array([0, 0, 0, 1, 200, 0])]],
      ],
      viewportTransform: [1, 0, 0, 1, 0, 0],
      codes: {
        save: 10,
        restore: 11,
        transform: 12,
        constructPath: 91,
        strokeOperations: [20],
      },
      kind: "area",
    });

    expect(areas).toHaveLength(1);
    expect(areas[0]).toMatchObject({
      kind: "area",
      pixelArea: 20_000,
      pixelLength: 600,
      segmentCount: 4,
    });
  });

  it("snaps nearby calibration points to exact vector endpoints", () => {
    const candidate = {
      id: "vector-path-1-0",
      kind: "length" as const,
      points: [
        { x: 100.25, y: 200.75 },
        { x: 500.5, y: 200.75 },
      ],
      pixelLength: 400.25,
      segmentCount: 1,
    };

    expect(
      snapTenderPlanPointToVectorEndpoint({ x: 103, y: 198 }, [candidate]),
    ).toEqual({ x: 100.25, y: 200.75 });
    expect(
      snapTenderPlanPointToVectorEndpoint({ x: 140, y: 198 }, [candidate]),
    ).toEqual({ x: 140, y: 198 });
  });

  it("groups only repeated identical closed vector symbols", () => {
    const rectangle = (id: string, x: number, y: number, width = 20) => ({
      id,
      kind: "area" as const,
      points: [
        { x, y },
        { x: x + width, y },
        { x: x + width, y: y + 10 },
        { x, y: y + 10 },
      ],
      pixelLength: width * 2 + 20,
      pixelArea: width * 10,
      segmentCount: 4,
    });
    const groups = groupTenderPdfVectorSymbols([
      rectangle("symbol-a", 10, 10),
      rectangle("symbol-b", 50, 10),
      rectangle("different", 100, 10, 30),
    ]);

    expect(groups).toHaveLength(1);
    expect(groups[0]).toMatchObject({
      count: 2,
      sourceCandidateIds: ["symbol-a", "symbol-b"],
      pixelArea: 200,
    });
    expect(groups[0].points).toEqual([
      { x: 20, y: 15 },
      { x: 60, y: 15 },
    ]);
  });

  it("groups arbitrarily rotated symbols without grouping mirrors or scaled shapes", () => {
    const candidate = (
      id: string,
      points: Array<{ x: number; y: number }>,
    ) => ({
      id,
      kind: "area" as const,
      points,
      pixelLength: 60,
      pixelArea: 150,
      segmentCount: points.length,
    });
    const basePoints = [
      { x: 0, y: 0 },
      { x: 20, y: 0 },
      { x: 20, y: 5 },
      { x: 5, y: 5 },
      { x: 5, y: 15 },
      { x: 0, y: 15 },
    ];
    const angle = (37 * Math.PI) / 180;
    const rotatedPoints = basePoints.map(({ x, y }) => ({
      x: 100 + x * Math.cos(angle) - y * Math.sin(angle),
      y: 50 + x * Math.sin(angle) + y * Math.cos(angle),
    }));
    rotatedPoints.push({ ...rotatedPoints[0] });
    const mirroredPoints = basePoints.map(({ x, y }) => ({
      x: 200 - x,
      y,
    }));
    const scaledPoints = basePoints.map(({ x, y }) => ({
      x: 300 + x * 2,
      y: y * 2,
    }));

    const groups = groupTenderPdfVectorSymbols([
      candidate("base", basePoints),
      candidate("rotated", rotatedPoints),
      candidate("mirrored", mirroredPoints),
      candidate("scaled", scaledPoints),
    ]);

    expect(groups).toHaveLength(1);
    expect(groups[0]).toMatchObject({
      count: 2,
      sourceCandidateIds: ["base", "rotated"],
    });
  });
});

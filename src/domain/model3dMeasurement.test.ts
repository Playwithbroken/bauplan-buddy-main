import {
  SAMPLE_3D_MODELS,
  calculationPositionFromConfirmed3dMeasurement,
  checkModel3dRevisionDrift,
  confirm3dMeasurement,
  createProposed3dMeasurement,
  measure3dDistance,
  measure3dHeightDelta,
  measure3dPolygonArea,
  parseModel3dContent,
} from './model3dMeasurement';

describe('model3dMeasurement (P2 3D-Viewer & 3D-Mengenmessung)', () => {
  it('computes 3D point-to-point distance, height delta, and polygon area from coordinates', () => {
    expect(measure3dDistance({ x: 0, y: 0, z: 0 }, { x: 3, y: 4, z: 12 })).toBe(13);
    expect(measure3dHeightDelta({ x: 2, y: 5, z: 1.4 }, { x: 2, y: 5, z: 9.6 })).toBe(8.2);
    expect(
      measure3dPolygonArea([
        { x: 0, y: 0, z: 0 },
        { x: 4, y: 0, z: 0 },
        { x: 4, y: 3, z: 0 },
        { x: 0, y: 3, z: 0 },
      ]),
    ).toBe(12);
  });

  it('parses IFC, OBJ, and GLTF models with deterministic revision hashes and elements', () => {
    const [ifcHall, objStair] = SAMPLE_3D_MODELS;
    expect(ifcHall.format).toBe('IFC');
    expect(ifcHall.revisionHash).toMatch(/^rev-[0-9a-f]{8}$/);
    expect(ifcHall.elements.length).toBeGreaterThanOrEqual(3);

    expect(objStair.format).toBe('OBJ');
    expect(objStair.elements.map(e => e.name)).toContain('Treppenwangen_HEA180');

    const gltfScene = parseModel3dContent(
      'Anbau-Nord.gltf',
      JSON.stringify({
        nodes: [{ name: 'Stahlrahmen_Nord' }],
        accessors: [{ min: [0, 0, 0], max: [8, 5, 4] }],
      }),
    );
    expect(gltfScene.format).toBe('GLTF');
    expect(gltfScene.elements[0].name).toBe('Stahlrahmen_Nord');
    expect(gltfScene.elements[0].volumeCbm).toBe(160);
  });

  it('enforces proposed -> confirmed review workflow and detects revision drift', () => {
    const scene = SAMPLE_3D_MODELS[0];
    const proposed = createProposed3dMeasurement({
      id: 'm3d-1',
      label: 'Stützenreihe Achse A',
      kind: 'height',
      scene,
      elementId: scene.elements[0].id,
    });

    expect(proposed.status).toBe('proposed');
    expect(calculationPositionFromConfirmed3dMeasurement(proposed, 'pos-1')).toBeNull();

    const confirmed = confirm3dMeasurement(proposed, 'Bauleitung', '2026-11-14');
    expect(confirmed.status).toBe('confirmed');

    const position = calculationPositionFromConfirmed3dMeasurement(confirmed, 'pos-1');
    expect(position).not.toBeNull();
    expect(position?.description).toContain(scene.revisionHash);
    expect(position?.unit).toBe('m');

    const noDrift = checkModel3dRevisionDrift(confirmed.modelRevisionHash, scene.revisionHash);
    expect(noDrift.drifted).toBe(false);

    const drifted = checkModel3dRevisionDrift(confirmed.modelRevisionHash, 'rev-deadbeef');
    expect(drifted.drifted).toBe(true);
    expect(drifted.warning).toContain('Revisionsabweichung');
  });
});

import { fitDialogGeometry, parseDialogGeometry } from './dialogWindowGeometry';
it('fits excessive minimums and off-screen restored windows to a phone', () => {
  expect(fitDialogGeometry({ width: 1200, height: 1000, x: 5000, y: -5000 }, { width: 390, height: 844 }, { minWidth: 600, minHeight: 900 })).toEqual({ width: 374, height: 828, x: 0, y: 0 });
});
it('keeps all controls on screen even after dragging to extreme coordinates', () => {
  expect(fitDialogGeometry({ width: 600, height: 400, x: -1000, y: 2000 }, { width: 1440, height: 900 })).toEqual({ width: 600, height: 400, x: -400, y: 230 });
});
it('honors explicit limits and minimums without exceeding the viewport', () => {
  expect(fitDialogGeometry({ width: 10, height: 9999, x: 0, y: 0 }, { width: 1000, height: 800 }, { minWidth: 500, maxWidth: 700, maxHeight: 600 })).toEqual({ width: 500, height: 600, x: 0, y: 0 });
});
it.each(['bad json', '{"width":null,"height":500,"x":0,"y":0}', '{"width":-1,"height":500,"x":0,"y":0}', '{"width":500,"height":500}', 'null'])('rejects unusable saved geometry %s', value => expect(parseDialogGeometry(value)).toBeNull());
it('reads a valid saved geometry for subsequent viewport clamping', () => expect(parseDialogGeometry('{"width":800,"height":600,"x":12,"y":0}')).toEqual({ width: 800, height: 600, x: 12, y: 0 }));

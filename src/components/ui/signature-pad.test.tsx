import { fireEvent, render, screen } from '@testing-library/react';
import { SignaturePad } from './signature-pad';

let width: number;
let height: number;
const context = {
  beginPath: jest.fn(), moveTo: jest.fn(), lineTo: jest.fn(), stroke: jest.fn(),
  clearRect: jest.fn(), lineWidth: 0, lineCap: '', strokeStyle: '',
};

beforeEach(() => {
  jest.clearAllMocks();
  width = 400; height = 160;
  jest.spyOn(HTMLCanvasElement.prototype, 'getBoundingClientRect').mockImplementation(() => (
    { x: 0, y: 0, left: 0, top: 0, right: width, bottom: height, width, height, toJSON: () => ({}) }
  ));
  jest.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(context as never);
  jest.spyOn(HTMLCanvasElement.prototype, 'toDataURL').mockReturnValue('data:image/png;base64,synthetic-signature');
});

afterEach(() => jest.restoreAllMocks());

function sign() {
  const canvas = screen.getByLabelText('Unterschriftsfeld');
  fireEvent.mouseDown(canvas, { clientX: 20, clientY: 20 });
  fireEvent.mouseMove(canvas, { clientX: 80, clientY: 60 });
  fireEvent.mouseUp(canvas);
}

it('invalidates the saved signature when a changed display size erases the canvas', () => {
  const onSave = jest.fn();
  render(<SignaturePad onSave={onSave} />);
  sign();
  expect(onSave).toHaveBeenLastCalledWith('data:image/png;base64,synthetic-signature');
  width = 240;
  fireEvent(window, new Event('resize'));
  expect(onSave).toHaveBeenLastCalledWith(null);
  expect(screen.getByText('Hier unterschreiben')).toBeVisible();
  expect(screen.getByLabelText('Unterschriftsfeld')).toHaveAttribute('width', '240');
});

it('keeps the signature when a window resize does not change the canvas dimensions', () => {
  const onSave = jest.fn();
  render(<SignaturePad onSave={onSave} />);
  sign();
  fireEvent(window, new Event('resize'));
  expect(onSave).toHaveBeenCalledTimes(1);
  expect(screen.queryByText('Hier unterschreiben')).not.toBeInTheDocument();
});

it('uses the latest save callback and restores drawing styles after resizing', () => {
  const oldSave = jest.fn(); const nextSave = jest.fn();
  const { rerender } = render(<SignaturePad onSave={oldSave} />);
  sign();
  rerender(<SignaturePad onSave={nextSave} />);
  context.lineWidth = 1; context.lineCap = 'butt'; context.strokeStyle = 'red';
  height = 200;
  fireEvent(window, new Event('resize'));
  expect(nextSave).toHaveBeenLastCalledWith(null);
  expect(oldSave).toHaveBeenCalledTimes(1);
  expect(context).toMatchObject({ lineWidth: 3, lineCap: 'round', strokeStyle: '#000000' });
  sign();
  expect(nextSave).toHaveBeenLastCalledWith('data:image/png;base64,synthetic-signature');
});

it.each(['resize', 'clear', 'touchcancel'])('does not export an interrupted stroke after %s', action => {
  const onSave = jest.fn();
  render(<SignaturePad onSave={onSave} />);
  const canvas = screen.getByLabelText('Unterschriftsfeld');
  fireEvent.mouseDown(canvas, { clientX: 20, clientY: 20 });
  fireEvent.mouseMove(canvas, { clientX: 80, clientY: 60 });
  if (action === 'resize') { width = 240; fireEvent(window, new Event('resize')); }
  else if (action === 'clear') fireEvent.click(screen.getByRole('button', { name: 'Unterschrift löschen' }));
  else fireEvent.touchCancel(canvas);
  fireEvent.mouseUp(canvas);
  expect(onSave).toHaveBeenCalledTimes(1);
  expect(onSave).toHaveBeenLastCalledWith(null);
});

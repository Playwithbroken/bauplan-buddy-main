import { fireEvent, render, screen } from '@testing-library/react';
import PdfLetterheadToggle from './PdfLetterheadToggle';

it('defaults to the complete digital PDF with logo and company footer', () => {
  render(<PdfLetterheadToggle onChange={jest.fn()} />); expect(screen.getByRole('checkbox', { name: 'Mit Briefpapier' })).toBeChecked(); expect(screen.getByText('Logo und Firmenfuß werden im PDF mitgedruckt.')).toBeInTheDocument();
});
it('changes only the paper option when the user clears the checkbox', () => {
  const change = jest.fn(); render(<PdfLetterheadToggle paper="digital" onChange={change} />); fireEvent.click(screen.getByRole('checkbox')); expect(change).toHaveBeenCalledTimes(1); expect(change).toHaveBeenCalledWith('letterhead');
});
it('offers a complete PDF again from the preprinted-paper option', () => {
  const change = jest.fn(); render(<PdfLetterheadToggle paper="letterhead" onChange={change} label="Mit Briefpapier für Rechnung R-1" />); expect(screen.getByRole('checkbox', { name: 'Mit Briefpapier für Rechnung R-1' })).not.toBeChecked(); expect(screen.getByText(/vorgedrucktes Papier/)).toBeInTheDocument(); fireEvent.click(screen.getByRole('checkbox')); expect(change).toHaveBeenCalledWith('digital');
});
it('keeps a disabled print choice unchanged', () => { const change = jest.fn(); render(<PdfLetterheadToggle disabled onChange={change} />); expect(screen.getByRole('checkbox')).toBeDisabled(); fireEvent.click(screen.getByRole('checkbox')); expect(change).not.toHaveBeenCalled(); });

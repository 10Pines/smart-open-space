import { render, screen, fireEvent, waitFor, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { ReviewForm } from '../../../App/Talk/ReviewForm';

const rating = (grade) =>
  within(screen.getByRole('radiogroup', { name: 'Puntuación' })).getByRole('radio', {
    name: grade,
  });

describe('ReviewForm', () => {
  it('permite elegir directamente una de las cinco opciones y explica los extremos', () => {
    const onSubmit = vi.fn().mockResolvedValue();
    render(<ReviewForm onSubmit={onSubmit} />);

    const radios = within(screen.getByRole('radiogroup', { name: 'Puntuación' })).getAllByRole('radio');
    expect(radios.map((radio) => radio.value)).toEqual(['1', '2', '3', '4', '5']);
    expect(radios.every((radio) => !radio.checked)).toBe(true);
    expect(screen.getByText('1 — Mucho para mejorar')).toBeTruthy();
    expect(screen.getByText('5 — Me encantó')).toBeTruthy();

    fireEvent.click(rating('1'));
    expect(rating('1').checked).toBe(true);
    fireEvent.click(rating('5'));
    expect(rating('5').checked).toBe(true);
    expect(rating('1').checked).toBe(false);
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('no envía un feedback sin puntuación', async () => {
    const onSubmit = vi.fn().mockResolvedValue();
    render(<ReviewForm onSubmit={onSubmit} />);

    fireEvent.click(screen.getByRole('button', { name: 'Dar feedback' }));

    await screen.findByText('Obligatorio');
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('envía el feedback y limpia tanto la puntuación como el comentario', async () => {
    const onSubmit = vi.fn().mockResolvedValue();
    render(<ReviewForm onSubmit={onSubmit} />);

    fireEvent.click(rating('4'));
    fireEvent.change(screen.getByPlaceholderText('Deja un comentarío'), {
      target: { value: 'Muy buena charla' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Dar feedback' }));

    await waitFor(() =>
      expect(onSubmit).toHaveBeenCalledWith({ grade: '4', comment: 'Muy buena charla' })
    );
    await waitFor(() => expect(rating('4').checked).toBe(false));
    expect(screen.getByPlaceholderText('Deja un comentarío').value).toBe('');

    fireEvent.click(rating('1'));
    fireEvent.click(screen.getByRole('button', { name: 'Dar feedback' }));
    await waitFor(() =>
      expect(onSubmit).toHaveBeenLastCalledWith({ grade: '1', comment: '' })
    );
  });
});

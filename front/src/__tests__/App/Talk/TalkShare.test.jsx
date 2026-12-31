import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import Talk from '#app/Talk/Talk';

const { talk } = vi.hoisted(() => ({
  talk: { id: 18, name: 'Diseño en equipo', description: '', documents: [], reviews: [] },
}));
vi.mock('#api/os-client', () => ({ useGetTalk: () => ({ data: talk }) }));
vi.mock('#helpers/useAuth', () => ({ useUser: () => null }));

const shareUrl = new URL('/os/7/talk/18?utm_source=app&utm_medium=share', window.location.origin).href;

function clickShare({ share, writeText } = {}) {
  Object.defineProperties(navigator, {
    share: { configurable: true, value: share },
    clipboard: { configurable: true, value: writeText && { writeText } },
  });
  render(
    <MemoryRouter initialEntries={['/os/7/talk/18?speakerName=Prueba&ref=original#seccion']}>
      <Routes><Route path="/os/:id/talk/:talkId" element={<Talk />} /></Routes>
    </MemoryRouter>
  );
  fireEvent.click(screen.getByRole('button', { name: 'Compartir' }));
}

afterEach(() => {
  delete navigator.share;
  delete navigator.clipboard;
});

describe('Compartir una charla', () => {
  it('comparte el título y el enlace público sin reenviar los parámetros de la visita', async () => {
    const share = vi.fn().mockResolvedValue();
    const writeText = vi.fn();
    clickShare({ share, writeText });

    await waitFor(() => expect(share).toHaveBeenCalledWith({ title: talk.name, url: shareUrl }));
    expect(writeText).not.toHaveBeenCalled();
  });

  it('copia el enlace cuando el navegador no tiene menú de compartir', async () => {
    const writeText = vi.fn().mockResolvedValue();
    clickShare({ writeText });

    await screen.findByText('Enlace copiado.');
    expect(writeText).toHaveBeenCalledWith(shareUrl);
  });

  it('no modifica el portapapeles cuando la persona cancela el menú nativo', async () => {
    const share = vi.fn().mockRejectedValue(new DOMException('Cancelado', 'AbortError'));
    const writeText = vi.fn();
    clickShare({ share, writeText });

    await waitFor(() => expect(share).toHaveBeenCalledOnce());
    expect(writeText).not.toHaveBeenCalled();
    expect(screen.queryByRole('textbox', { name: 'Enlace de la charla' })).toBeNull();
  });

  it('ofrece el enlace para copiar a mano si el portapapeles está bloqueado', async () => {
    clickShare({ writeText: vi.fn().mockRejectedValue(new Error('Sin permiso')) });
    const input = await screen.findByRole('textbox', { name: 'Enlace de la charla' });
    expect(input.value).toBe(shareUrl);
  });
});

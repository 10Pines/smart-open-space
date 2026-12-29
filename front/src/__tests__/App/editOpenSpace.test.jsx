import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Routes, Route, useLocation } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthProvider } from '#helpers/useAuth';
import { setLocalStorage } from '#helpers/browserStorage.js';
import { API_CONST } from '#statics/apiConstants';
import NewOpenSpace from '../../App/EditOpenSpace/NewOpenSpace';
import EditOpenSpace from '../../App/EditOpenSpace/EditOpenSpace';

// El formulario completo se prueba aparte (E2E): acá interesa qué recibe de cada
// pantalla y cómo se transforma lo que devuelve antes de ir a la API.
const form = vi.hoisted(() => ({ initialValues: undefined, submitted: undefined }));
vi.mock('../../App/EditOpenSpace/OpenSpaceForm', () => ({
  OpenSpaceForm: ({ initialValues, onSubmit }) => {
    form.initialValues = initialValues;
    return (
      <button onClick={() => onSubmit({ value: form.submitted ?? initialValues })}>
        Aceptar
      </button>
    );
  },
}));

const apiResponds = (body) =>
  vi.spyOn(window, 'fetch').mockImplementation(() =>
    Promise.resolve({ ok: true, status: 200, json: () => Promise.resolve(body) })
  );

const requestWith = (fetch, method) => {
  const [url, config] = fetch.mock.calls.find(([, config]) => config.method === method);
  return { url, body: JSON.parse(config.body) };
};

const Location = () => <output>{useLocation().pathname}</output>;

const renderAt = (path) =>
  render(
    <MemoryRouter initialEntries={[path]}>
      <AuthProvider>
        <Routes>
          <Route path="/new" element={<NewOpenSpace />} />
          <Route path="/os/:id/edit" element={<EditOpenSpace />} />
          <Route path="*" element={null} />
        </Routes>
        <Location />
      </AuthProvider>
    </MemoryRouter>
  );

const currentPath = () => screen.getByRole('status').textContent;

const submit = async () =>
  fireEvent.click(await screen.findByRole('button', { name: 'Aceptar' }));

const signIn = () => {
  setLocalStorage(API_CONST.STORAGE_AUTH_USER_KEY, { id: 7 });
  setLocalStorage(API_CONST.STORAGE_AUTH_JWT_KEY, 'a-token');
};

beforeEach(() => {
  form.initialValues = undefined;
  form.submitted = undefined;
});

afterEach(() => {
  vi.restoreAllMocks();
  window.localStorage.clear();
});

describe('Nuevo open space', () => {
  it('redirige al home a quien no inició sesión', () => {
    renderAt('/new');

    expect(currentPath()).toBe('/');
  });

  it('envía los horarios como [hora, minutos] y vuelve al home', async () => {
    signIn();
    const fetch = apiResponds({});
    form.submitted = {
      name: 'Un open space',
      description: 'Una descripción',
      dates: [new Date('2027-03-05T12:00:00.000Z')],
      rooms: [{ name: 'Sala 1' }],
      tracks: [{ name: 'Testing' }],
      slots: [{ type: 'TalkSlot', startTime: '09:05', endTime: '10:30' }],
    };
    renderAt('/new');

    await submit();

    await waitFor(() => expect(currentPath()).toBe('/'));
    const { url, body } = requestWith(fetch, 'POST');
    expect(url).toMatch(/openSpace\/7$/);
    expect(body).toEqual({
      ...form.submitted,
      dates: ['2027-03-05T12:00:00.000Z'],
      slots: [{ type: 'TalkSlot', startTime: [9, 5], endTime: [10, 30] }],
    });
  });
});

describe('Editar open space', () => {
  const anOpenSpace = () => ({
    id: 'an-os',
    name: 'Un open space',
    dates: [],
    slots: [
      { id: 3, startTime: [14, 0], endTime: [15, 0] },
      { id: 2, startTime: [9, 30], endTime: [10, 0] },
      { id: 1, startTime: [9, 5], endTime: [9, 30] },
    ],
  });

  it('carga el formulario con los slots ordenados y los horarios como HH:mm', async () => {
    signIn();
    apiResponds(anOpenSpace());
    renderAt('/os/an-os/edit');

    await screen.findByRole('button', { name: 'Aceptar' });

    expect(form.initialValues.slots).toEqual([
      { id: 1, startTime: '09:05', endTime: '09:30' },
      { id: 2, startTime: '09:30', endTime: '10:00' },
      { id: 3, startTime: '14:00', endTime: '15:00' },
    ]);
    expect(form.initialValues.dates).toEqual([]);
  });

  it('guarda los cambios sin perder el resto de los datos y vuelve al open space', async () => {
    signIn();
    const fetch = apiResponds(anOpenSpace());
    form.submitted = { name: 'Otro nombre' };
    renderAt('/os/an-os/edit');

    await submit();

    await waitFor(() => expect(currentPath()).toBe('/os/an-os'));
    const { url, body } = requestWith(fetch, 'PUT');
    expect(url).toMatch(/openSpace\/an-os\/user\/7$/);
    expect(body).toMatchObject({ id: 'an-os', name: 'Otro nombre' });
    expect(body.slots).toHaveLength(3);
  });
});

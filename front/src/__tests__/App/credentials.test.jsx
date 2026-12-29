import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Routes, Route, useLocation } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthProvider } from '#helpers/useAuth';
import Login from '../../App/Login/Login';
import Register from '../../App/Register/Register';
import ResetPassword from '../../App/ResetPassword';

const aJwt = () => {
  const encode = (data) => Buffer.from(JSON.stringify(data)).toString('base64url');
  const payload = { user_id: 7, user_email: 'ana@example.com', user_name: 'Ana' };
  return `${encode({ alg: 'HS256' })}.${encode(payload)}.signature`;
};

const apiResponds = (status, body) =>
  vi.spyOn(window, 'fetch').mockResolvedValue({
    ok: status < 400,
    status,
    json: () => Promise.resolve(body),
  });

const sentBody = (fetch) => JSON.parse(fetch.mock.calls[0][1].body);

const Location = () => {
  const { pathname, search, state } = useLocation();
  const params = Object.fromEntries(new URLSearchParams(search));
  return <output>{JSON.stringify({ pathname, params, state })}</output>;
};

const renderApp = (initialEntry) =>
  render(
    <MemoryRouter initialEntries={[initialEntry]}>
      <AuthProvider>
        <Routes>
          <Route path="/login" element={<Login />} />
          <Route path="/register" element={<Register />} />
          <Route path="/reset-password" element={<ResetPassword />} />
          <Route path="*" element={null} />
        </Routes>
        <Location />
      </AuthProvider>
    </MemoryRouter>
  );

const currentLocation = () => JSON.parse(screen.getByRole('status').textContent);

const expectToBeAt = (pathname) =>
  waitFor(() => expect(currentLocation().pathname).toBe(pathname));

const fill = (field, value) =>
  fireEvent.change(document.querySelector(`input[name="${field}"]`), {
    target: { value },
  });

const click = (name) => fireEvent.click(screen.getByRole('button', { name }));

// El form re-lanza el error de la API (el aviso lo da el toast del api-client) y
// nadie lo captura: se intercepta acá para que Vitest no lo cuente como falla.
const nextUnhandledRejection = () =>
  new Promise((resolve) => {
    const listeners = process.listeners('unhandledRejection');
    process.removeAllListeners('unhandledRejection');
    process.once('unhandledRejection', (error) => {
      listeners.forEach((listener) => process.on('unhandledRejection', listener));
      resolve(error);
    });
  });

const fromOpenSpace = { pathname: '/login', state: { openSpaceId: 'an-os' } };

beforeEach(() => {
  vi.spyOn(console, 'error').mockImplementation(() => {});
});

afterEach(() => {
  vi.restoreAllMocks();
  window.localStorage.clear();
});

describe('Login', () => {
  const logIn = () => {
    fill('email', 'ana@example.com');
    fill('password', 'a-password');
    click('Ingresar');
  };

  it('lleva al home después de ingresar', async () => {
    apiResponds(200, { token: aJwt() });
    renderApp('/login');

    logIn();

    await expectToBeAt('/');
  });

  it('vuelve al open space desde el que se pidió ingresar', async () => {
    apiResponds(200, { token: aJwt() });
    renderApp(fromOpenSpace);

    logIn();

    await expectToBeAt('/os/an-os');
  });

  it('se queda en el formulario si la API rechaza las credenciales', async () => {
    apiResponds(400, { message: 'Credenciales inválidas' });
    const rejection = nextUnhandledRejection();
    renderApp('/login');

    logIn();

    expect((await rejection).message).toBe('Credenciales inválidas');
    await waitFor(() =>
      expect(screen.getByRole('button', { name: 'Ingresar' }).disabled).toBe(false)
    );
    expect(currentLocation().pathname).toBe('/login');
  });

  it('conserva el open space de destino al pasar al registro', async () => {
    renderApp(fromOpenSpace);

    click('Registrarse');

    await expectToBeAt('/register');
    expect(currentLocation().state).toEqual({ openSpaceId: 'an-os' });
  });

  it('pasa al registro sin destino si no se vino de un open space', async () => {
    renderApp('/login');

    click('Registrarse');

    await expectToBeAt('/register');
    expect(currentLocation().state?.openSpaceId).toBeUndefined();
  });

  it('lleva a la recuperación de contraseña', async () => {
    renderApp('/login');

    fireEvent.click(screen.getByText('Olvidaste tu contraseña?'));

    await expectToBeAt('/recovery-email');
  });
});

describe('Registro', () => {
  const signUp = (confirmation) => {
    fill('name', 'Ana');
    fill('email', 'ana@example.com');
    fill('password', 'a-password');
    fill('confirmPassword', confirmation);
    click('Registrarme');
  };

  it('vuelve al open space de destino después de registrarse', async () => {
    apiResponds(200, { token: aJwt() });
    renderApp({ pathname: '/register', state: { openSpaceId: 'an-os' } });

    signUp('a-password');

    await expectToBeAt('/os/an-os');
  });

  it('no envía nada si las contraseñas no coinciden', async () => {
    const fetch = apiResponds(200, { token: aJwt() });
    renderApp('/register');

    signUp('another-password');

    await screen.findByText('Las contraseñas deben coincidir');
    expect(fetch).not.toHaveBeenCalled();
  });
});

describe('Recuperación de contraseña', () => {
  it('conserva un email con caracteres reservados al pasar a /reset-password', () => {
    const email = 'ana+os&co@example.com';

    renderApp(`/login?reset=true&email=${encodeURIComponent(email)}&token=a-token`);

    expect(currentLocation()).toMatchObject({
      pathname: '/reset-password',
      params: { email, token: 'a-token' },
    });
  });

  it('envía a la API el email y el token del link junto con la nueva clave', async () => {
    const fetch = apiResponds(200, {});
    renderApp('/reset-password?email=ana%2Bos%40example.com&token=a-token');

    fill('password', 'a-new-password');
    fill('confirmPassword', 'a-new-password');
    click('Ingresar nueva contraseña');

    await waitFor(() => expect(fetch).toHaveBeenCalled());
    expect(sentBody(fetch)).toEqual({
      email: 'ana+os@example.com',
      password: 'a-new-password',
      resetToken: 'a-token',
    });
    await expectToBeAt('/');
  });
});

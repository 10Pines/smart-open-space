import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { get } from '#api/api-client';
import { getLocalStorage, setLocalStorage } from '#helpers/browserStorage.js';
import { API_CONST } from '#statics/apiConstants';

const { STORAGE_AUTH_USER_KEY, STORAGE_AUTH_JWT_KEY } = API_CONST;

const apiResponds = (status) =>
  vi.spyOn(window, 'fetch').mockResolvedValue({
    ok: false,
    status,
    json: () => Promise.resolve({ message: 'No se pudo' }),
  });

describe('api-client ante un error de la API', () => {
  beforeEach(() => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    setLocalStorage(STORAGE_AUTH_USER_KEY, { id: 7 });
    setLocalStorage(STORAGE_AUTH_JWT_KEY, 'a-token');
  });

  afterEach(() => {
    vi.restoreAllMocks();
    window.localStorage.clear();
  });

  it('borra la sesión guardada si responde 401', async () => {
    apiResponds(401);

    await expect(get('a-resource')).rejects.toThrow();

    expect(getLocalStorage(STORAGE_AUTH_USER_KEY, null)).toBeNull();
    expect(getLocalStorage(STORAGE_AUTH_JWT_KEY, null)).toBeNull();
  });

  it('conserva la sesión ante cualquier otro error', async () => {
    apiResponds(403);

    await expect(get('a-resource')).rejects.toThrow('No se pudo');

    expect(getLocalStorage(STORAGE_AUTH_USER_KEY, null)).toEqual({ id: 7 });
    expect(getLocalStorage(STORAGE_AUTH_JWT_KEY, null)).toBe('a-token');
  });
});

import { startAuthentication, startRegistration, WebAuthnAbortService } from '@simplewebauthn/browser';
import { api, ApiError } from './api';
import { deviceName } from './device';
import type { Reward, Unlock } from './types';

function friendly(e: unknown): never {
  if (e instanceof ApiError) throw e;
  const name = (e as Error)?.name;
  if (name === 'NotAllowedError' || name === 'AbortError') throw new ApiError(0, 'Biometria cancelada.', 'CANCELLED');
  if (name === 'InvalidStateError') throw new ApiError(0, 'Este aparelho já está cadastrado.', 'EXISTS');
  throw new ApiError(0, 'Não foi possível usar a biometria neste aparelho.', 'UNSUPPORTED');
}

/** Desbloqueia (ou faz login) com Face ID / Touch ID / digital. */
export async function passkeyUnlock(): Promise<Unlock> {
  const { options, challengeId } = await api('/auth/passkey/auth/options', { body: {} });
  let response;
  try {
    response = await startAuthentication({ optionsJSON: options });
  } catch (e) {
    friendly(e);
  }
  const r = await api<{ unlock: Unlock }>('/auth/passkey/auth/verify', { body: { challengeId, response } });
  return r.unlock;
}

export async function passkeyRegister(): Promise<Reward | null> {
  const { options, challengeId } = await api('/auth/passkey/register/options', { body: {} });
  let response;
  try {
    response = await startRegistration({ optionsJSON: options });
  } catch (e) {
    friendly(e);
  }
  const r = await api<{ reward: Reward }>('/auth/passkey/register/verify', { body: { challengeId, response, deviceName: deviceName() } });
  return r.reward;
}

/** Cancela um pedido de biometria pendente (ex.: usuário trocou para senha). */
export function cancelPasskey() {
  WebAuthnAbortService.cancelCeremony();
}

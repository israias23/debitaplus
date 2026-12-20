const ua = typeof navigator !== 'undefined' ? navigator.userAgent : '';
export const isIOS = /iPhone|iPad|iPod/.test(ua) || (ua.includes('Mac') && 'ontouchend' in document);
export const isAndroid = /Android/.test(ua);
export const bioLabel = isIOS ? 'Face ID' : isAndroid ? 'digital' : 'biometria';
export const bioLabelLong = isIOS ? 'Face ID / Touch ID' : isAndroid ? 'digital ou rosto' : 'biometria do aparelho';
export function deviceName() {
  if (isIOS) return /iPad/.test(ua) ? 'iPad' : 'iPhone';
  if (isAndroid) return 'Android';
  if (/Mac/.test(ua)) return 'Mac';
  if (/Windows/.test(ua)) return 'Windows';
  return 'Este aparelho';
}
export function haptic(pattern: number | number[] = 10) {
  try {
    navigator.vibrate?.(pattern);
  } catch {
    /* iOS não suporta vibração via web */
  }
}
export async function platformAuthAvailable() {
  try {
    return !!window.PublicKeyCredential && (await PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable());
  } catch {
    return false;
  }
}

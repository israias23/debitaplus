// Gera um par de chaves VAPID para notificações push.
// A pública vai em VAPID_PUBLIC_KEY (wrangler.jsonc); a privada (JWK) vai como segredo:
//   npx wrangler secret put VAPID_PRIVATE_JWK
const { subtle } = globalThis.crypto;
const k = await subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']);
const pub = Buffer.from(await subtle.exportKey('raw', k.publicKey)).toString('base64url');
console.log('VAPID_PUBLIC_KEY=' + pub);
console.log('VAPID_PRIVATE_JWK=' + JSON.stringify(await subtle.exportKey('jwk', k.privateKey)));

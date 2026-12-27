// What Sig Network does with its root key, done here with a published TEST key, so that the tests need no network.
import { secp256k1 } from '@noble/curves/secp256k1.js';
import { keccak_256 } from '@noble/hashes/sha3.js';

export const hex = (b) => Buffer.from(b).toString('hex');
export const bytes = (h) => Uint8Array.from(Buffer.from(h.replace(/^0x/, ''), 'hex'));
export const text = (s, n) => { const b = new Uint8Array(n); b.set(new TextEncoder().encode(s)); return b; };
const N = secp256k1.Point.Fn.ORDER;
export const ORDER = N;

// Root key, sender and expected results: sig-net/midnight-integration, commit 9f7aae02,
// packages/signet-midnight/tests/epsilon-derivation.test.ts, lines 27 to 107.
export const ROOT_SECRET = BigInt('0x' + '11'.repeat(32));
export const REQUESTER = 'abf32e141d471192a834779b0a8960aa05a7f94534564f477420eef80f588c48';
export const PUBLISHED = {
  root: '4f355bdcb7cc0af728ef3cceb9615d90684bb5b2ca5f859ab0f0b704075871aa385b6b1b8ead809ca67454d9683fcf2ba03456d6fe2c4abe2b07f0fbdbb2f1c1',
  responseKey: 'a54b896fdab847390fa4fa6f30cd1a55d3913e60fa7e904e85efc21296e150c87d586a3697da37a18ff8a0b0acd793eb852d48f5d0faa5d2c9842f8365e6cfd1',
  otherPath: '5f1d2c3b4a59687766554433221100ffeeddccbbaa99887766554433221100aa',
  otherKey: '0c571b89b52843caf3e1b20617bc365eff2c679d7c56d128f1469510a1caddbfd6bfe30677258602eb926eb17da134f3dda2890ab2895e7f844cb8eaa21b561c',
};

export const HEAD = 'sig.network derivation:2:';
export const addressText = (path) => `${HEAD}bidirectional:midnight:mainnet:${REQUESTER}:${hex(path)}`;
export const responseKeyText = () => `${HEAD}attestation:midnight:mainnet:${REQUESTER}`;
export const epsilon = (t) => BigInt('0x' + hex(keccak_256(new TextEncoder().encode(t))));
export const secretFor = (t) => (ROOT_SECRET + epsilon(t)) % N;
export const pointOf = (secret) => secp256k1.Point.BASE.multiply(secret).toAffine();
export const pointHex = ({ x, y }) => [x, y].map((v) => v.toString(16).padStart(64, '0')).join('');
export const compactPoint = (p) => ({ x: p.x, y: p.y, identity: false });
export const addressOf = (path) => keccak_256(bytes(pointHex(pointOf(secretFor(addressText(path)))))).slice(12);

const scalarBytes = (v) => v.toString(16).padStart(64, '0');
export function sign(secret, digest) {
  const s = secp256k1.sign(digest, bytes(scalarBytes(secret)), { prehash: false, format: 'recovered' });
  const sig = secp256k1.Signature.fromBytes(s, 'recovered');
  const point = sig.recoverPublicKey(digest).toAffine();
  if (point.x !== pointOf(secret).x) throw new Error('signature does not recover');
  const y = secp256k1.Point.fromHex((sig.recovery % 2 ? '03' : '02') + scalarBytes(sig.r)).toAffine().y;
  return { r: sig.r, y, s: sig.s, v: sig.recovery };
}

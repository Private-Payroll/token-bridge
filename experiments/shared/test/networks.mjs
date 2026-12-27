// The two external chains: their tokens, the caller's transaction fields, and the transaction that Sig Network signs.
import { sha256 } from '@noble/hashes/sha2.js';
import { Transaction } from 'ethers';
import { bytes, hex } from './keys.mjs';

const word = (h) => h.replace(/^0x/, '').padStart(64, '0');
export const calldata = (o) => hex(o.selector) + o.words.slice(0, Number(o.wordCount)).map(hex).join('');

export const ethereum = {
  name: 'ethereum', chainId: 1n, start: 1_800_000_000,
  tokens: [
    { name: 'USDC', address: bytes('a0b86991c6218b36c1d19d4a2e9eb0ce3606eb48'), returnsValue: true, minAmount: 1_000_000n },
    { name: 'USDT', address: bytes('dac17f958d2ee523a2206206994597c13d831ec7'), returnsValue: false, minAmount: 1_000_000n }],
  // USDC returns the word 1. USDT returns nothing.
  output: (t) => (t.returnsValue ? Uint8Array.from([1, ...new Uint8Array(31)]) : new Uint8Array(0)),
  fields: (n, _now, more = {}) => ({ nonce: BigInt(n), maxPriorityFeePerGas: 1_000_000_000n, maxFeePerGas: 20_000_000_000n, gasLimit: 100_000n, ...more }),
  unsigned(o, f) {
    const tx = Transaction.from({ type: 2, chainId: 1, nonce: Number(f.nonce), maxPriorityFeePerGas: f.maxPriorityFeePerGas,
      maxFeePerGas: f.maxFeePerGas, gasLimit: f.gasLimit, to: '0x' + hex(o.target), value: 0, data: '0x' + calldata(o), accessList: [] });
    return { bytes: tx.unsignedSerialized.slice(2), hash: tx.unsignedHash.slice(2), tx };
  },
  signed(u, { r, s, v }) {
    u.tx.signature = { r: '0x' + r.toString(16).padStart(64, '0'), s: '0x' + s.toString(16).padStart(64, '0'), v: 27 + v };
    return { bytes: u.tx.serialized.slice(2), id: u.tx.hash.slice(2), from: u.tx.from.slice(2).toLowerCase() };
  },
};

// Protobuf, by the field numbers of tronprotocol's Tron.proto and smart_contract.proto. Zero values are left out.
const varint = (v) => { const out = []; let n = BigInt(v); do { const b = Number(n & 127n); n >>= 7n; out.push(n ? b | 128 : b); } while (n); return out; };
const number = (field, v) => (BigInt(v) === 0n ? [] : [...varint(field << 3), ...varint(v)]);
const part = (field, b) => [...varint((field << 3) | 2), ...varint(b.length), ...b];

export const tron = {
  name: 'tron', chainId: undefined, start: 1_800_000_000,
  tokens: [{ name: 'USDT', address: bytes('a614f803b6fd780986a42c78ec9c7f77e6ded13c'), returnsValue: true, minAmount: 1_000_000n }],
  // USDT on Tron returns the word 0 when the transfer worked.
  output: () => new Uint8Array(32),
  fields: (n, now, more = {}) => ({ refBlockBytes: bytes('1a2b'), refBlockHash: bytes('0102030405060708'), timestamp: BigInt(now) * 1000n,
    expiration: BigInt(now + 3600 + n), feeLimit: 30_000_000n, ...more }),
  unsigned(o, f, owner) {
    const enc = (s) => [...new TextEncoder().encode(s)];
    const trigger = [...part(1, [0x41, ...owner]), ...part(2, [0x41, ...o.target]), ...part(4, bytes(calldata(o)))];
    const any = [...part(1, enc('type.googleapis.com/protocol.TriggerSmartContract')), ...part(2, trigger)];
    const raw = Uint8Array.from([...part(1, f.refBlockBytes), ...part(4, f.refBlockHash), ...number(8, f.expiration * 1000n),
      ...part(11, [...number(1, 31), ...part(2, any)]), ...number(14, f.timestamp), ...number(18, f.feeLimit)]);
    return { bytes: hex(raw), hash: hex(sha256(raw)) };
  },
  signed: (u, { r, s, v }) => ({ bytes: word(r.toString(16)) + word(s.toString(16)) + (27 + v).toString(16), id: u.hash }),
};

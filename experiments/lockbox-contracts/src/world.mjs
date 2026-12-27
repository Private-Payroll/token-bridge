// The lockbox, its two contracts on Midnight and the stand-in signer, on one clock.
import { ZeroAddress } from 'ethers';
import * as k from '../../shared/src/keys.mjs';
import { EXECUTED, FAILED, answer, machine } from '../../shared/src/machine.mjs';
import * as networks from '../../shared/src/networks.mjs';
import { compile, outside } from '../../shared/src/outside.mjs';

const { bytes, hex } = k;
const here = new URL('../outside/', import.meta.url).pathname;
const code = compile(process.env.OUTSIDE ?? here, ['Lockbox.sol', 'LockboxWithRescue.sol']);
export const lockboxAbi = code.Lockbox.abi;
export const DEPLOYER = '0x' + 'd0'.repeat(20);
export const TRUE = Uint8Array.from([1, ...new Uint8Array(31)]); // a word of 1, as the signers hash it
const root = k.pointOf(k.ROOT_SECRET);
export const ROOT = [root.x, 27 + Number(root.y & 1n), '0x' + k.ASKER];
const must = (r, what) => { if (!r.ok) throw new Error(`${what}: ${r.why}`); return r; };

// Calls to one contract outside, by name, from any address.
export const at = (out, abi, to) => {
  const call = (from, name, args = [], value = 0n) => out.call(from, to, abi.encodeFunctionData(name, args), value);
  return { to, abi, call, read: async (name, args = []) => {
    const r = abi.decodeFunctionResult(name, must(await call(DEPLOYER, name, args), name).back); return r.length === 1 ? r[0] : r; } };
};

export async function outsideWorld(clock, { limits = [], other = 0n, kind = 'Lockbox', more = [], tron = false } = {}) {
  const out = await outside(clock, { tron });
  await out.fund(DEPLOYER, 10n ** 24n);
  const create = async (name, args = []) =>
    out.call(DEPLOYER, null, code[name].code + code[name].abi.encodeDeploy(args).slice(2));
  const values = [...ROOT, limits.map(([t]) => t), limits.map(([, l]) => l), other, ...more];
  const box = at(out, code[kind].abi, must(await create(kind, values), 'the lockbox').made);
  // A test token, at the real token's address if one is given.
  const token = async (name, where) => {
    let to = must(await create(name), name).made;
    if (where) { await out.putCode(where, await out.codeAt(to)); to = where; }
    return at(out, code[name].abi, to);
  };
  return { out, box, create, token, values, code };
}

// One bridge, whole. For Ethereum the signers' signed bytes are run as they are. Tron has no machine here: the same
// call is made from the same address, and the Tron transaction around it is only built and signed.
export async function bridge(name, options) {
  const net = networks[name];
  const clock = { now: net.start };
  const o = await outsideWorld(clock, { ...options, tron: name === 'tron' });
  const chain = net.chainId === undefined ? [] : [net.chainId];
  const w = await machine({ design: 'lockbox-contracts', network: name, now: net.start, called: ['ask', 'withdraw', 'sendAgain'],
    made: [{ bytes: bytes(k.ASKER) }, k.compactPoint(root), ...chain, bytes(o.box.to)] });
  Object.defineProperty(clock, 'now', { get: () => w.now });
  let height = 21_000_000n;

  // What the signers do with a stored request: rebuild its transaction, sign it, and somebody sends it.
  const orderOf = (id) => {
    const r = w.askerState().requests.lookup(id); const c = r.txParams.calldata.value;
    return { path: r.path, target: r.txParams.to ?? r.txParams.contractAddress.slice(1), selector: c.selector, wordCount: c.noWords, words: c.words };
  };
  const signed = (id, f) => {
    const order = orderOf(id); const owner = k.addressOf(order.path);
    const u = net.unsigned(order, f, owner);
    return { order, owner, u, s: net.signed(u, k.sign(k.secretFor(k.addressText(order.path)), bytes(u.hash))) };
  };
  const carry = async (id, f) => {
    const { order, owner, s } = signed(id, f);
    const r = name === 'ethereum' ? await o.out.send(s.bytes)
      : await o.out.call('0x' + hex(owner), '0x' + hex(order.target), '0x' + networks.calldata(order));
    return { ...r, answer: answer(id, r.ok ? EXECUTED : FAILED, height++, r.ok ? TRUE : undefined) };
  };
  return { ...o, w, net, orderOf, signed, carry, limits: options?.limits, zero: ZeroAddress };
}

// The lockbox, its two contracts on Midnight and the mock Signer, on one clock.
import { ZeroAddress } from 'ethers';
import * as k from '../../shared/test/keys.mjs';
import { EXECUTED, FAILED, attest, runtime } from '../../shared/test/midnight.mjs';
import * as networks from '../../shared/test/networks.mjs';
import { compile, localEvm } from '../../shared/test/evm.mjs';

const { bytes, hex } = k;
const here = new URL('../solidity/', import.meta.url).pathname;
const code = compile(process.env.SOLIDITY ?? here, ['Lockbox.sol', 'LockboxWithRecovery.sol']);
export const lockboxAbi = code.Lockbox.abi;
export const DEPLOYER = '0x' + 'd0'.repeat(20);
export const TRUE = Uint8Array.from([1, ...new Uint8Array(31)]); // a word of 1, as Sig Network hashes it
const root = k.pointOf(k.ROOT_SECRET);
export const ROOT = [root.x, 27 + Number(root.y & 1n), '0x' + k.REQUESTER];
const mustSucceed = (r, what) => { if (!r.ok) throw new Error(`${what}: ${r.reason}`); return r; };

// Calls one deployed contract by function name, from any address.
export const contractAt = (evm, abi, to) => {
  const call = (from, name, args = [], value = 0n) => evm.call(from, to, abi.encodeFunctionData(name, args), value);
  return { to, abi, call, read: async (name, args = []) => {
    const r = abi.decodeFunctionResult(name, mustSucceed(await call(DEPLOYER, name, args), name).returnData); return r.length === 1 ? r[0] : r; } };
};

export async function deployLockbox(clock, { limits = [], defaultLimit = 0n, contract = 'Lockbox', more = [], tron = false } = {}) {
  const evm = await localEvm(clock, { tron });
  await evm.fund(DEPLOYER, 10n ** 24n);
  const create = async (name, args = []) =>
    evm.call(DEPLOYER, null, code[name].code + code[name].abi.encodeDeploy(args).slice(2));
  const constructorArgs = [...ROOT, limits.map(([t]) => t), limits.map(([, l]) => l), defaultLimit, ...more];
  const box = contractAt(evm, code[contract].abi, mustSucceed(await create(contract, constructorArgs), 'the lockbox').created);
  // A mock token, at the real token's address if one is given.
  const token = async (name, where) => {
    let to = mustSucceed(await create(name), name).created;
    if (where) { await evm.putCode(where, await evm.codeAt(to)); to = where; }
    return contractAt(evm, code[name].abi, to);
  };
  return { evm, box, create, token, constructorArgs, code };
}

// One complete bridge. For Ethereum the signed bytes are executed as they are. There is no Tron VM here: the same
// call is made from the same address, and the Tron transaction around it is only built and signed.
export async function bridge(name, options) {
  const net = networks[name];
  const clock = { now: net.start };
  const o = await deployLockbox(clock, { ...options, tron: name === 'tron' });
  const chain = net.chainId === undefined ? [] : [net.chainId];
  const w = await runtime({ design: 'lockbox-contracts', network: name, now: net.start, called: ['requestCredit', 'withdraw', 'resubmitWithdrawal'],
    constructorArgs: [{ bytes: bytes(k.REQUESTER) }, k.compactPoint(root), ...chain, bytes(o.box.to)] });
  Object.defineProperty(clock, 'now', { get: () => w.now });
  let height = 21_000_000n;

  // What Sig Network does with a stored request: rebuild its transaction and sign it. Then someone sends it.
  const orderOf = (id) => {
    const r = w.requesterState().requests.lookup(id); const c = r.txParams.calldata.value;
    return { path: r.path, target: r.txParams.to ?? r.txParams.contractAddress.slice(1), selector: c.selector, wordCount: c.noWords, words: c.words };
  };
  const signed = (id, f) => {
    const order = orderOf(id); const owner = k.addressOf(order.path);
    const u = net.unsigned(order, f, owner);
    return { order, owner, u, s: net.signed(u, k.sign(k.secretFor(k.addressText(order.path)), bytes(u.hash))) };
  };
  const relay = async (id, f) => {
    const { order, owner, s } = signed(id, f);
    const r = name === 'ethereum' ? await o.evm.send(s.bytes)
      : await o.evm.call('0x' + hex(owner), '0x' + hex(order.target), '0x' + networks.calldata(order));
    return { ...r, attestation: attest(id, r.ok ? EXECUTED : FAILED, height++, r.ok ? TRUE : undefined) };
  };
  return { ...o, w, net, orderOf, signed, relay, limits: options?.limits, zero: ZeroAddress };
}

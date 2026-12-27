// A requester, its token contract and the mock Signer, run together in the published Compact runtime. No network and no proof.
import { existsSync, readFileSync } from 'node:fs';
import * as rt from '@midnight-ntwrk/compact-runtime';
import { REQUESTER, responseKeyText, bytes, hex, secretFor, sign } from './keys.mjs';

const at = (p) => new URL(`../../${process.env.BUILD ?? 'build'}/` + p, import.meta.url);
const load = (p) => import(at(p + '/contract/index.js'));
const NO_CALLER = '0'.repeat(64);
export const TOKEN = '5b'.repeat(32);
export const SIGNER = '7c'.repeat(32);
export const EXECUTED = 0, FAILED = 1, UNVIABLE = 2;
const attestations = await load('shared/mocks/attestations');

// A called contract is matched to its verifier key by the runtime, so those keys are real.
function withKeys(module, state, folder, circuits) {
  const expectedVk = {};
  for (const c of circuits) {
    const file = at(`keys/${folder}/${c}.verifier`);
    if (!existsSync(file)) throw new Error(`missing ${file.pathname}: run build.sh first`);
    const op = new rt.ContractOperation();
    op.verifierKey = new Uint8Array(readFileSync(file));
    state.setOperation(c, op);
    expectedVk[c] = rt.verifierKeyHashOf(op.verifierKey);
  }
  return { Contract: module.Contract, circuitSignatures: module.circuitSignatures, expectedVk };
}

// `design` is the folder, `constructorArgs` the arguments of the token contract's constructor, `called` its circuits that the requester calls.
export async function runtime({ design, network, constructorArgs, called, now }) {
  const at = `${design}/${network}`;
  const [requesterModule, tokenModule, signerModule] =
    await Promise.all([load(`${at}/requester`), load(`${at}/token`), load('shared/mocks/signer')]);
  const start = async (module, ...args) =>
    (await new module.Contract({}).initialState(rt.createConstructorContext(undefined, NO_CALLER), ...args)).currentContractState;
  const state = { [REQUESTER]: await start(requesterModule), [TOKEN]: await start(tokenModule, ...constructorArgs), [SIGNER]: await start(signerModule) };
  const modules = {
    [TOKEN]: withKeys(tokenModule, state[TOKEN], `${at}/token`, called),
    [SIGNER]: withKeys(signerModule, state[SIGNER], 'shared/mocks/signer', ['signBidirectional']),
  };
  const w = { now, state, requesterModule, tokenModule, signerRef: { bytes: bytes(SIGNER) }, tokenRef: { bytes: bytes(TOKEN) } };

  // Runs one circuit and keeps what it changed. A rejected call changes nothing.
  async function call(address, module, circuit, args, { via } = {}) {
    const ctx = rt.createCircuitContext({
      circuitId: circuit, contractAddress: address, coinPublicKeyOrZswapState: NO_CALLER, contractState: state[address],
      privateState: undefined, time: w.now, parentBlockHash: 'de'.repeat(32),
      crossContract: {
        stateProvider: { getContractState: async (_block, a) => state[a] },
        moduleProvider: { resolve: (a) => (modules[a] ? async () => modules[a] : undefined) } } });
    const c = new module.Contract({});
    const r = await c.circuits[circuit](ctx, ...args);
    const effects = {};
    for (const step of r.context.callProofDataTrace) {
      const e = step.finalQueryContext.effects;
      (effects[step.contractAddress] ??= []).push({ circuit: step.circuitId, mints: e.unshieldedMints, inputs: e.unshieldedInputs, sent: e.claimedUnshieldedSpends });
    }
    for (const [a, q] of Object.entries(r.context.queryContexts)) state[a].data = q.state;
    w.last = { circuit, trace: r.context.callProofDataTrace, effects };
    return r.result;
  }
  w.requester = (circuit, ...args) => call(REQUESTER, requesterModule, circuit, args);
  w.token = (circuit, ...args) => call(TOKEN, tokenModule, circuit, args);
  w.requesterState = () => requesterModule.ledger(state[REQUESTER].data);
  w.tokenState = () => tokenModule.ledger(state[TOKEN].data);
  w.signerState = () => signerModule.ledger(state[SIGNER].data);
  const effectsOf = (kind) => (w.last.effects[TOKEN] ?? []).flatMap((e) => [...e[kind].entries()]);
  // Each entry names the token type: a mint by its domain, a transfer out also by its recipient.
  w.minted = () => effectsOf('mints').map(([domain, amount]) => ({ domain: String(domain), amount: BigInt(amount) }));
  w.received = () => effectsOf('inputs').map(([type, amount]) => ({ type: type.raw, amount: BigInt(amount) }));
  w.sent = () => effectsOf('sent').map(([[type, to], amount]) => ({ type: type.raw, to: to.address, amount: BigInt(amount) }));
  return w;
}

// The signed attestation, as Sig Network posts it (big endian) and as a circuit reads it (little endian r and s).
export function attest(requestId, outputKind, height, output = new Uint8Array(0), secret = secretFor(responseKeyText())) {
  const outputHash = output.length === 32 ? attestations.pureCircuits.hashOfWord(output) : attestations.pureCircuits.hashOfNothing();
  const size = BigInt(output.length);
  const digest = attestations.pureCircuits.digest(requestId, height, outputKind, size, outputHash);
  const { r, y, s, v } = sign(secret, digest);
  const big = (n) => bytes(n.toString(16).padStart(64, '0'));
  const posted = { requestId, blockHeight: height, outputKind, serializedOutputLength: size, outputHash, digest,
    signature: { bigR: { x: big(r), y: big(y) }, s: big(s), recoveryId: BigInt(v) } };
  const forCircuit = { ...posted, signature: { ...posted.signature,
    bigR: { ...posted.signature.bigR, x: big(r).reverse() }, s: big(s).reverse() } };
  return { posted, forCircuit };
}

// What a circuit did with public tokens: one mint of this type and amount to this user, or one amount received.
const only = (list, one) => list.length === 1 && Object.entries(one).every(([key, v]) => list[0][key] === v);
export const tokenTypeOf = (domain) => rt.rawTokenType(domain, TOKEN);
export const mintedTo = (w, domain, amount, user) => only(w.minted(), { domain: hex(domain), amount })
  && only(w.sent(), { type: tokenTypeOf(domain), to: hex(user.bytes), amount });
export const received = (w, type, amount) => only(w.received(), { type, amount }) && w.minted().length === 0;

export const checks = { passed: 0, failed: 0 };
export function check(name, ok) { ok ? checks.passed++ : checks.failed++; console.log(ok ? 'ok  ' : 'FAIL', name); }
export async function rejects(name, message, run) {
  let thrown = 'no error';
  try { await run(); } catch (e) { thrown = e.message; }
  check(`rejects: ${name}: "${message}"`, thrown.includes(message));
  if (!thrown.includes(message)) console.log('     got:', thrown);
}

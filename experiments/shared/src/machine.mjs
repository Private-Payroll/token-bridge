// An asker, its token contract and the stand-in Signer, run together in the published Compact runtime. No network and no proof.
import { existsSync, readFileSync } from 'node:fs';
import * as rt from '@midnight-ntwrk/compact-runtime';
import { ASKER, answerText, bytes, hex, secretFor, sign } from './keys.mjs';

const at = (p) => new URL(`../../${process.env.BUILD ?? 'build'}/` + p, import.meta.url);
const load = (p) => import(at(p + '/contract/index.js'));
const NOBODY = '0'.repeat(64);
export const TOKEN = '5b'.repeat(32);
export const SIGNER = '7c'.repeat(32);
export const EXECUTED = 0, FAILED = 1, UNVIABLE = 2;
const answers = await load('shared/stand-in/answers');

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

// `design` is the folder, `made` the token contract's constructor values, `called` its circuits that the asker calls.
export async function machine({ design, network, made, called, now }) {
  const at = `${design}/${network}`;
  const [askerModule, tokenModule, signerModule] =
    await Promise.all([load(`${at}/asker`), load(`${at}/token`), load('shared/stand-in/signer')]);
  const start = async (module, ...args) =>
    (await new module.Contract({}).initialState(rt.createConstructorContext(undefined, NOBODY), ...args)).currentContractState;
  const state = { [ASKER]: await start(askerModule), [TOKEN]: await start(tokenModule, ...made), [SIGNER]: await start(signerModule) };
  const modules = {
    [TOKEN]: withKeys(tokenModule, state[TOKEN], `${at}/token`, called),
    [SIGNER]: withKeys(signerModule, state[SIGNER], 'shared/stand-in/signer', ['signBidirectional']),
  };
  const w = { now, state, askerModule, tokenModule, signerRef: { bytes: bytes(SIGNER) }, tokenRef: { bytes: bytes(TOKEN) } };

  // Runs one circuit and keeps what it changed. A refusal changes nothing.
  async function call(address, module, circuit, args, { via } = {}) {
    const ctx = rt.createCircuitContext({
      circuitId: circuit, contractAddress: address, coinPublicKeyOrZswapState: NOBODY, contractState: state[address],
      privateState: undefined, time: w.now, parentBlockHash: 'de'.repeat(32),
      crossContract: {
        stateProvider: { getContractState: async (_block, a) => state[a] },
        moduleProvider: { resolve: (a) => (modules[a] ? async () => modules[a] : undefined) } } });
    const c = new module.Contract({});
    const r = await c.circuits[circuit](ctx, ...args);
    const effects = {};
    for (const step of r.context.callProofDataTrace) {
      const e = step.finalQueryContext.effects;
      (effects[step.contractAddress] ??= []).push({ circuit: step.circuitId, mints: e.unshieldedMints, inputs: e.unshieldedInputs, given: e.claimedUnshieldedSpends });
    }
    for (const [a, q] of Object.entries(r.context.queryContexts)) state[a].data = q.state;
    w.last = { circuit, trace: r.context.callProofDataTrace, effects };
    return r.result;
  }
  w.asker = (circuit, ...args) => call(ASKER, askerModule, circuit, args);
  w.token = (circuit, ...args) => call(TOKEN, tokenModule, circuit, args);
  w.askerState = () => askerModule.ledger(state[ASKER].data);
  w.tokenState = () => tokenModule.ledger(state[TOKEN].data);
  w.signerState = () => signerModule.ledger(state[SIGNER].data);
  const seen = (what) => (w.last.effects[TOKEN] ?? []).flatMap((e) => [...e[what].entries()]);
  // Each entry names the kind, for a creation by its domain, and for a gift also who gets it.
  w.minted = () => seen('mints').map(([domain, amount]) => ({ domain: String(domain), amount: BigInt(amount) }));
  w.taken = () => seen('inputs').map(([kind, amount]) => ({ kind: kind.raw, amount: BigInt(amount) }));
  w.given = () => seen('given').map(([[kind, to], amount]) => ({ kind: kind.raw, to: to.address, amount: BigInt(amount) }));
  return w;
}

// The signed answer, as the signers post it (big endian) and as a circuit reads it (little endian r and s).
export function answer(requestId, kind, height, output = new Uint8Array(0), secret = secretFor(answerText())) {
  const outputHash = output.length === 32 ? answers.pureCircuits.hashOfWord(output) : answers.pureCircuits.hashOfNothing();
  const size = BigInt(output.length);
  const digest = answers.pureCircuits.digest(requestId, height, kind, size, outputHash);
  const { r, y, s, v } = sign(secret, digest);
  const big = (n) => bytes(n.toString(16).padStart(64, '0'));
  const posted = { requestId, blockHeight: height, outputKind: kind, serializedOutputLength: size, outputHash, digest,
    signature: { bigR: { x: big(r), y: big(y) }, s: big(s), recoveryId: BigInt(v) } };
  const forCircuit = { ...posted, signature: { ...posted.signature,
    bigR: { ...posted.signature.bigR, x: big(r).reverse() }, s: big(s).reverse() } };
  return { posted, forCircuit };
}

// What a circuit did with public tokens: one creation of this kind and amount for this person, or one amount taken in.
const only = (list, one) => list.length === 1 && Object.entries(one).every(([key, v]) => list[0][key] === v);
export const kindOf = (domain) => rt.rawTokenType(domain, TOKEN);
export const created = (w, domain, amount, person) => only(w.minted(), { domain: hex(domain), amount })
  && only(w.given(), { kind: kindOf(domain), to: hex(person.bytes), amount });
export const taken = (w, kind, amount) => only(w.taken(), { kind, amount }) && w.minted().length === 0;

export const checks = { passed: 0, failed: 0 };
export function check(name, ok) { ok ? checks.passed++ : checks.failed++; console.log(ok ? 'ok  ' : 'FAIL', name); }
export async function refused(name, message, run) {
  let said = 'nothing'; try { await run(); } catch (e) { said = e.message; }
  check(`refused: ${name}: "${message}"`, said.includes(message));
  if (!said.includes(message)) console.log('     it said:', said);
}

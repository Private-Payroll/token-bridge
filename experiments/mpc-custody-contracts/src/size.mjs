// How fast the two states grow. The signers ignore an asking contract above 7 MiB. Usage: node src/size.mjs ethereum|tron
import * as networks from './networks.mjs';
import { ASKER, bytes } from './keys.mjs';
import { EXECUTED, TOKEN, answer, world } from './world.mjs';

const net = networks[process.argv[2] ?? 'ethereum'];
const w = await world({ network: net.name, chainId: net.chainId, tokens: net.tokens, now: net.start });
await w.asker('pair', w.tokenRef);
const size = (a = ASKER) => w.state[a].serialize().length;
const marks = [100, 200, 400];
let done = 0, last = size();
console.log(`${net.name}: ${last} bytes with no request, verifier keys not counted`);
for (const m of marks) {
  const from = done;
  for (; done < m; done++) {
    const person = { bytes: crypto.getRandomValues(new Uint8Array(32)) };
    await w.asker('count', w.signerRef, BigInt(w.now), net.tokens.at(-1).address, 25_000_000n + BigInt(done), person, 0n, net.fields(done, w.now));
  }
  const s = size();
  console.log(`${net.name}: ${done} requests, ${s} bytes, ${Math.round((s - last) / (done - from))} for each new one, so 7 MiB holds about ${Math.floor(7340032 / (s / done))}`);
  last = s;
}

// The permanent records, all in the token contract.
const usdt = net.tokens.at(-1).address;
const each = async (times, step) => { const from = size(TOKEN); for (let i = 0; i < times; i++) await step(i); return Math.round((size(TOKEN) - from) / times); };
const person = { bytes: bytes('33'.repeat(32)) };
const secretOf = (i) => bytes((i + 1).toString(16).padStart(64, '0'));
const ids = [];
for (let i = 0; i < 60; i++) ids.push(await w.asker('count', w.signerRef, BigInt(w.now), usdt, 1_000_000n + BigInt(i), person, 0n, net.fields(2, w.now)));
const deposit = await each(60, (i) => w.token('mint', answer(ids[i], EXECUTED, 9n, net.output(net.tokens.at(-1))).forCircuit, usdt, 1_000_000n + BigInt(i), person, 0n, net.fields(2, w.now)));
const ticket = await each(60, (i) => w.token('ticket', person, BigInt(i), bytes('ab'.repeat(20)), BigInt(w.now + 600)));
const withdrawal = await each(60, (i) => w.asker('withdraw', w.signerRef, BigInt(w.now), usdt, 1n, bytes('ab'.repeat(20)), person, secretOf(i), net.fields(0, w.now)));
console.log(`${net.name}: token contract: ${deposit} bytes for each deposit, ${withdrawal} for each withdrawal with a lane of its own, ${ticket} for each ticket not yet used`);

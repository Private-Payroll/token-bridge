// How fast the two states grow, and for Ethereum what each transfer costs. The signers ignore an asking contract above 7 MiB. Usage: node src/size.mjs ethereum|tron
import { Wallet } from 'ethers';
import { compile, outside } from '../../shared/src/outside.mjs';
import * as networks from '../../shared/src/networks.mjs';
import { ASKER, bytes } from '../../shared/src/keys.mjs';
import { EXECUTED, TOKEN, answer } from '../../shared/src/machine.mjs';
import { world } from './world.mjs';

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

if (net.name === 'ethereum') {
  // The same kinds of transaction as the signers sign, with an ordinary token as OpenZeppelin publishes it. A real token's own work comes on top.
  const out = await outside(w);
  const { abi, code } = compile('', []).PlainToken;
  const [owner, lane] = ['77', '78'].map((b) => new Wallet('0x' + b.repeat(32)));
  for (const { address } of [owner, lane]) await out.fund(address, 10n ** 20n);
  const token = (await out.call('0x' + 'd0'.repeat(20), null, code)).made;
  await out.call(owner.address, token, abi.encodeFunctionData('mint', [owner.address, 10n ** 12n]));
  const nonce = new Map();
  const send = async (what, who, name, args) => {
    const n = nonce.get(who) ?? 0; nonce.set(who, n + 1);
    const raw = await who.signTransaction({ type: 2, chainId: 1, nonce: n, maxFeePerGas: 20_000_000_000n, maxPriorityFeePerGas: 1n, gasLimit: 100_000n, to: token, data: abi.encodeFunctionData(name, args) });
    const r = await out.send(raw.slice(2));
    if (!r.ok) throw new Error(`${what}: ${r.why}`);
    console.log(`gas: ${what}: ${r.gas}`);
  };
  const [a, b] = ['c1', 'c2'].map((h) => '0x' + h.repeat(20));
  await send('transfer, to an address that holds none of the token', owner, 'transfer', [a, 5n]);
  await send('transfer, to one that holds some', owner, 'transfer', [a, 5n]);
  await send('approve, once for each lane and token', owner, 'approve', [lane.address, 2n ** 256n - 1n]);
  await send('transferFrom, to an address that holds none of the token', lane, 'transferFrom', [owner.address, b, 5n]);
  await send('transferFrom, to one that holds some', lane, 'transferFrom', [owner.address, b, 5n]);
}

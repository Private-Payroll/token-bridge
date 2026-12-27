// How fast the two states grow, and for Ethereum what each step costs outside. Usage: node src/size.mjs ethereum|tron
import { Wallet } from 'ethers';
import * as k from '../../shared/src/keys.mjs';
import { ASKER, bytes, hex } from '../../shared/src/keys.mjs';
import { EXECUTED, TOKEN, answer } from '../../shared/src/machine.mjs';
import { TRUE, bridge } from './world.mjs';

const name = process.argv[2] ?? 'ethereum';
const b = await bridge(name, { other: 10n ** 12n });
const { w, net, out, box } = b;
const P = w.tokenModule.pureCircuits;
await w.asker('pair', w.tokenRef);
const size = (a = ASKER) => w.state[a].serialize().length;
const secretOf = (i) => bytes((i + 1).toString(16).padStart(64, '0'));
const person = { bytes: bytes('33'.repeat(32)) };
const usdt = net.tokens.at(-1).address;
const f = (n) => net.fields(n, w.now, name === 'tron' ? {} : { gas: 200_000n });
const now = () => BigInt(w.now);

let done = 0, last = size();
console.log(`${name}: ${last} bytes with no request, verifier keys not counted`);
const ids = [];
for (const m of [100, 200, 400]) {
  const from = done;
  for (; done < m; done++) ids.push(await w.asker('ask', w.signerRef, now(), usdt, 25_000_000n, person, BigInt(done), now() + 3600n, secretOf(done), f(0)));
  const s = size();
  console.log(`${name}: ${done} requests, ${s} bytes, ${Math.round((s - last) / (done - from))} for each new one, so 7 MiB holds about ${Math.floor(7340032 / (s / done))}`);
  last = s;
}
const each = async (times, step) => { const from = size(TOKEN); for (let i = 0; i < times; i++) await step(i); return Math.round((size(TOKEN) - from) / times); };
const deposit = await each(60, (i) => w.token('mint', answer(ids[i], EXECUTED, 9n, TRUE).forCircuit, usdt, 25_000_000n, person, BigInt(i), now() + 3600n, P.takePath(P.commitment(secretOf(i))), f(0)));
const withdrawal = await each(60, (i) => w.asker('withdraw', w.signerRef, now(), usdt, 1n, bytes('ab'.repeat(20)), person, secretOf(1000 + i), f(0)));
console.log(`${name}: token contract: ${deposit} bytes for each deposit, ${withdrawal} for each withdrawal`);

if (name === 'ethereum') {
  // Whole signed transactions, with an ordinary token as OpenZeppelin publishes it. A real token's own work comes on top.
  const t = await b.token('PlainToken');
  const me = new Wallet('0x' + '77'.repeat(32));
  const mine = '0x' + me.address.slice(2).toLowerCase();
  await out.fund(mine, 10n ** 20n);
  await t.call(mine, 'mint', [mine, 10n ** 12n]);
  let nonce = 0;
  const send = async (what, to, data, value = 0n) => {
    const raw = await me.signTransaction({ type: 2, chainId: 1, nonce: nonce++, maxFeePerGas: 20_000_000_000n, maxPriorityFeePerGas: 1n, gasLimit: 1_000_000n, to, data, value });
    const r = await out.send(raw.slice(2));
    if (!r.ok) throw new Error(`${what}: ${r.why}`);
    console.log(`gas: ${what}: ${r.gas}`);
  };
  const carry = async (what, id) => { const r = await b.carry(id, f(0)); if (!r.ok) throw new Error(`${what}: ${r.why}`); console.log(`gas: ${what}: ${r.gas}`); };
  const path = (i) => '0x' + hex(P.takePath(P.commitment(secretOf(i))));
  const put = (i) => box.abi.encodeFunctionData('deposit', [t.to, 25_000_000n, '0x' + hex(person.bytes), path(i)]);
  const coin = 10n ** 16n;
  await send('approve', t.to, t.abi.encodeFunctionData('approve', [box.to, 10n ** 12n]));
  await send('deposit, the first of a token, with fee money', box.to, put(2000), coin);
  await send('deposit, any later one', box.to, put(2001), coin);
  await send('refund', box.to, box.abi.encodeFunctionData('refund', [1n, mine]));
  await carry('take, the first of a token', await w.asker('ask', w.signerRef, now(), bytes(t.to), 25_000_000n, person, 0n, now() + 3600n, secretOf(2000), f(0)));
  await send('deposit, one more', box.to, put(2002), coin);
  await carry('take, any later one', await w.asker('ask', w.signerRef, now(), bytes(t.to), 25_000_000n, person, 2n, now() + 3600n, secretOf(2002), f(0)));
  await send('take, again by anybody', box.to, box.abi.encodeFunctionData('take', [t.to, 25_000_000n, '0x' + hex(person.bytes), 2n, 0n]));
  for (const [what, i] of [['pay, to an address that holds none of the token', 2010], ['pay, to one that holds some', 2011]]) {
    const id = await w.asker('withdraw', w.signerRef, now(), bytes(t.to), 1_000_000n, bytes('c7'.repeat(20)), person, secretOf(i), f(0));
    await send('fee money for the next payment', '0x' + hex(k.addressOf(P.payPath(P.commitment(secretOf(i))))), '0x', coin);
    await carry(what, id);
  }
  const held = [...'Lockbox LockboxWithRescue'.split(' ')].map((n) => `${n} ${b.code[n].runtime.length / 2 - 1}`);
  console.log(`bytes of code outside: ${held.join(', ')}`);
}

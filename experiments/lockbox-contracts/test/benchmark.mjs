// How fast the two states grow, and for Ethereum what each step costs in gas. Usage: node test/benchmark.mjs ethereum|tron
import { Wallet } from 'ethers';
import * as k from '../../shared/test/keys.mjs';
import { REQUESTER, bytes, hex } from '../../shared/test/keys.mjs';
import { EXECUTED, TOKEN, attest } from '../../shared/test/midnight.mjs';
import { TRUE, bridge } from './fixtures.mjs';

const name = process.argv[2] ?? 'ethereum';
const b = await bridge(name, { defaultLimit: 10n ** 12n });
const { w, net, evm, box } = b;
const pure = w.tokenModule.pureCircuits;
await w.requester('pair', w.tokenRef);
const size = (a = REQUESTER) => w.state[a].serialize().length;
const secretOf = (i) => bytes((i + 1).toString(16).padStart(64, '0'));
const user = { bytes: bytes('33'.repeat(32)) };
const usdt = net.tokens.at(-1).address;
const txFields = (n) => net.fields(n, w.now, name === 'tron' ? {} : { gasLimit: 200_000n });
const now = () => BigInt(w.now);

let done = 0, last = size();
console.log(`${name}: ${last} bytes with no request, without verifier keys`);
const ids = [];
for (const m of [100, 200, 400]) {
  const from = done;
  for (; done < m; done++) ids.push(await w.requester('requestCredit', w.signerRef, now(), usdt, 25_000_000n, user, BigInt(done), now() + 3600n, secretOf(done), txFields(0)));
  const s = size();
  console.log(`${name}: ${done} requests, ${s} bytes, ${Math.round((s - last) / (done - from))} for each new one, so 7 MiB holds about ${Math.floor(7340032 / (s / done))}`);
  last = s;
}
const each = async (times, step) => { const from = size(TOKEN); for (let i = 0; i < times; i++) await step(i); return Math.round((size(TOKEN) - from) / times); };
const deposit = await each(60, (i) => w.token('mint', attest(ids[i], EXECUTED, 9n, TRUE).forCircuit, usdt, 25_000_000n, user, BigInt(i), now() + 3600n, pure.creditPath(pure.commitment(secretOf(i))), txFields(0)));
const withdrawal = await each(60, (i) => w.requester('withdraw', w.signerRef, now(), usdt, 1n, bytes('ab'.repeat(20)), user, secretOf(1000 + i), txFields(0)));
console.log(`${name}: token contract: ${deposit} bytes for each deposit, ${withdrawal} for each withdrawal`);

if (name === 'ethereum') {
  // Whole signed transactions, with an ordinary token as OpenZeppelin publishes it. A real token's own work comes on top.
  const t = await b.token('MockERC20');
  const me = new Wallet('0x' + '77'.repeat(32));
  const mine = '0x' + me.address.slice(2).toLowerCase();
  await evm.fund(mine, 10n ** 20n);
  await t.call(mine, 'mint', [mine, 10n ** 12n]);
  let nonce = 0;
  const send = async (what, to, data, value = 0n) => {
    const raw = await me.signTransaction({ type: 2, chainId: 1, nonce: nonce++, maxFeePerGas: 20_000_000_000n, maxPriorityFeePerGas: 1n, gasLimit: 1_000_000n, to, data, value });
    const r = await evm.send(raw.slice(2));
    if (!r.ok) throw new Error(`${what}: ${r.reason}`);
    console.log(`gas: ${what}: ${r.gas}`);
  };
  const relay = async (what, id) => { const r = await b.relay(id, txFields(0)); if (!r.ok) throw new Error(`${what}: ${r.reason}`); console.log(`gas: ${what}: ${r.gas}`); };
  const path = (i) => '0x' + hex(pure.creditPath(pure.commitment(secretOf(i))));
  const put = (i) => box.abi.encodeFunctionData('deposit', [t.to, 25_000_000n, '0x' + hex(user.bytes), path(i)]);
  const value = 10n ** 16n;
  await send('approve', t.to, t.abi.encodeFunctionData('approve', [box.to, 10n ** 12n]));
  await send('deposit, the first of a token, with gas funds', box.to, put(2000), value);
  await send('deposit, any later one', box.to, put(2001), value);
  await send('refund', box.to, box.abi.encodeFunctionData('refund', [1n, mine]));
  await relay('credit, the first of a token', await w.requester('requestCredit', w.signerRef, now(), bytes(t.to), 25_000_000n, user, 0n, now() + 3600n, secretOf(2000), txFields(0)));
  await send('deposit, one more', box.to, put(2002), value);
  await relay('credit, any later one', await w.requester('requestCredit', w.signerRef, now(), bytes(t.to), 25_000_000n, user, 2n, now() + 3600n, secretOf(2002), txFields(0)));
  await send('credit, again by anyone', box.to, box.abi.encodeFunctionData('credit', [t.to, 25_000_000n, '0x' + hex(user.bytes), 2n, 0n]));
  for (const [what, i] of [['pay, to an address that holds none of the token', 2010], ['pay, to one that holds some', 2011]]) {
    const id = await w.requester('withdraw', w.signerRef, now(), bytes(t.to), 1_000_000n, bytes('c7'.repeat(20)), user, secretOf(i), txFields(0));
    await send('gas funds for the next payment', '0x' + hex(k.addressOf(pure.payPath(pure.commitment(secretOf(i))))), '0x', value);
    await relay(what, id);
  }
  const held = [...'Lockbox LockboxWithRecovery'.split(' ')].map((n) => `${n} ${b.code[n].runtime.length / 2 - 1}`);
  console.log(`contract size in bytes: ${held.join(', ')}`);
}

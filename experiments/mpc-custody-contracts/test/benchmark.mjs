// How fast the two states grow, and for Ethereum what each transfer costs. Usage: node test/benchmark.mjs ethereum|tron
import { Wallet } from 'ethers';
import { compile, localEvm } from '../../shared/test/evm.mjs';
import * as networks from '../../shared/test/networks.mjs';
import { REQUESTER, bytes } from '../../shared/test/keys.mjs';
import { EXECUTED, TOKEN, attest } from '../../shared/test/midnight.mjs';
import { bridge } from './fixtures.mjs';

const net = networks[process.argv[2] ?? 'ethereum'];
const w = await bridge({ network: net.name, chainId: net.chainId, tokens: net.tokens, now: net.start });
await w.requester('pair', w.tokenRef);
const size = (a = REQUESTER) => w.state[a].serialize().length;
const marks = [100, 200, 400];
let done = 0, last = size();
console.log(`${net.name}: ${last} bytes with no request, without verifier keys`);
for (const m of marks) {
  const from = done;
  for (; done < m; done++) {
    const user = { bytes: crypto.getRandomValues(new Uint8Array(32)) };
    await w.requester('requestCredit', w.signerRef, BigInt(w.now), net.tokens.at(-1).address, 25_000_000n + BigInt(done), user, 0n, net.fields(done, w.now));
  }
  const s = size();
  console.log(`${net.name}: ${done} requests, ${s} bytes, ${Math.round((s - last) / (done - from))} for each new one, so 7 MiB holds about ${Math.floor(7340032 / (s / done))}`);
  last = s;
}

// The permanent records, all in the token contract.
const usdt = net.tokens.at(-1).address;
const each = async (times, step) => { const from = size(TOKEN); for (let i = 0; i < times; i++) await step(i); return Math.round((size(TOKEN) - from) / times); };
const user = { bytes: bytes('33'.repeat(32)) };
const secretOf = (i) => bytes((i + 1).toString(16).padStart(64, '0'));
const ids = [];
for (let i = 0; i < 60; i++) ids.push(await w.requester('requestCredit', w.signerRef, BigInt(w.now), usdt, 1_000_000n + BigInt(i), user, 0n, net.fields(2, w.now)));
const deposit = await each(60, (i) => w.token('mint', attest(ids[i], EXECUTED, 9n, net.output(net.tokens.at(-1))).forCircuit, usdt, 1_000_000n + BigInt(i), user, 0n, net.fields(2, w.now)));
const ticket = await each(60, (i) => w.token('issueTicket', user, BigInt(i), bytes('ab'.repeat(20)), BigInt(w.now + 600)));
const withdrawal = await each(60, (i) => w.requester('withdraw', w.signerRef, BigInt(w.now), usdt, 1n, bytes('ab'.repeat(20)), user, secretOf(i), net.fields(0, w.now)));
console.log(`${net.name}: token contract: ${deposit} bytes for each deposit, ${withdrawal} for each withdrawal with a payout address of its own, ${ticket} for each ticket not yet used`);

if (net.name === 'ethereum') {
  // The same transactions as Sig Network signs, with a standard ERC-20 as OpenZeppelin publishes it. A real token's own work comes on top.
  const evm = await localEvm(w);
  const { abi, code } = compile('', []).MockERC20;
  const [owner, payout] = ['77', '78'].map((b) => new Wallet('0x' + b.repeat(32)));
  for (const { address } of [owner, payout]) await evm.fund(address, 10n ** 20n);
  const token = (await evm.call('0x' + 'd0'.repeat(20), null, code)).created;
  await evm.call(owner.address, token, abi.encodeFunctionData('mint', [owner.address, 10n ** 12n]));
  const nonce = new Map();
  const send = async (what, who, name, args) => {
    const n = nonce.get(who) ?? 0; nonce.set(who, n + 1);
    const raw = await who.signTransaction({ type: 2, chainId: 1, nonce: n, maxFeePerGas: 20_000_000_000n, maxPriorityFeePerGas: 1n, gasLimit: 100_000n, to: token, data: abi.encodeFunctionData(name, args) });
    const r = await evm.send(raw.slice(2));
    if (!r.ok) throw new Error(`${what}: ${r.reason}`);
    console.log(`gas: ${what}: ${r.gas}`);
  };
  const [a, b] = ['c1', 'c2'].map((h) => '0x' + h.repeat(20));
  await send('transfer, to an address that holds none of the token', owner, 'transfer', [a, 5n]);
  await send('transfer, to one that holds some', owner, 'transfer', [a, 5n]);
  await send('approve, once for each payout address and token', owner, 'approve', [payout.address, 2n ** 256n - 1n]);
  await send('transferFrom, to an address that holds none of the token', payout, 'transferFrom', [owner.address, b, 5n]);
  await send('transferFrom, to one that holds some', payout, 'transferFrom', [owner.address, b, 5n]);
}

// The option: a lockbox with a rescue that sleeps. The two contracts on Midnight are the same as without it, so only the
// outside contract is played here, with calls from the bridge's addresses.
import { check, checks } from '../../shared/src/machine.mjs';
import { addressOf, bytes, hex } from '../../shared/src/keys.mjs';
import { outsideWorld } from './world.mjs';

const DAY = 86_400n;
const clock = { now: 1_800_000_000 };
const [wallet, committee, stranger, outside] = ['a1', 'c0', '66', 'd8'].map((b) => '0x' + b.repeat(20));
const to = '0x' + '33'.repeat(32);
const word = (n) => '0x' + n.toString(16).padStart(64, '0');
const path = (n) => '0x02' + n.toString(16).padStart(62, '0');
const signer = (p) => '0x' + hex(addressOf(bytes(p)));
const now = () => BigInt(clock.now);
const days = (n) => { clock.now += Number(DAY) * n; };

async function fresh(more = [committee, 180n * DAY, 30n * DAY]) {
  const o = await outsideWorld(clock, { kind: 'LockboxWithRescue', other: 1_000n, more });
  const t = await o.token('PlainToken');
  await t.call(wallet, 'mint', [wallet, 10_000n]);
  await t.call(wallet, 'approve', [o.box.to, 10_000n]);
  const deposit = (amount) => o.box.call(wallet, 'deposit', [t.to, amount, to, path(1)]);
  const take = (number, amount, from = signer(path(1)), until = now() + 3600n) => o.box.call(from, 'take', [t.to, amount, to, number, until]);
  const pay = (amount, id) => o.box.call(signer(path(2)), 'pay', [t.to, amount, outside, word(id), path(2)]);
  const rescue = (amount, id, from = committee, whom = outside) => o.box.call(from, 'rescue', [t.to, amount, whom, word(id)]);
  const announce = (from = committee) => o.box.call(from, 'announce');
  return { ...o, t, deposit, take, pay, rescue, announce, refund: (n) => o.box.call(wallet, 'refund', [n, wallet]), opened: () => o.box.read('opened') };
}
const yes = async (what, r) => { const v = await r; check(what, v.ok); if (!v.ok) console.log('     it said:', v.why); };
const no = async (what, message, r) => { const v = await r; check(`refused: ${what}: "${message}"`, !v.ok && v.why === message); if (v.ok || v.why !== message) console.log('     it said:', v.ok ? 'nothing' : v.why); };

console.log('\nrescue: asleep');
let b = await fresh();
await no('no committee', 'no committee or no wait', b.create('LockboxWithRescue', [...b.values.slice(0, 6), '0x' + '00'.repeat(20), 1n, 1n]));
await no('no silence', 'no committee or no wait', b.create('LockboxWithRescue', [...b.values.slice(0, 6), committee, 0n, 1n]));
await yes('a deposit', b.deposit(500n));
await no('counted by the wrong address', 'not its one-time address', b.take(0n, 500n, stranger));
await yes('counted', b.take(0n, 500n));
await yes('counted again by anybody', b.take(0n, 500n, stranger));
await yes('a payment', b.pay(100n, 1n));
await no('the same payment again', 'already paid', b.pay(100n, 1n));
await no('the committee announces while orders arrive', 'heard from too recently', b.announce());
await no('the committee pays while asleep', 'still asleep', b.rescue(1n, 9n));

console.log('\nrescue: silence, a notice, and the opening');
await yes('a deposit that nobody counts', b.deposit(50n));
days(181);
await no('a stranger announces', 'not the committee', b.announce(stranger));
await yes('the committee announces', b.announce());
days(20);
await no('it announces a second time', 'already announced', b.announce());
await no('it pays during the notice', 'still asleep', b.rescue(1n, 9n));
days(11);
check('it is open', await b.opened());
await no('an order of the bridge now', 'the rescue has opened', b.pay(1n, 3n));
await no('counting now', 'the rescue has opened', b.take(1n, 50n));
await no('asking again now', 'the rescue has opened', b.take(0n, 500n, stranger));
await no('a stranger pays', 'not the committee', b.rescue(1n, 9n, stranger));
await no('paying again what was paid', 'already paid', b.rescue(100n, 1n));
await yes('the committee pays a withdrawal', b.rescue(150n, 7n));
await no('the same one again', 'already paid', b.rescue(150n, 7n));
await no('more than is counted', 'not that much is counted', b.rescue(251n, 8n));
await yes('a counted deposit with no token is paid back under its number', b.rescue(250n, 0n, committee, wallet));
await yes('a waiting deposit still goes back, without the committee', b.refund(1n));
check('nothing is left', (await b.t.read('balanceOf', [b.box.to])) === 0n);

console.log('\nrescue: a sign of life');
b = await fresh();
await b.deposit(500n); await b.take(0n, 500n);
await b.deposit(1n); const old = now() + 3600n;
days(181); await b.announce(); days(5);
await no('an order kept back since before the silence', 'the order has ended', b.take(1n, 1n, undefined, old));
await yes('one deposit counted during the notice', b.take(1n, 1n));
days(26);
check('it still sleeps', !(await b.opened()));
await no('announcing at once', 'heard from too recently', b.announce());
days(155);
await yes('announcing after another long silence', b.announce());
days(5);
await yes('a payment, whose order never ends, is still made', b.pay(1n, 2n));
await yes('taking a counted deposit again still works', b.take(0n, 500n, stranger));
days(26);
check('and neither puts it back to sleep', await b.opened());
console.log(`\nrescue: ${checks.passed} checks passed, ${checks.failed} failed`);
process.exit(checks.failed ? 1 : 0);

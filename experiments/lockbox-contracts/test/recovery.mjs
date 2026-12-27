// The option: a lockbox with inactivity recovery. The two contracts on Midnight are the same as without it, so only the
// Solidity contract is tested here, with calls from the bridge's addresses.
import { check, checks } from '../../shared/test/midnight.mjs';
import { addressOf, bytes, hex } from '../../shared/test/keys.mjs';
import { deployLockbox } from './fixtures.mjs';

const DAY = 86_400n;
const clock = { now: 1_800_000_000 };
const [wallet, committee, thirdParty, destination] = ['a1', 'c0', '66', 'd8'].map((b) => '0x' + b.repeat(20));
const to = '0x' + '33'.repeat(32);
const word = (n) => '0x' + n.toString(16).padStart(64, '0');
const path = (n) => '0x02' + n.toString(16).padStart(62, '0');
const signer = (p) => '0x' + hex(addressOf(bytes(p)));
const now = () => BigInt(clock.now);
const days = (n) => { clock.now += Number(DAY) * n; };

async function fresh(more = [committee, 180n * DAY, 30n * DAY]) {
  const o = await deployLockbox(clock, { contract: 'LockboxWithRecovery', defaultLimit: 1_000n, more });
  const t = await o.token('MockERC20');
  await t.call(wallet, 'mint', [wallet, 10_000n]);
  await t.call(wallet, 'approve', [o.box.to, 10_000n]);
  const deposit = (amount) => o.box.call(wallet, 'deposit', [t.to, amount, to, path(1)]);
  const credit = (depositId, amount, from = signer(path(1)), deadline = now() + 3600n) => o.box.call(from, 'credit', [t.to, amount, to, depositId, deadline]);
  const pay = (amount, id) => o.box.call(signer(path(2)), 'pay', [t.to, amount, destination, word(id), path(2)]);
  const recover = (amount, id, from = committee, whom = destination) => o.box.call(from, 'recover', [t.to, amount, whom, word(id)]);
  const announce = (from = committee) => o.box.call(from, 'announceRecovery');
  return { ...o, t, deposit, credit, pay, recover, announce, refund: (n) => o.box.call(wallet, 'refund', [n, wallet]), isOpen: () => o.box.read('recoveryOpen') };
}
const succeeds = async (what, r) => { const v = await r; check(what, v.ok); if (!v.ok) console.log('     got:', v.reason); };
const reverts = async (what, message, r) => { const v = await r; check(`reverts: ${what}: "${message}"`, !v.ok && v.reason === message); if (v.ok || v.reason !== message) console.log('     got:', v.ok ? 'nothing' : v.reason); };

console.log('\nrecovery: closed');
let b = await fresh();
await reverts('no committee', 'invalid recovery settings', b.create('LockboxWithRecovery', [...b.constructorArgs.slice(0, 6), '0x' + '00'.repeat(20), 1n, 1n]));
await reverts('no inactivity period', 'invalid recovery settings', b.create('LockboxWithRecovery', [...b.constructorArgs.slice(0, 6), committee, 0n, 1n]));
await succeeds('a deposit', b.deposit(500n));
await reverts('credited by the wrong address', 'caller is not the credit address', b.credit(0n, 500n, thirdParty));
await succeeds('credited', b.credit(0n, 500n));
await succeeds('credited again by anyone', b.credit(0n, 500n, thirdParty));
await succeeds('a payment', b.pay(100n, 1n));
await reverts('the same payment again', 'already paid', b.pay(100n, 1n));
await reverts('the committee announces while the bridge is active', 'still active', b.announce());
await reverts('the committee pays before recovery is open', 'recovery is not open', b.recover(1n, 9n));

console.log('\nrecovery: inactivity, notice and opening');
await succeeds('a deposit that is never credited', b.deposit(50n));
days(181);
await reverts('a third party announces', 'caller is not the committee', b.announce(thirdParty));
await succeeds('the committee announces', b.announce());
days(20);
await reverts('a second announcement', 'already announced', b.announce());
await reverts('a payment during the notice period', 'recovery is not open', b.recover(1n, 9n));
days(11);
check('it is open', await b.isOpen());
await reverts('an order of the bridge now', 'recovery is open', b.pay(1n, 3n));
await reverts('crediting now', 'recovery is open', b.credit(1n, 50n));
await reverts('crediting again now', 'recovery is open', b.credit(0n, 500n, thirdParty));
await reverts('a third party pays', 'caller is not the committee', b.recover(1n, 9n, thirdParty));
await reverts('paying again what was paid', 'already paid', b.recover(100n, 1n));
await succeeds('the committee pays a withdrawal', b.recover(150n, 7n));
await reverts('the same one again', 'already paid', b.recover(150n, 7n));
await reverts('more than is credited', 'amount exceeds credited balance', b.recover(251n, 8n));
await succeeds('a credited deposit that was never minted is recovered under its deposit id', b.recover(250n, 0n, committee, wallet));
await succeeds('a pending deposit can still be refunded without the committee', b.refund(1n));
check('nothing is left', (await b.t.read('balanceOf', [b.box.to])) === 0n);

console.log('\nrecovery: activity');
b = await fresh();
await b.deposit(500n); await b.credit(0n, 500n);
await b.deposit(1n); const old = now() + 3600n;
days(181); await b.announce(); days(5);
await reverts('an order from before the inactivity', 'order expired', b.credit(1n, 1n, undefined, old));
await succeeds('one deposit credited during the notice period', b.credit(1n, 1n));
days(26);
check('recovery stays closed', !(await b.isOpen()));
await reverts('announcing at once', 'still active', b.announce());
days(155);
await succeeds('announcing after another inactivity period', b.announce());
days(5);
await succeeds('a payment, whose order has no deadline, is still made', b.pay(1n, 2n));
await succeeds('crediting a credited deposit again still works', b.credit(0n, 500n, thirdParty));
days(26);
check('and neither counts as activity', await b.isOpen());
console.log(`\nrecovery: ${checks.passed} checks passed, ${checks.failed} failed`);
process.exit(checks.failed ? 1 : 0);

// Runs every flow and every rejection of the lockbox design, and one worked example, for one chain.
// Usage: node test/e2e.mjs ethereum|tron [--write], or npm run test:lockbox. With --write the worked example is made again.
import { readFileSync, writeFileSync } from 'node:fs';
import * as rt from '@midnight-ntwrk/compact-runtime';
import * as k from '../../shared/test/keys.mjs';
import * as midnight from '../../shared/test/midnight.mjs';
import { calldata } from '../../shared/test/networks.mjs';
import { ROOT, TRUE, bridge } from './fixtures.mjs';

const { REQUESTER, bytes, hex } = k;
const { EXECUTED, FAILED, TOKEN, UNVIABLE, attest, check, checks, tokenTypeOf, rejects } = midnight;
const name = process.argv[2] ?? 'ethereum';
const tron = name === 'tron';
const LIMIT = 1_000_000_000n; // 1,000 USDT
const DEFAULT_LIMIT = 5_000_000n;
const HOUR = 3600n;
const user = { bytes: bytes('33'.repeat(32)) };
const wallet = '0x' + 'a1'.repeat(20);
const thirdParty = '0x' + '66'.repeat(20);
const destination = '0x' + 'd8da6bf26964af9d7eed9e03e53415d37aa96045';
const secret = { in: bytes('5e'.repeat(32)), out: bytes('5f'.repeat(32)), helper: bytes('60'.repeat(32)) };
const toHex = (b) => (typeof b === 'string' ? b : '0x' + hex(b));

const usdt = tron ? '0xa614f803b6fd780986a42c78ec9c7f77e6ded13c' : '0xdac17f958d2ee523a2206206994597c13d831ec7';
const b = await bridge(name, { limits: [[usdt, LIMIT]], defaultLimit: DEFAULT_LIMIT });
const { evm, box, w, net } = b;
const pure = w.tokenModule.pureCircuits;
const txFields = (n, more) => net.fields(n, w.now, more);
const now = () => BigInt(w.now);
const creditPathOf = (s) => toHex(pure.creditPath(pure.commitment(s)));
const oneTime = (s, path = pure.creditPath) => toHex(k.addressOf(path(pure.commitment(s))));

// The call has to revert with this reason.
async function reverts(what, message, call) {
  const r = await call();
  check(`reverts: ${what}: "${message}"`, !r.ok && r.reason === message);
  if (r.ok || r.reason !== message) console.log('     got:', r.ok ? 'nothing' : r.reason);
}
const succeeds = async (what, call) => { const r = await call(); check(what, r.ok); if (!r.ok) console.log('     got:', r.reason); return r; };

// USDT as it behaves on this chain, and a standard ERC-20.
const usdtMock = await b.token('NonStandardERC20', usdt);
const [RETURNS_NOTHING, RETURNS_FALSE, SILENT_FAILURE, FEE_ON_TRANSFER, CHARGES_SENDER, BLOCKS_RECIPIENT, REENTERS] = [0, 1, 2, 3, 4, 5, 6];
const usdtBehavior = tron ? RETURNS_FALSE : RETURNS_NOTHING;
const setBehavior = (way = usdtBehavior, target = b.zero, data = '0x') => usdtMock.call(wallet, 'setBehavior', [way, target, data]);
await setBehavior();
const standardToken = await b.token('MockERC20');
const mintTo = (t, who, amount) => t.call(who, 'mint', [who, amount]);
await mintTo(usdtMock, wallet, 10n ** 12n); await mintTo(standardToken, wallet, 10n ** 12n);
await standardToken.call(wallet, 'approve', [box.to, 2n ** 256n - 1n]);
await evm.fund(wallet, 10n ** 20n);
const balances = async (t = usdtMock) => [await t.read('balanceOf', [box.to]), await box.read('totalPending', [t.to]), await box.read('totalCredited', [t.to])].map(String).join();

const deposit = (amount, o = {}) => box.call(o.from ?? wallet, 'deposit',
  [o.token ?? usdtMock.to, amount, o.to ?? toHex(user.bytes), o.path ?? creditPathOf(secret.in)], o.value ?? 0n);
const refund = (depositId, o = {}) => box.call(o.from ?? wallet, 'refund', [depositId, o.to ?? wallet]);
const credit = (depositId, amount, o = {}) => box.call(o.from ?? oneTime(secret.in), 'credit', [o.token ?? usdtMock.to, amount, o.to ?? toHex(user.bytes), depositId, o.deadline ?? now() + HOUR]);
const payAs = (from, args) => box.call(from, 'pay', args);

const requestCredit = (depositId, amount, fields, o = {}) => w.requester('requestCredit', w.signerRef, o.now ?? now(), o.token ?? bytes(usdtMock.to), amount, user, depositId, o.deadline ?? now() + HOUR, o.secret ?? secret.in, fields);
const mint = (a, depositId, amount, fields, o = {}) => w.token('mint', a.forCircuit, bytes(usdtMock.to), amount, o.to ?? user, depositId, o.deadline ?? BigInt(net.start) + HOUR, pure.creditPath(pure.commitment(o.secret ?? secret.in)), fields);
const withdraw = (amount, fields, o = {}) => w.requester('withdraw', w.signerRef, now(), bytes(usdtMock.to), amount, bytes(o.destination ?? destination), user, o.secret ?? secret.out, fields);
const resubmit = (id, fields, s = secret.helper) => w.requester('resubmitWithdrawal', w.signerRef, now(), id, s, fields);

console.log(`\n${name}: setting up`);
await rejects('a request before the requester is paired', 'not paired', () => requestCredit(0n, 1n, txFields(0)));
await w.requester('pair', w.tokenRef);
await rejects('pair twice', 'already paired', () => w.requester('pair', w.tokenRef));
check('the response key equals the one Sig Network publishes for this test key', k.pointHex(w.tokenState().responseKey) === k.PUBLISHED.responseKey);
const constructorArgs = [{ bytes: bytes(REQUESTER) }, k.compactPoint(k.pointOf(k.ROOT_SECRET)), ...(tron ? [] : [1n]), bytes(box.to)];
const fresh = (i, v) => new w.tokenModule.Contract({}).initialState(rt.createConstructorContext(undefined, '0'.repeat(64)), ...constructorArgs.map((m, j) => (j === i ? v : m)));
await rejects('root key not set', 'root key not set', () => fresh(1, { x: 0n, y: 0n, identity: true }));
await rejects('a root key that would leave no response key', 'response key not set', () => fresh(1, k.compactPoint(k.pointOf(k.ORDER - k.epsilon(k.responseKeyText()) % k.ORDER))));
await rejects('lockbox not set', 'lockbox not set', () => fresh(constructorArgs.length - 1, new Uint8Array(20)));
const create = (overrides) => () => b.create('Lockbox', b.constructorArgs.map((v, i) => (i in overrides ? overrides[i] : v)));
await reverts('a lockbox without a requester', 'requester not set', create({ 2: '0x' + '00'.repeat(32) }));
await reverts('a root key that is not on the curve', 'invalid root key', create({ 0: 5n }));
await reverts('a root key with an invalid rootV', 'invalid root key', create({ 1: 26 }));
await reverts('more tokens than limits', 'length mismatch', create({ 3: [usdt, standardToken.to] }));
await reverts('a duplicate token', 'zero or duplicate token', create({ 3: [usdt, usdt], 4: [1n, 2n] }));
await reverts('the zero address as a token', 'zero or duplicate token', create({ 3: [b.zero] }));
await reverts('a limit of 0', 'zero or duplicate token', create({ 4: [0n] }));
const paths = [pure.creditPath(pure.commitment(secret.in)), bytes(k.PUBLISHED.otherPath), ...Array.from({ length: 50 }, () => crypto.getRandomValues(new Uint8Array(32)))];
let equal = 0; for (const p of paths) equal += (await box.read('deriveAddress', [toHex(p)])).toLowerCase() === toHex(k.addressOf(p));
check('the lockbox derives the same addresses as an independent library, for 52 paths', equal === paths.length);
check('its two selectors are the ones the contracts on Midnight use',
  hex(pure.creditSelector()) === box.abi.getFunction('credit').selector.slice(2) && hex(pure.paySelector()) === box.abi.getFunction('pay').selector.slice(2));

console.log(`\n${name}: deposit and refund`);
const depositAmount = 25_000_000n;
const strictLockbox = (await b.create('Lockbox', b.constructorArgs.map((v, i) => (i === 5 ? 0n : v)))).created;
await reverts('a token with no limit, where the default limit is 0', 'unsupported token', () => evm.call(wallet, strictLockbox, box.abi.encodeFunctionData('deposit', ['0x' + 'ee'.repeat(20), depositAmount, toHex(user.bytes), creditPathOf(secret.in)])));
await reverts('recipient not set', 'recipient not set', () => deposit(depositAmount, { to: '0x' + '00'.repeat(32) }));
await reverts('a transfer the token rejects', 'token call failed', () => deposit(depositAmount, { from: thirdParty }));
await reverts('an amount of 0', 'no tokens received', () => deposit(0n));
await setBehavior(SILENT_FAILURE);
await reverts('a token that returns false without failing', 'no tokens received', () => deposit(depositAmount));
await setBehavior();
await mintTo(usdtMock, thirdParty, 2n ** 64n);
await reverts('more than uint64 holds', 'amount exceeds uint64', () => deposit(2n ** 64n, { from: thirdParty }));
await evm.putCode(oneTime(secret.helper), b.code.RejectsEther.runtime);
await reverts('gas funds that cannot be delivered', 'gas transfer failed', () => deposit(depositAmount, { path: creditPathOf(secret.helper), value: 1n }));
await evm.putCode(oneTime(secret.helper), '0x');
check('after these reverts the lockbox holds nothing', (await balances()) === '0,0,0');
const value = 10n ** 16n;
const first = await succeeds('a deposit of 25', () => deposit(depositAmount, { value }));
check('it has id 0, and is pending', (await balances()) === '25000000,25000000,0' && BigInt(first.returnData) === 0n);
check('the lockbox derives its credit address', (await box.read('deposits', [0n])).creditAddress.toLowerCase() === oneTime(secret.in));
check('the gas funds are at its one-time address', (await evm.balance(oneTime(secret.in))) === value);
await reverts('a refund by someone who is not the depositor', 'caller is not the depositor', () => refund(0n, { from: thirdParty, to: thirdParty }));
await reverts('a refund to the zero address', 'invalid destination', () => refund(0n, { to: b.zero }));
await reverts('a refund to the lockbox itself', 'invalid destination', () => refund(0n, { to: box.to }));
await setBehavior(BLOCKS_RECIPIENT, thirdParty);
await reverts('a refund to an address the token rejects', 'token call failed', () => refund(0n, { to: thirdParty }));
await usdtMock.call(wallet, 'mint', [box.to, 1n]);
await setBehavior(CHARGES_SENDER);
await reverts('a token that moves more than the amount', 'transfer amount mismatch', () => refund(0n));
await setBehavior();
await usdtMock.call(wallet, 'setBalance', [box.to, depositAmount]);
await succeeds('the depositor is refunded, to an address of their choice', () => refund(0n, { to: destination }));
check('the funds have arrived, and the balances are zero', (await balances()) === '0,0,0' && (await usdtMock.read('balanceOf', [destination])) === depositAmount);
await reverts('a refund twice', 'deposit not pending', () => refund(0n));
await reverts('crediting a deposit that was refunded', 'unknown deposit', () => credit(0n, depositAmount));

console.log(`\n${name}: deposit`);
await deposit(depositAmount);
await rejects('a time in the future', 'timestamp out of range', () => requestCredit(1n, depositAmount, txFields(0), { now: now() + 1200n }));
await rejects('an order valid for more than a day', 'deadline more than a day ahead', () => requestCredit(1n, depositAmount, txFields(0), { deadline: now() + 86_401n }));
await rejects('a time in the past', 'timestamp out of range', () => requestCredit(1n, depositAmount, txFields(0), { now: now() - 5n }));
if (tron) await rejects('a timestamp above int64', 'exceeds int64', () => requestCredit(1n, depositAmount, txFields(0, { timestamp: 2n ** 64n - 1n })));
const gas = tron ? {} : { gasLimit: 200_000n };
const creditFields = txFields(0, gas);
const creditRequestId = await requestCredit(1n, depositAmount, creditFields);
check('three calls in one transaction: token contract, Signer, requester', w.last.trace.map((t) => t.circuitId).join() === 'requestCredit,signBidirectional,requestCredit');
const seen = JSON.stringify(w.last.trace.map((t) => t.publicTranscript), (_, v) => (typeof v === 'bigint' ? String(v) : v instanceof Uint8Array ? hex(v) : v));
check("the deposit's path is in the public part of the calls, and its secret is not", seen.includes(hex(pure.creditPath(pure.commitment(secret.in)))) && !seen.includes(hex(secret.in)));
check('the Signer received this id, and the time is recorded', hex(w.signerState().lastId) === hex(creditRequestId) && w.requesterState().requestedAt.lookup(creditRequestId) === now());
const stored = w.requesterState().requests.lookup(creditRequestId);
check('the request names the requester, and declares a return that always fits', hex(stored.sender.bytes) === REQUESTER
  && Buffer.from(stored.outputDeserializationSchema).toString() === '[{"name":"ok","type":"uint256"}]');
const expectedCredit = box.abi.encodeFunctionData('credit', [usdtMock.to, depositAmount, toHex(user.bytes), 1n, now() + HOUR]);
check('it orders exactly this deposit to be credited', ('0x' + calldata(b.orderOf(creditRequestId))) === expectedCredit && toHex(b.orderOf(creditRequestId).target) === box.to
  && hex(b.orderOf(creditRequestId).path) === hex(pure.creditPath(pure.commitment(secret.in))));
await reverts('a credit by a third party', 'caller is not the credit address', () => credit(1n, depositAmount, { from: thirdParty }));
await reverts('an order with another amount', 'deposit mismatch', () => credit(1n, depositAmount + 1n));
await reverts('an order with another token', 'deposit mismatch', () => credit(1n, depositAmount, { token: standardToken.to }));
await reverts('an order with another Midnight address', 'deposit mismatch', () => credit(1n, depositAmount, { to: '0x' + '34'.repeat(32) }));
await reverts('an order after its deadline', 'order expired', () => credit(1n, depositAmount, { deadline: now() - 1n }));
await reverts('an order for no deposit', 'unknown deposit', () => credit(9n, depositAmount));
const landed = await b.relay(creditRequestId, creditFields);
check('the signed order lands, from the one-time address, and returns "true"', landed.ok && BigInt(landed.returnData) === 1n
  && (tron || landed.from === oneTime(secret.in)));
check('the deposit is credited', (await balances()) === `${depositAmount},0,${depositAmount}`);
await reverts('a refund after crediting', 'deposit not pending', () => refund(1n));
await succeeds('anyone may credit it again', () => credit(1n, depositAmount, { from: thirdParty }));
check('and that changes nothing', (await balances()) === `${depositAmount},0,${depositAmount}`);
const depositAttestation = landed.attestation;
const outcome = (outputKind, more) => attest(creditRequestId, outputKind, 21_000_000n, outputKind === EXECUTED ? TRUE : undefined, more);
await rejects('an attestation with a changed outcome', 'invalid attestation signature', () => mint({ forCircuit: { ...outcome(FAILED).forCircuit, outputKind: EXECUTED } }, 1n, depositAmount, creditFields));
await rejects('an attestation from another key', 'invalid attestation signature', () => mint(outcome(EXECUTED, 12345n), 1n, depositAmount, creditFields));
await rejects('another amount than was credited', 'request id mismatch', () => mint(depositAttestation, 1n, depositAmount + 1n, creditFields));
await rejects('another deposit than was credited', 'request id mismatch', () => mint(depositAttestation, 2n, depositAmount, creditFields));
await rejects('another deadline than the order had', 'request id mismatch', () => mint(depositAttestation, 1n, depositAmount, creditFields, { deadline: now() }));
await rejects('another user than the deposit names', 'request id mismatch', () => mint(depositAttestation, 1n, depositAmount, creditFields, { to: { bytes: bytes('44'.repeat(32)) } }));
await rejects('an order that failed', 'deposit not credited', () => mint(outcome(FAILED), 1n, depositAmount, creditFields));
await rejects('an order that never landed', 'deposit not credited', () => mint(outcome(UNVIABLE), 1n, depositAmount, creditFields));
// The attestation is lost. Someone else, who has no secret of the user, requests the credit again.
const helperFields = txFields(0, gas);
const helperRequestId = await requestCredit(1n, depositAmount, helperFields, { secret: secret.helper });
await evm.fund(oneTime(secret.helper), 10n ** 17n);
const helped = await b.relay(helperRequestId, helperFields);
await mint(helped.attestation, 1n, depositAmount, helperFields, { secret: secret.helper });
check('a lost attestation can be replaced by anyone: one mint, the right token type and amount, to the user of the deposit',
  midnight.mintedTo(w, pure.tokenDomain(bytes(usdtMock.to)), depositAmount, user));
await rejects('the first attestation, used later', 'already minted', () => mint(depositAttestation, 1n, depositAmount, creditFields));

console.log(`\n${name}: limits and non-standard tokens`);
await deposit(LIMIT); // id 2
await reverts('crediting above the limit', 'limit exceeded', () => credit(2n, LIMIT));
await succeeds('a deposit above the limit can still be refunded', () => refund(2n));
check('a token with no limit of its own has the default limit', (await box.read('limitOf', [standardToken.to])) === DEFAULT_LIMIT && (await box.read('limitOf', [usdtMock.to])) === LIMIT);
await succeeds('a standard token is deposited', () => deposit(DEFAULT_LIMIT + 1n, { token: standardToken.to })); // 3
await reverts('crediting it above the default limit', 'limit exceeded', () => credit(3n, DEFAULT_LIMIT + 1n, { token: standardToken.to }));
await setBehavior(FEE_ON_TRANSFER);
await deposit(100_000_000n); // 4
check('for a fee-on-transfer token, the amount received is recorded', (await box.read('deposits', [4n])).amount === 99_000_000n);
await succeeds('and all of that can be refunded', () => refund(4n));
await setBehavior();
for (const [what, data] of [['deposit', box.abi.encodeFunctionData('deposit', [usdtMock.to, 1n, toHex(user.bytes), toHex(secret.in)])], ['refund', box.abi.encodeFunctionData('refund', [3n, wallet])],
  ['credit', expectedCredit], ['pay', box.abi.encodeFunctionData('pay', [usdtMock.to, 1n, thirdParty, toHex(secret.in), toHex(secret.in)])]]) {
  await setBehavior(REENTERS, box.to, data);
  await deposit(1n);
  check(`reverts: a token that calls ${what} during a transfer: "reentrant call"`, (await usdtMock.read('reentryResult')).includes(Buffer.from('reentrant call').toString('hex')));
}
await setBehavior();
check('the balances still reconcile', (await balances()) === `${depositAmount + 4n},4,${depositAmount}`);

console.log(`\n${name}: withdrawal`);
const withdrawalAmount = 10_000_000n;
await rejects('a withdrawal of 0', 'amount is zero', () => withdraw(0n, txFields(0)));
await rejects('withdraw to the zero address', 'invalid destination', () => withdraw(withdrawalAmount, txFields(0), { destination: '00'.repeat(20) }));
await rejects('withdraw to the lockbox', 'invalid destination', () => withdraw(withdrawalAmount, txFields(0), { destination: box.to }));
const withdrawalFields = txFields(0, gas);
const withdrawalRequestId = await withdraw(withdrawalAmount, withdrawalFields);
const withdrawalId = pure.payPath(pure.commitment(secret.out));
const tokenTypeHex = tokenTypeOf(pure.tokenDomain(bytes(usdtMock.to)));
check("the bridged token is received", midnight.received(w, tokenTypeHex, withdrawalAmount));
const expectedPayment = (to, path) => box.abi.encodeFunctionData('pay', [usdtMock.to, withdrawalAmount, to, toHex(withdrawalId), toHex(path)]);
check('it orders exactly this payment', ('0x' + calldata(b.orderOf(withdrawalRequestId))) === expectedPayment(destination, withdrawalId) && hex(b.orderOf(withdrawalRequestId).path) === hex(withdrawalId));
check('the record is under its id, with its owner', ((r) => r.amount === withdrawalAmount && toHex(r.destination) === destination && hex(r.owner.bytes) === hex(user.bytes))(w.tokenState().withdrawals.lookup(withdrawalId)));
await rejects('the same secret for a second withdrawal', 'secret already used', () => withdraw(withdrawalAmount, txFields(1)));
await rejects('resubmitting an unknown withdrawal', 'unknown withdrawal', () => resubmit(creditRequestId, withdrawalFields));
const pay = (o = {}) => [usdtMock.to, o.amount ?? withdrawalAmount, o.to ?? destination, o.id ?? toHex(withdrawalId), o.path ?? toHex(withdrawalId)];
await reverts('a payment ordered by a third party', 'caller is not the bridge', () => payAs(thirdParty, pay()));
await reverts("a payment from the bridge's address under another path", 'caller is not the bridge', () => payAs(oneTime(secret.out, pure.payPath), pay({ path: toHex(secret.in) })));
const payer = oneTime(secret.out, pure.payPath);
await reverts('a payment of 0', 'amount exceeds credited balance', () => payAs(payer, pay({ amount: 0n })));
await reverts('a payment of more than is credited', 'amount exceeds credited balance', () => payAs(payer, pay({ amount: depositAmount + 1n })));
// The destination rejects the funds. The ticket changes it.
await setBehavior(BLOCKS_RECIPIENT, destination);
await evm.fund(payer, 10n ** 17n);
const failed = await b.relay(withdrawalRequestId, withdrawalFields);
check('a payment the token rejects fails, and nothing moves', !failed.ok && failed.reason === 'token call failed' && (await balances()) === `${depositAmount + 4n},4,${depositAmount}`);
const newDestination = '0x' + 'b7'.repeat(20);
await rejects('a ticket for no withdrawal', 'unknown withdrawal', () => w.token('issueTicket', creditRequestId));
await w.token('issueTicket', withdrawalId);
const ticketDomain = pure.ticketDomain(withdrawalId);
check('anyone can issue a ticket, and it goes to the owner', midnight.mintedTo(w, ticketDomain, 1n, user));
await rejects('changing an unknown withdrawal', 'unknown withdrawal', () => w.token('changeDestination', creditRequestId, bytes(newDestination)));
await rejects('changing to the lockbox', 'invalid destination', () => w.token('changeDestination', withdrawalId, bytes(box.to)));
await rejects('changing to the zero address', 'invalid destination', () => w.token('changeDestination', withdrawalId, new Uint8Array(20)));
await w.token('changeDestination', withdrawalId, bytes(newDestination));
check('changing the destination uses one ticket of this withdrawal', midnight.received(w, tokenTypeOf(ticketDomain), 1n));
check('only the destination changed', ((r) => r.amount === withdrawalAmount && toHex(r.destination) === newDestination && hex(r.owner.bytes) === hex(user.bytes))(w.tokenState().withdrawals.lookup(withdrawalId)));
const resubmitFields = txFields(1, gas);
const resubmitRequestId = await resubmit(withdrawalId, resubmitFields);
const helperPath = pure.payPath(pure.commitment(secret.helper));
check('anyone can resubmit it, from their own address, to the new destination', ('0x' + calldata(b.orderOf(resubmitRequestId))) === expectedPayment(newDestination, helperPath));
await evm.fund(oneTime(secret.helper, pure.payPath), 10n ** 17n);
if (!tron) await b.relay(await resubmit(withdrawalId, txFields(0, { ...gas, gasLimit: 30_000n })), txFields(0, { ...gas, gasLimit: 30_000n })); // too little gas: fails, and uses nonce 0
check('a payment with too little gas moved nothing', !(await box.read('withdrawalPaid', [toHex(withdrawalId)])));
const landedAgain = await b.relay(resubmitRequestId, resubmitFields);
check('the payment lands and returns "true"', landedAgain.ok && BigInt(landedAgain.returnData) === 1n);
check('the user has the funds, and the balances reconcile', (await usdtMock.read('balanceOf', [newDestination])) === withdrawalAmount && (await balances()) === `${depositAmount - withdrawalAmount + 4n},4,${depositAmount - withdrawalAmount}`);
await setBehavior();
const lateFields = txFields(1, gas);
const late = await b.relay(await resubmit(withdrawalId, lateFields, secret.out), lateFields);
check('reverts: a second signed payment of the same withdrawal: "already paid"', !late.ok && late.reason === 'already paid');
// Someone calls the token contract directly: the withdrawal is recorded and nothing is requested. Anyone completes it from public data.
const directSecret = bytes('6f'.repeat(32));
await w.token('withdraw', bytes(usdtMock.to), 1_000_000n, bytes(destination), user, directSecret);
const directWithdrawalId = pure.payPath(pure.commitment(directSecret));
const directFields = txFields(2, gas);
const directRequestId = await resubmit(directWithdrawalId, directFields);
check('a withdrawal made without the requester is recorded, and anyone can have it paid', (await b.relay(directRequestId, directFields)).ok
  && (await usdtMock.read('balanceOf', [destination])) === depositAmount + 1_000_000n);
// The issuer destroys part of what the lockbox holds: 14 credited and 4 units pending, and only 5 USDT are left.
await usdtMock.call(wallet, 'setBalance', [box.to, 5_000_000n]);
await reverts('a payment out of pending funds', 'would use pending funds', () => payAs(payer, pay({ amount: 5_000_000n, id: toHex(secret.in) })));
await succeeds('a payment that leaves pending funds untouched', () => payAs(payer, pay({ amount: 4_999_996n, id: toHex(secret.in) })));
await reverts('crediting with insufficient backing', 'insufficient backing', () => credit(5n, 1n));
await reverts('a new deposit with insufficient backing', 'insufficient backing', () => deposit(depositAmount));
await succeeds('and pending deposits are refunded in full', () => refund(5n));

console.log(`\n${name}: pruning`);
const unknown = bytes('99'.repeat(32));
const four = [creditRequestId, helperRequestId, creditRequestId, unknown];
await w.requester('prune', four);
check('prune skips a request younger than an hour', w.requesterState().requests.member(creditRequestId));
w.now += 3600;
await w.requester('prune', four);
check('two requests are removed, and unknown ids are skipped', !w.requesterState().requests.member(creditRequestId) && !w.requesterState().requests.member(helperRequestId));
await rejects('the same attestation after pruning', 'already minted', () => mint(depositAttestation, 1n, depositAmount, creditFields));
w.now -= 3600;

console.log(`\n${name}: the worked example`);
const example = (id, fields) => {
  const { order, owner, u, s } = b.signed(id, fields);
  if (s.from) check('the signed transaction comes from the derived address', s.from === hex(owner));
  return { path: hex(order.path), derivationText: k.addressText(order.path), address: hex(owner), calldata: calldata(order), unsigned: u.bytes,
    signingHash: u.hash, signed: s.bytes, transactionId: s.id, requestId: hex(id) };
};
const exampleRequestId = await requestCredit(1n, depositAmount, creditFields);
const depositExample = example(exampleRequestId, creditFields);
const firstPayment = { path: withdrawalId, target: bytes(box.to), selector: pure.paySelector(), wordCount: 5n, words: b.orderOf(withdrawalRequestId).words };
check('the first payment is still in the requester as it was', ('0x' + calldata(firstPayment)) === expectedPayment(destination, withdrawalId));
const vector = {
  about: `Worked example for ${name}. Made with a published test key: never use these addresses.`,
  requesterAddress: REQUESTER, tokenContractAddress: TOKEN, rootPublicKey: k.PUBLISHED.root, rootV: ROOT[1], lockbox: box.to.slice(2),
  user: hex(user.bytes), depositor: wallet.slice(2), destination: destination.slice(2), token: usdtMock.to.slice(2), depositId: '1',
  tokenDomain: hex(pure.tokenDomain(bytes(usdtMock.to))), tokenType: tokenTypeHex, responseKey: k.pointHex(w.tokenState().responseKey),
  deadline: String(now() + HOUR),
  depositCall: box.abi.encodeFunctionData('deposit', [usdtMock.to, depositAmount, toHex(user.bytes), creditPathOf(secret.in)]).slice(2),
  deposit: { secret: hex(secret.in), commitment: hex(pure.commitment(secret.in)), amount: String(depositAmount), fields: creditFields, ...depositExample },
  attestation: { ...attest(exampleRequestId, EXECUTED, 21_000_000n, TRUE).posted, output: hex(TRUE) },
  withdrawal: { secret: hex(secret.out), commitment: hex(pure.commitment(secret.out)), id: hex(withdrawalId), amount: String(withdrawalAmount), fields: withdrawalFields, ...example(withdrawalRequestId, withdrawalFields) },
  resubmitWithdrawal: { secret: hex(secret.helper), path: hex(helperPath), address: oneTime(secret.helper, pure.payPath).slice(2), calldata: calldata(b.orderOf(resubmitRequestId)), requestId: hex(resubmitRequestId) },
  ticket: { domain: hex(ticketDomain), tokenType: tokenTypeOf(ticketDomain) },
};
const show = (_, v) => (typeof v === 'bigint' ? String(v) : v instanceof Uint8Array ? hex(v) : v);
const file = new URL(`../vectors/${name}.json`, import.meta.url);
const text = JSON.stringify(vector, show, 2) + '\n';
if (process.argv.includes('--write')) writeFileSync(file, text);
check(`the worked example equals vectors/${name}.json`, readFileSync(file, 'utf8') === text);
console.log(`\n${name}: ${checks.passed} checks passed, ${checks.failed} failed`);
process.exit(checks.failed ? 1 : 0);

// Plays every way in and out and every refusal of the lockbox design, and one worked example, for one network.
// Usage: node src/run.mjs ethereum|tron [--write], or npm run lockbox. With --write the worked example is made again.
import { readFileSync, writeFileSync } from 'node:fs';
import * as rt from '@midnight-ntwrk/compact-runtime';
import * as k from '../../shared/src/keys.mjs';
import * as machine from '../../shared/src/machine.mjs';
import { calldata } from '../../shared/src/networks.mjs';
import { ROOT, TRUE, bridge } from './world.mjs';

const { ASKER, bytes, hex } = k;
const { EXECUTED, FAILED, TOKEN, UNVIABLE, answer, check, checks, kindOf, refused } = machine;
const name = process.argv[2] ?? 'ethereum';
const tron = name === 'tron';
const LIMIT = 1_000_000_000n; // 1,000 dollars
const OTHER = 5_000_000n;
const HOUR = 3600n;
const person = { bytes: bytes('33'.repeat(32)) };
const wallet = '0x' + 'a1'.repeat(20);
const stranger = '0x' + '66'.repeat(20);
const outside = '0x' + 'd8da6bf26964af9d7eed9e03e53415d37aa96045';
const secret = { in: bytes('5e'.repeat(32)), out: bytes('5f'.repeat(32)), helper: bytes('60'.repeat(32)) };
const x = (b) => (typeof b === 'string' ? b : '0x' + hex(b));

const usdt = tron ? '0xa614f803b6fd780986a42c78ec9c7f77e6ded13c' : '0xdac17f958d2ee523a2206206994597c13d831ec7';
const b = await bridge(name, { limits: [[usdt, LIMIT]], other: OTHER });
const { out, box, w, net } = b;
const P = w.tokenModule.pureCircuits;
const f = (n, more) => net.fields(n, w.now, more);
const now = () => BigInt(w.now);
const takeOf = (s) => x(P.takePath(P.commitment(s)));
const oneTime = (s, path = P.takePath) => x(k.addressOf(path(P.commitment(s))));

// A refusal outside: the call fails, and says why.
async function no(what, message, call) {
  const r = await call();
  check(`refused outside: ${what}: "${message}"`, !r.ok && r.why === message);
  if (r.ok || r.why !== message) console.log('     it said:', r.ok ? 'nothing' : r.why);
}
const yes = async (what, call) => { const r = await call(); check(what, r.ok); if (!r.ok) console.log('     it said:', r.why); return r; };

// The token of this network as it behaves there, and an ordinary one.
const T = await b.token('OddToken', usdt);
const [NOTHING, FALSE, STILL, CUT, CHARGES, REFUSES, CALLS] = [0, 1, 2, 3, 4, 5, 6];
const usual = tron ? FALSE : NOTHING;
const behave = (way = usual, target = b.zero, data = '0x') => T.call(wallet, 'behave', [way, target, data]);
await behave();
const plain = await b.token('PlainToken');
const give = (t, who, amount) => t.call(who, 'mint', [who, amount]);
await give(T, wallet, 10n ** 12n); await give(plain, wallet, 10n ** 12n);
await plain.call(wallet, 'approve', [box.to, 2n ** 256n - 1n]);
await out.fund(wallet, 10n ** 20n);
const books = async (t = T) => [await t.read('balanceOf', [box.to]), await box.read('waiting', [t.to]), await box.read('counted', [t.to])].map(String).join();

const deposit = (amount, o = {}) => box.call(o.from ?? wallet, 'deposit',
  [o.token ?? T.to, amount, o.to ?? x(person.bytes), o.path ?? takeOf(secret.in)], o.coin ?? 0n);
const refund = (number, o = {}) => box.call(o.from ?? wallet, 'refund', [number, o.back ?? wallet]);
const take = (number, amount, o = {}) => box.call(o.from ?? oneTime(secret.in), 'take', [o.token ?? T.to, amount, o.to ?? x(person.bytes), number, o.until ?? now() + HOUR]);
const payAs = (from, args) => box.call(from, 'pay', args);

const ask = (number, amount, fees, o = {}) => w.asker('ask', w.signerRef, o.now ?? now(), o.asset ?? bytes(T.to), amount, person, number, o.until ?? now() + HOUR, o.secret ?? secret.in, fees);
const mint = (a, number, amount, fees, o = {}) => w.token('mint', a.forCircuit, bytes(T.to), amount, o.to ?? person, number, o.until ?? BigInt(net.start) + HOUR, P.takePath(P.commitment(o.secret ?? secret.in)), fees);
const withdraw = (amount, fees, o = {}) => w.asker('withdraw', w.signerRef, now(), bytes(T.to), amount, bytes(o.dest ?? outside), person, o.secret ?? secret.out, fees);
const again = (id, fees, s = secret.helper) => w.asker('sendAgain', w.signerRef, now(), id, s, fees);

console.log(`\n${name}: setting up`);
await refused('ask before the pair is made', 'not paired', () => ask(0n, 1n, f(0)));
await w.asker('pair', w.tokenRef);
await refused('pair twice', 'already paired', () => w.asker('pair', w.tokenRef));
check('the answer key equals the one the signers publish for this test key', k.pointHex(w.tokenState().answerKey) === k.PUBLISHED.answerKey);
const made = [{ bytes: bytes(ASKER) }, k.compactPoint(k.pointOf(k.ROOT_SECRET)), ...(tron ? [] : [1n]), bytes(box.to)];
const fresh = (i, v) => new w.tokenModule.Contract({}).initialState(rt.createConstructorContext(undefined, '0'.repeat(64)), ...made.map((m, j) => (j === i ? v : m)));
await refused('no root key', 'no root key', () => fresh(1, { x: 0n, y: 0n, identity: true }));
await refused('a root key that would leave no answer key', 'no answer key', () => fresh(1, k.compactPoint(k.pointOf(k.ORDER - k.epsilon(k.answerText()) % k.ORDER))));
await refused('no lockbox', 'no lockbox', () => fresh(made.length - 1, new Uint8Array(20)));
const create = (change) => () => b.create('Lockbox', b.values.map((v, i) => (i in change ? change[i] : v)));
await no('a lockbox for no asker', 'no asker', create({ 2: '0x' + '00'.repeat(32) }));
await no('a root key that is not on the curve', 'bad root key', create({ 0: 5n }));
await no('a root key with no parity', 'bad root key', create({ 1: 26 }));
await no('more tokens than limits', 'tokens and limits differ', create({ 3: [usdt, plain.to] }));
await no('a token named twice', 'empty or repeated token', create({ 3: [usdt, usdt], 4: [1n, 2n] }));
await no('the empty token', 'empty or repeated token', create({ 3: [b.zero] }));
await no('a limit of nothing', 'empty or repeated token', create({ 4: [0n] }));
const paths = [P.takePath(P.commitment(secret.in)), bytes(k.PUBLISHED.otherPath), ...Array.from({ length: 50 }, () => crypto.getRandomValues(new Uint8Array(32)))];
let equal = 0; for (const p of paths) equal += (await box.read('derived', [x(p)])).toLowerCase() === x(k.addressOf(p));
check('the lockbox works out the same address as an independent library, for 52 paths', equal === paths.length);
check('its two selectors are the ones the contracts on Midnight use',
  hex(P.takeSelector()) === box.abi.getFunction('take').selector.slice(2) && hex(P.paySelector()) === box.abi.getFunction('pay').selector.slice(2));

console.log(`\n${name}: a deposit, and the way back`);
const paid = 25_000_000n;
const strict = (await b.create('Lockbox', b.values.map((v, i) => (i === 5 ? 0n : v)))).made;
await no('a token with no limit, where the common limit is 0', 'this token is never counted', () => out.call(wallet, strict, box.abi.encodeFunctionData('deposit', ['0x' + 'ee'.repeat(20), paid, x(person.bytes), takeOf(secret.in)])));
await no('no Midnight address', 'no Midnight address', () => deposit(paid, { to: '0x' + '00'.repeat(32) }));
await no('a transfer the token refuses', 'the token refused', () => deposit(paid, { from: stranger }));
await no('an amount of nothing', 'nothing arrived', () => deposit(0n));
await behave(STILL);
await no('a token that says no without failing', 'nothing arrived', () => deposit(paid));
await behave();
await give(T, stranger, 2n ** 64n);
await no('more than 64 bits hold', 'too much for one deposit', () => deposit(2n ** 64n, { from: stranger }));
await out.putCode(oneTime(secret.helper), b.code.TakesNothing.runtime);
await no('fee money that cannot be delivered', 'the fee money was refused', () => deposit(paid, { path: takeOf(secret.helper), coin: 1n }));
await out.putCode(oneTime(secret.helper), '0x');
check('after these refusals the lockbox holds nothing', (await books()) === '0,0,0');
const coin = 10n ** 16n;
const first = await yes('a deposit of 25', () => deposit(paid, { coin }));
check('it has number 0, and is waiting', (await books()) === '25000000,25000000,0' && BigInt(first.back) === 0n);
check('the lockbox works out who has to take it', (await box.read('deposits', [0n])).taker.toLowerCase() === oneTime(secret.in));
check('the fee money is at its one-time address', (await out.balance(oneTime(secret.in))) === coin);
await no('a refund to somebody who did not deposit it', 'not the depositor', () => refund(0n, { from: stranger, back: stranger }));
await no('a refund to the empty address', 'address not allowed', () => refund(0n, { back: b.zero }));
await no('a refund to the lockbox itself', 'address not allowed', () => refund(0n, { back: box.to }));
await behave(REFUSES, stranger);
await no('a refund to an address the token refuses', 'the token refused', () => refund(0n, { back: stranger }));
await T.call(wallet, 'mint', [box.to, 1n]);
await behave(CHARGES);
await no('a token that takes more than it was told', 'another amount left', () => refund(0n));
await behave();
await T.call(wallet, 'shrink', [box.to, paid]);
await yes('the depositor takes it back, to an address of his choice', () => refund(0n, { back: outside }));
check('the money is there, and the books are empty', (await books()) === '0,0,0' && (await T.read('balanceOf', [outside])) === paid);
await no('a refund twice', 'not waiting', () => refund(0n));
await no('taking a deposit that went back', 'no such deposit', () => take(0n, paid));

console.log(`\n${name}: coming in`);
await deposit(paid);
await refused('a time ahead of the clock', 'time is not now', () => ask(1n, paid, f(0), { now: now() + 1200n }));
await refused('an order that would live for more than a day', 'ends more than a day ahead', () => ask(1n, paid, f(0), { until: now() + 86_401n }));
await refused('a time in the past', 'time is not now', () => ask(1n, paid, f(0), { now: now() - 5n }));
if (tron) await refused('a time stamp Tron cannot hold', 'exceeds int64', () => ask(1n, paid, f(0, { made: 2n ** 64n - 1n })));
const gas = tron ? {} : { gas: 200_000n };
const inFees = f(0, gas);
const inId = await ask(1n, paid, inFees);
check('three calls in one transaction: token contract, signer, asker', w.last.trace.map((t) => t.circuitId).join() === 'ask,signBidirectional,ask');
const seen = JSON.stringify(w.last.trace.map((t) => t.publicTranscript), (_, v) => (typeof v === 'bigint' ? String(v) : v instanceof Uint8Array ? hex(v) : v));
check("the deposit's path is in the public part of the calls, and its secret is not", seen.includes(hex(P.takePath(P.commitment(secret.in)))) && !seen.includes(hex(secret.in)));
check('the signer was told this id, and when is kept', hex(w.signerState().lastId) === hex(inId) && w.askerState().asked.lookup(inId) === now());
const stored = w.askerState().requests.lookup(inId);
check('the request names the asker, and declares a return that always fits', hex(stored.sender.bytes) === ASKER
  && Buffer.from(stored.outputDeserializationSchema).toString() === '[{"name":"ok","type":"uint256"}]');
const wantIn = box.abi.encodeFunctionData('take', [T.to, paid, x(person.bytes), 1n, now() + HOUR]);
check('it orders exactly this deposit to be taken, by the lockbox', ('0x' + calldata(b.orderOf(inId))) === wantIn && x(b.orderOf(inId).target) === box.to
  && hex(b.orderOf(inId).path) === hex(P.takePath(P.commitment(secret.in))));
await no('a stranger who takes it', 'not its one-time address', () => take(1n, paid, { from: stranger }));
await no('an order with another amount', 'not this deposit', () => take(1n, paid + 1n));
await no('an order with another token', 'not this deposit', () => take(1n, paid, { token: plain.to }));
await no('an order with another Midnight address', 'not this deposit', () => take(1n, paid, { to: '0x' + '34'.repeat(32) }));
await no('an order that comes too late', 'the order has ended', () => take(1n, paid, { until: now() - 1n }));
await no('an order for no deposit', 'no such deposit', () => take(9n, paid));
const landed = await b.carry(inId, inFees);
check('the signed order lands, from the one-time address, and answers "true"', landed.ok && BigInt(landed.back) === 1n
  && (tron || landed.from === oneTime(secret.in)));
check('the deposit is counted', (await books()) === `${paid},0,${paid}`);
await no('a refund after counting', 'not waiting', () => refund(1n));
await yes('anyone may take it again', () => take(1n, paid, { from: stranger }));
check('and that changes nothing', (await books()) === `${paid},0,${paid}`);
const paidIn = landed.answer;
const said = (kind, more) => answer(inId, kind, 21_000_000n, kind === EXECUTED ? TRUE : undefined, more);
await refused('an answer with a changed outcome', 'answer not signed', () => mint({ forCircuit: { ...said(FAILED).forCircuit, outputKind: EXECUTED } }, 1n, paid, inFees));
await refused('an answer from another key', 'answer not signed', () => mint(said(EXECUTED, 12345n), 1n, paid, inFees));
await refused('another amount than was counted', 'answer to another request', () => mint(paidIn, 1n, paid + 1n, inFees));
await refused('another deposit than was counted', 'answer to another request', () => mint(paidIn, 2n, paid, inFees));
await refused('another end than the order had', 'answer to another request', () => mint(paidIn, 1n, paid, inFees, { until: now() }));
await refused('another person than the deposit names', 'answer to another request', () => mint(paidIn, 1n, paid, inFees, { to: { bytes: bytes('44'.repeat(32)) } }));
await refused('an order that failed', 'the deposit was not counted', () => mint(said(FAILED), 1n, paid, inFees));
await refused('an order that never landed', 'the deposit was not counted', () => mint(said(UNVIABLE), 1n, paid, inFees));
// The answer is lost. Somebody else, who knows nothing secret, has the deposit asked for again.
const helpFees = f(0, gas);
const helpId = await ask(1n, paid, helpFees, { secret: secret.helper });
await out.fund(oneTime(secret.helper), 10n ** 17n);
const helped = await b.carry(helpId, helpFees);
await mint(helped.answer, 1n, paid, helpFees, { secret: secret.helper });
check('a lost answer is cured by anybody: one creation, the right kind and amount, for the person of the deposit',
  machine.created(w, P.tokenDomain(bytes(T.to)), paid, person));
await refused('the first answer, found again', 'already created', () => mint(paidIn, 1n, paid, inFees));

console.log(`\n${name}: the limit, and tokens that behave oddly`);
await deposit(LIMIT); // number 2
await no('counting above the limit', 'limit reached', () => take(2n, LIMIT));
await yes('what is above the limit still goes back', () => refund(2n));
check('a token with no limit of its own has the common one', (await box.read('limitOf', [plain.to])) === OTHER && (await box.read('limitOf', [T.to])) === LIMIT);
await yes('an ordinary token comes in', () => deposit(OTHER + 1n, { token: plain.to })); // 3
await no('counting it above the common limit', 'limit reached', () => take(3n, OTHER + 1n, { token: plain.to }));
await behave(CUT);
await deposit(100_000_000n); // 4
check('of a token that takes a cut, what arrived is recorded', (await box.read('deposits', [4n])).amount === 99_000_000n);
await yes('and all of that can go back', () => refund(4n));
await behave();
for (const [what, data] of [['deposit', box.abi.encodeFunctionData('deposit', [T.to, 1n, x(person.bytes), x(secret.in)])], ['refund', box.abi.encodeFunctionData('refund', [3n, wallet])],
  ['take', wantIn], ['pay', box.abi.encodeFunctionData('pay', [T.to, 1n, stranger, x(secret.in), x(secret.in)])]]) {
  await behave(CALLS, box.to, data);
  await deposit(1n);
  check(`refused outside: a token that calls ${what} from inside a transfer: "busy"`, (await T.read('said')).includes(Buffer.from('busy').toString('hex')));
}
await behave();
check('the books still agree', (await books()) === `${paid + 4n},4,${paid}`);

console.log(`\n${name}: going out`);
const sum = 10_000_000n;
await refused('withdraw nothing', 'nothing to pay', () => withdraw(0n, f(0)));
await refused('withdraw to the empty address', 'address not allowed', () => withdraw(sum, f(0), { dest: '00'.repeat(20) }));
await refused('withdraw to the lockbox', 'address not allowed', () => withdraw(sum, f(0), { dest: box.to }));
const outFees = f(0, gas);
const outId = await withdraw(sum, outFees);
const wid = P.payPath(P.commitment(secret.out));
const tokenKind = kindOf(P.tokenDomain(bytes(T.to)));
check("the bridge's own token is taken in", machine.taken(w, tokenKind, sum));
const wantOut = (to, path) => box.abi.encodeFunctionData('pay', [T.to, sum, to, x(wid), x(path)]);
check('it orders exactly this payment', ('0x' + calldata(b.orderOf(outId))) === wantOut(outside, wid) && hex(b.orderOf(outId).path) === hex(wid));
check('the record is under its name, with its owner', ((r) => r.amount === sum && x(r.dest) === outside && hex(r.owner.bytes) === hex(person.bytes))(w.tokenState().withdrawals.lookup(wid)));
await refused('the same secret for a second withdrawal', 'this secret was already used', () => withdraw(sum, f(1)));
await refused('send again no such withdrawal', 'no such withdrawal', () => again(inId, outFees));
const pay = (o = {}) => [T.to, o.amount ?? sum, o.to ?? outside, o.id ?? x(wid), o.path ?? x(wid)];
await no('a payment ordered by a stranger', 'not the bridge', () => payAs(stranger, pay()));
await no("a payment from the bridge's address under another path", 'not the bridge', () => payAs(oneTime(secret.out, P.payPath), pay({ path: x(secret.in) })));
const payer = oneTime(secret.out, P.payPath);
await no('a payment of nothing', 'not that much is counted', () => payAs(payer, pay({ amount: 0n })));
await no('a payment of more than is counted', 'not that much is counted', () => payAs(payer, pay({ amount: paid + 1n })));
// The address refuses the money. The ticket changes it.
await behave(REFUSES, outside);
await out.fund(payer, 10n ** 17n);
const failed = await b.carry(outId, outFees);
check('a payment the token refuses fails, and nothing moves', !failed.ok && failed.why === 'the token refused' && (await books()) === `${paid + 4n},4,${paid}`);
const better = '0x' + 'b7'.repeat(20);
await refused('a ticket for no withdrawal', 'no such withdrawal', () => w.token('ticket', inId));
await w.token('ticket', wid);
const change = P.ticketDomain(wid);
check('anyone has a ticket made, and it goes to the owner', machine.created(w, change, 1n, person));
await refused('changing no such withdrawal', 'no such withdrawal', () => w.token('changeAddress', inId, bytes(better)));
await refused('changing to the lockbox', 'address not allowed', () => w.token('changeAddress', wid, bytes(box.to)));
await refused('changing to the empty address', 'address not allowed', () => w.token('changeAddress', wid, new Uint8Array(20)));
await w.token('changeAddress', wid, bytes(better));
check('changing the address takes in one ticket of this withdrawal', machine.taken(w, kindOf(change), 1n));
check('only the address changed', ((r) => r.amount === sum && x(r.dest) === better && hex(r.owner.bytes) === hex(person.bytes))(w.tokenState().withdrawals.lookup(wid)));
const againFees = f(1, gas);
const againId = await again(wid, againFees);
const helperPath = P.payPath(P.commitment(secret.helper));
check('anyone sends it again, from an address of his own, to the new address', ('0x' + calldata(b.orderOf(againId))) === wantOut(better, helperPath));
await out.fund(oneTime(secret.helper, P.payPath), 10n ** 17n);
if (!tron) await b.carry(await again(wid, f(0, { ...gas, gas: 30_000n })), f(0, { ...gas, gas: 30_000n })); // too little gas: fails, and uses number 0
check('a payment with too little gas moved nothing', !(await box.read('paid', [x(wid)])));
const arrived = await b.carry(againId, againFees);
check('the payment lands and answers "true"', arrived.ok && BigInt(arrived.back) === 1n);
check('the person has the money, and the books agree', (await T.read('balanceOf', [better])) === sum && (await books()) === `${paid - sum + 4n},4,${paid - sum}`);
await behave();
const lateFees = f(1, gas);
const late = await b.carry(await again(wid, lateFees, secret.out), lateFees);
check('refused outside: a second signed payment of the same withdrawal: "already paid"', !late.ok && late.why === 'already paid');
// Somebody calls the token contract without the asker: recorded, nothing asked. A helper finishes it from what is public.
const alone = bytes('6f'.repeat(32));
await w.token('withdraw', bytes(T.to), 1_000_000n, bytes(outside), person, alone);
const aloneName = P.payPath(P.commitment(alone));
const aloneFees = f(2, gas);
const aloneId = await again(aloneName, aloneFees);
check('a withdrawal made without the asker is recorded, and anyone can have it paid', (await b.carry(aloneId, aloneFees)).ok
  && (await T.read('balanceOf', [outside])) === paid + 1_000_000n);
// The issuer destroys part of what the lockbox holds: 14 counted and 4 units waiting, and only 5 dollars are there.
await T.call(wallet, 'shrink', [box.to, 5_000_000n]);
await no('a payment out of money that is waiting', 'this would use waiting money', () => payAs(payer, pay({ amount: 5_000_000n, id: x(secret.in) })));
await yes('a payment that leaves it alone', () => payAs(payer, pay({ amount: 4_999_996n, id: x(secret.in) })));
await no('counting while money is missing', 'money is missing', () => take(5n, 1n));
await no('a new deposit while money is missing', 'money is missing', () => deposit(paid));
await yes('and what is waiting goes back whole', () => refund(5n));

console.log(`\n${name}: clearing`);
const unknown = bytes('99'.repeat(32));
const four = [inId, helpId, inId, unknown];
await w.asker('clear', four);
check('clear passes over a request younger than an hour', w.askerState().requests.member(inId));
w.now += 3600;
await w.asker('clear', four);
check('two requests are gone, and names that are not there do no harm', !w.askerState().requests.member(inId) && !w.askerState().requests.member(helpId));
await refused('the same answer after clearing', 'already created', () => mint(paidIn, 1n, paid, inFees));
w.now -= 3600;

console.log(`\n${name}: the worked example`);
const example = (id, fees) => {
  const { order, owner, u, s } = b.signed(id, fees);
  if (s.from) check('the signed transaction comes from the derived address', s.from === hex(owner));
  return { path: hex(order.path), derivationText: k.addressText(order.path), address: hex(owner), calldata: calldata(order), unsigned: u.bytes,
    signingHash: u.hash, signed: s.bytes, transactionId: s.id, requestId: hex(id) };
};
const pureId = await ask(1n, paid, inFees);
const vectorIn = example(pureId, inFees);
const outAgain = { path: wid, target: bytes(box.to), selector: P.paySelector(), wordCount: 5n, words: b.orderOf(outId).words };
check('the first payment is still in the asker as it was', ('0x' + calldata(outAgain)) === wantOut(outside, wid));
const vector = {
  about: `Worked example for ${name}. Made with a published test key: never use these addresses.`,
  askerAddress: ASKER, tokenContractAddress: TOKEN, rootPublicKey: k.PUBLISHED.root, rootV: ROOT[1], lockbox: box.to.slice(2),
  person: hex(person.bytes), outsideWallet: wallet.slice(2), outsideAddress: outside.slice(2), token: T.to.slice(2), number: '1',
  tokenDomain: hex(P.tokenDomain(bytes(T.to))), tokenKind, answerKey: k.pointHex(w.tokenState().answerKey),
  until: String(now() + HOUR),
  depositCall: box.abi.encodeFunctionData('deposit', [T.to, paid, x(person.bytes), takeOf(secret.in)]).slice(2),
  deposit: { secret: hex(secret.in), commitment: hex(P.commitment(secret.in)), amount: String(paid), fields: inFees, ...vectorIn },
  answer: { ...answer(pureId, EXECUTED, 21_000_000n, TRUE).posted, output: hex(TRUE) },
  withdrawal: { secret: hex(secret.out), commitment: hex(P.commitment(secret.out)), id: hex(wid), amount: String(sum), fields: outFees, ...example(outId, outFees) },
  sendAgain: { secret: hex(secret.helper), path: hex(helperPath), address: oneTime(secret.helper, P.payPath).slice(2), calldata: calldata(b.orderOf(againId)), requestId: hex(againId) },
  ticket: { domain: hex(change), kind: kindOf(change) },
};
const show = (_, v) => (typeof v === 'bigint' ? String(v) : v instanceof Uint8Array ? hex(v) : v);
const file = new URL(`../vectors/${name}.json`, import.meta.url);
const text = JSON.stringify(vector, show, 2) + '\n';
if (process.argv.includes('--write')) writeFileSync(file, text);
check(`the worked example equals vectors/${name}.json`, readFileSync(file, 'utf8') === text);
console.log(`\n${name}: ${checks.passed} checks passed, ${checks.failed} failed`);
process.exit(checks.failed ? 1 : 0);

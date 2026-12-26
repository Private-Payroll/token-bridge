// Plays every way in and out, every refusal, and one worked example, for one network. Usage: node src/run.mjs ethereum|tron [--write]
// The worked example is compared with the file in vectors/. With --write the file is made again.
import { readFileSync, writeFileSync } from 'node:fs';
import * as rt from '@midnight-ntwrk/compact-runtime';
import * as k from './keys.mjs';
import * as networks from './networks.mjs';
import { ASKER, bytes, hex } from './keys.mjs';
import { EXECUTED, FAILED, TOKEN, UNVIABLE, answer, check, checks, refused, world } from './world.mjs';

const net = networks[process.argv[2] ?? 'ethereum'];
const tron = net.name === 'tron';
const USDT = net.tokens.at(-1);
const settings = { network: net.name, chainId: net.chainId, tokens: net.tokens, now: net.start };
const person = { bytes: bytes('33'.repeat(32)) };
const outside = bytes('d8da6bf26964af9d7eed9e03e53415d37aa96045');
const secret = bytes('5e'.repeat(32));
const now = () => BigInt(w.now);
const f = (n, more) => net.fields(n, w.now, more);
const out = net.output(USDT);

let w = await world(settings);
const P = w.tokenModule.pureCircuits;
const inPath = P.depositPath(person, 0n);
const count = (amount, fees, o = {}) =>
  w.asker('count', w.signerRef, o.now ?? now(), o.asset ?? USDT.address, amount, person, 0n, fees);
const mint = (a, amount, fees) => w.token('mint', a.forCircuit, USDT.address, amount, person, 0n, fees);
const withdraw = (amount, fees, o = {}) => w.asker('withdraw', w.signerRef, now(), o.asset ?? USDT.address, amount, o.dest ?? outside,
  person, o.secret ?? secret, fees);
const again = (first, fees) => w.asker(net.again, w.signerRef, now(), first, fees);
const finish = (a, first, fees) => (tron ? w.token('finish', a.forCircuit, first) : w.token('finish', a.forCircuit, first, fees));
const kindOf = (domain) => rt.rawTokenType(domain, TOKEN);
const tokenKind = kindOf(P.tokenDomain(USDT.address));
const same = (list, one) => list.length === 1 && Object.entries(one).every(([key, v]) => list[0][key] === v);
// One creation: this kind, this amount, for this person, and nothing else.
const created = (domain, amount) => same(w.minted(), { domain: hex(domain), amount })
  && same(w.given(), { kind: kindOf(domain), to: hex(person.bytes), amount });
const taken = (kind, amount) => same(w.taken(), { kind, amount }) && w.minted().length === 0;
const word = (h) => h.padStart(64, '0');
const callOf = (id) => {
  const { txParams: t, path } = w.askerState().requests.lookup(id);
  const c = t.calldata.value;
  return [hex(path), hex(t.to ?? t.contractAddress.slice(1)), networks.calldata({ selector: c.selector, wordCount: c.noWords, words: c.words })].join(' ');
};
const orders = (id, path, asset, data) => callOf(id) === [hex(path), hex(asset), data].join(' ');

console.log(`\n${net.name}: setting up`);
await refused('ask before the pair is made', 'not paired', () => count(25_000_000n, f(0)));
await w.asker('pair', w.tokenRef);
await refused('pair twice', 'already paired', () => w.asker('pair', w.tokenRef));
const made = w.tokenState();
check('the answer key equals the one the signers publish for this test key', k.pointHex(made.answerKey) === k.PUBLISHED.answerKey);
check('another path gives the key the signers publish for it',
  k.pointHex(k.pointOf(k.secretFor(k.addressText(bytes(k.PUBLISHED.otherPath))))) === k.PUBLISHED.otherKey);
check('the main address equals an independent calculation', hex(made.mainAddress) === hex(k.addressOf(P.mainPath())));
await refused('no root key', 'no root key', () => fresh((s, a) => [a[0], { x: 0n, y: 0n, identity: true }, ...a.slice(2)]));
await refused('an empty token address', 'empty or repeated token',
  () => world({ ...settings, tokens: net.tokens.map((t) => ({ ...t, address: new Uint8Array(20) })) }));
if (net.tokens.length > 1) {
  await refused('one token named twice', 'empty or repeated token',
    () => world({ ...settings, tokens: net.tokens.map((t) => ({ ...t, address: USDT.address })) }));
}
await refused('a root key that would leave no answer key', 'no answer key', () => world({ ...settings, root: k.compactPoint(k.pointOf(k.ORDER - k.epsilon(k.answerText()) % k.ORDER)) }));
async function fresh(change) {
  const chain = net.chainId === undefined ? [] : [net.chainId];
  const args = change(null, [{ bytes: bytes(ASKER) }, k.compactPoint(k.pointOf(k.ROOT_SECRET)), ...chain,
    net.tokens.map((t) => t.address), net.tokens.map((t) => ({ returnsValue: t.returnsValue, smallest: t.smallest }))]);
  return new w.tokenModule.Contract({}).initialState(rt.createConstructorContext(undefined, '0'.repeat(64)), ...args);
}

console.log(`\n${net.name}: coming in`);
const paid = 25_000_000n;
await refused('a token that is not listed', 'token not listed', () => count(paid, f(0), { asset: bytes('ab'.repeat(20)) }));
await refused('less than the smallest amount', 'amount too small', () => count(999_999n, f(0)));
await refused('a time ahead of the clock', 'time is not now', () => count(paid, f(0), { now: now() + 1200n }));
await refused('a time in the past', 'time is not now', () => count(paid, f(0), { now: now() - 5n }));
if (tron) {
  await refused('an expiry more than a day ahead', 'expires more than a day ahead', () => count(paid, f(0, { ends: now() + 90_000n })));
  await refused('no fee limit', 'fee limit out of range', () => count(paid, f(0, { limit: 0n })));
  await refused('a time stamp Tron cannot hold', 'exceeds int64', () => count(paid, f(0, { made: 2n ** 64n - 1n })));
} else {
  await refused('too little gas', 'gas limit out of range', () => count(paid, f(0, { gas: 99_999n })));
  await refused('too much gas', 'gas limit out of range', () => count(paid, f(0, { gas: 1_000_001n })));
  await refused('a tip above the cap', 'tip above the fee cap', () => count(paid, f(0, { tip: 21_000_000_000n })));
}
const inFees = f(0);
const inId = await count(paid, inFees);
check('three calls in one transaction: token contract, signer, asker',
  w.last.trace.map((t) => t.circuitId).join() === 'count,signBidirectional,count');
check('the signer was told this id', hex(w.signerState().lastId) === hex(inId));
const stored = w.askerState().requests.lookup(inId);
check('the request is stored, and names the asker', hex(stored.sender.bytes) === ASKER);
check('it orders a transfer of exactly this to the main address',
  orders(inId, inPath, USDT.address, 'a9059cbb' + word(hex(made.mainAddress)) + word(paid.toString(16))));
check('the person and the index are published, for whoever mints',
  (({ at, to, index }) => at === now() && hex(to.bytes) === hex(person.bytes) && index === 0n)(w.askerState().asked.lookup(inId)));
const notice = hex(w.signerState().lastNotice.payload);
const paidIn = answer(inId, EXECUTED, 21_000_000n, out);
await refused('an answer with a changed outcome', 'answer not signed', () => mint({ forCircuit: { ...answer(inId, FAILED, 21_000_000n).forCircuit, outputKind: EXECUTED } }, paid, inFees));
await refused('an answer from another key', 'answer not signed', () => mint(answer(inId, EXECUTED, 21_000_000n, out, 12345n), paid, inFees));
await refused('another amount than was moved', 'answer to another request', () => mint(paidIn, paid + 1n, inFees));
await refused('a transfer that failed', 'the transfer did not happen', () => mint(answer(inId, FAILED, 21_000_000n), paid, inFees));
await refused('a transfer that never landed', 'the transfer did not happen', () => mint(answer(inId, UNVIABLE, 21_000_000n), paid, inFees));
await mint(paidIn, paid, inFees);
check('one creation: the right kind and amount, for the right person', created(P.tokenDomain(USDT.address), paid));
await refused('the same answer again', 'already created', () => mint(paidIn, paid, inFees));

console.log(`\n${net.name}: the way back before counting`);
const until = now() + 600n;
await w.token('ticket', person, 0n, outside, until);
const ticketDomain = P.ticketDomain(inPath, outside, until);
check('one ticket is made, for the owner', created(ticketDomain, 1n));
check('what the ticket does is published',
  ((t) => hex(t.path) === hex(inPath) && hex(t.dest) === hex(outside) && t.until === until)(w.tokenState().tickets.lookup(ticketDomain)));
await refused('a ticket that has ended before it is made', 'the ticket has ended', () => w.token('ticket', person, 0n, outside, now()));
await refused('a ticket good for more than a day', 'ends more than a day ahead', () => w.token('ticket', person, 0n, outside, now() + 86_401n));
await refused('the same ticket twice', 'this ticket was already made', () => w.token('ticket', person, 0n, outside, until));
await refused('dropping a ticket that can still be used', 'the ticket has not ended', () => w.token('dropTicket', ticketDomain));
await refused('dropping a ticket that is not there', 'no such ticket', () => w.token('dropTicket', inPath));
const strange = bytes('ab'.repeat(20));
const sendOut = (dest, end) => w.asker('sendOut', w.signerRef, now(), strange, 7n, dest, person, 0n, end, f(1));
await refused('a ticket that has ended', 'the ticket has ended', () => sendOut(outside, now()));
await refused('sending out to the main address', 'address not allowed', () => sendOut(made.mainAddress, until));
const awayFees = f(1);
const awayId = await sendOut(outside, until);
const awayCall = callOf(awayId).split(' ')[2];
check('it takes in one ticket of this path, destination and end', taken(kindOf(ticketDomain), 1n) && !w.tokenState().tickets.member(ticketDomain));
check('it orders a transfer to the ticket\'s destination', orders(awayId, inPath, strange, 'a9059cbb' + word(hex(outside)) + word('7')));
check('an unlisted token declares no return', w.askerState().requests.lookup(awayId).outputDeserializationSchema.every((b) => b === 0));

await w.token('ticket', person, 0n, outside, until);
w.now += 600;
await w.token('dropTicket', ticketDomain);
check('a ticket that has ended is forgotten', !w.tokenState().tickets.member(ticketDomain));
w.now -= 600;

console.log(`\n${net.name}: opening a lane`);
const commitment = P.laneCommitment(secret);
const lane = P.lanePath(commitment);
await refused('a lane for a token that is not listed', 'token not listed',
  () => w.asker('openLane', w.signerRef, now(), strange, commitment, f(0)));
const laneFees = f(0);
const laneId = await w.asker('openLane', w.signerRef, now(), USDT.address, commitment, laneFees);
const laneRequest = w.askerState().requests.lookup(laneId);
check('the approval comes from the main address, for this token', callOf(laneId).startsWith([hex(P.mainPath()), hex(USDT.address), '095ea7b3'].join(' ')));
check('the main address approves the lane, worked out inside the circuit',
  hex(laneRequest.txParams.calldata.value.words[0].slice(12)) === hex(k.addressOf(lane)));

console.log(`\n${net.name}: going out`);
const sum = 10_000_000n;
await refused('withdraw nothing', 'nothing to pay', () => withdraw(0n, f(0)));
await refused('withdraw to the empty address', 'address not allowed', () => withdraw(sum, f(0), { dest: new Uint8Array(20) }));
await refused('withdraw to the main address', 'address not allowed', () => withdraw(sum, f(0), { dest: made.mainAddress }));
await refused('withdraw a token that is not listed', 'token not listed', () => withdraw(sum, f(0), { asset: strange }));
if (!tron) await refused('a number that is not the next', "not the lane's next number", () => withdraw(sum, f(1)));
const outFees = f(0);
const outId = await withdraw(sum, outFees);
const published = JSON.stringify(w.last.trace.map((t) => t.publicTranscript), (_, v) =>
  (typeof v === 'bigint' ? String(v) : v instanceof Uint8Array ? hex(v) : v));
check('the bridge\'s own token is taken in', taken(tokenKind, sum));
const pays = '23b872dd' + word(hex(made.mainAddress)) + word(hex(outside)) + word(sum.toString(16));
check('it orders exactly this payment, from the lane', orders(outId, lane, USDT.address, pays));
check("the lane's path is in the public part of the calls, and its secret is not",
  published.includes(hex(lane)) && !published.includes(hex(secret)));
check('the record is under the id the asker posted', w.tokenState().withdrawals.member(outId));
if (tron) await refused('the same expiry again', "expiry not after the lane's last", () => withdraw(sum, outFees));
else await refused('the same number again', "not the lane's next number", () => withdraw(sum, outFees));
const secondFees = f(1);
const secondId = await withdraw(sum, secondFees); // equal to the first in everything but its number or expiry
const unknown = bytes('99'.repeat(32));
await refused('ask again for no such withdrawal', 'no such withdrawal', () => again(unknown, outFees));
await refused('finish no such withdrawal', 'no such withdrawal', () => finish(answer(outId, EXECUTED, 1n, out), unknown, outFees));
if (tron) {
  await refused('remind with other fields', 'not the same request', () => again(outId, f(0, { limit: 31_000_000n })));
  check('remind gives the same request', hex(await again(outId, outFees)) === hex(outId));
  await refused("one withdrawal finished with another's answer", 'answer to another request', () => finish(answer(secondId, EXECUTED, 5n, out), outId));
  await finish(answer(outId, UNVIABLE, 5n), outId);
  check('a payment that never landed gives the token back, to the return address', created(P.tokenDomain(USDT.address), sum));
  const thirdId = await withdraw(sum, f(2));
  await finish(answer(thirdId, FAILED, 5n), thirdId);
  check('a payment that failed gives it back too', created(P.tokenDomain(USDT.address), sum));
} else {
  const higher = f(0, { tip: 3_000_000_000n, cap: 60_000_000_000n });
  await refused("send again under another withdrawal's number", "not this withdrawal's number", () => again(outId, f(1)));
  const higherId = await again(outId, higher);
  check('higher fees give another id for the same payment', hex(higherId) !== hex(outId) && orders(higherId, lane, USDT.address, pays));
  await refused("one withdrawal finished with another's answer", "not this withdrawal's number", () => finish(answer(secondId, EXECUTED, 5n, out), outId, secondFees));
  await refused("another's answer under its own number", 'answer to another request', () => finish(answer(secondId, EXECUTED, 5n, out), outId, outFees));
  await refused('an attempt that lost its number', 'another attempt may have landed', () => finish(answer(outId, UNVIABLE, 5n), outId, outFees));
  await finish(answer(higherId, FAILED, 5n), outId, higher);
  check('a payment that failed gives the token back, to the return address', created(P.tokenDomain(USDT.address), sum));
}
// Somebody calls the token contract without the asker: recorded, nothing asked. A helper finishes it from what is public.
const alone = bytes('6f'.repeat(32));
await w.token('withdraw', USDT.address, sum, outside, person, alone, f(0));
const [aloneId, record] = [...w.tokenState().withdrawals].find(([, x]) => hex(x.lane) === hex(P.lanePath(P.laneCommitment(alone))));
check('a withdrawal made without the asker is recorded and not asked for', !w.askerState().requests.member(aloneId));
const helped = await again(aloneId, tron ? record.f : f(0));
check('anyone can ask for it, from the public record', hex(helped) === hex(aloneId) && orders(helped, record.lane, USDT.address, pays));
await finish(answer(aloneId, EXECUTED, 6n, out), aloneId, f(0));
await refused('finish twice', 'no such withdrawal', () => finish(answer(outId, FAILED, 5n), outId, outFees));
const secondPaid = answer(secondId, EXECUTED, 6n, out);
await refused('an answer from another key', 'answer not signed', () => finish(answer(secondId, EXECUTED, 6n, out, 777n), secondId, secondFees));
await finish(secondPaid, secondId, secondFees);
check('a payment that arrived creates nothing', w.minted().length === 0 && !w.tokenState().withdrawals.member(secondId));

console.log(`\n${net.name}: clearing`);
const four = [inId, outId, inId, unknown];
await w.asker('clear', four);
check('clear passes over a request younger than an hour', w.askerState().requests.member(inId));
w.now += 3600;
await w.asker('clear', four);
check('two requests are gone, and names that are not there do no harm', !w.askerState().requests.member(inId) && !w.askerState().requests.member(outId));
check('the used deposit is still remembered', w.tokenState().created.member(inId));
await refused('the same answer after clearing', 'already created', () => mint(paidIn, paid, inFees));

// The worked example of the specification: every number below comes out of this run.
const orderIn = { selector: stored.txParams.calldata.value.selector, wordCount: stored.txParams.calldata.value.noWords, words: stored.txParams.calldata.value.words, asset: USDT.address };
const example = (o, fees, path) => {
  const owner = k.addressOf(path);
  const u = net.unsigned(o, fees, owner);
  const s = net.signed(u, k.sign(k.secretFor(k.addressText(path)), bytes(u.hash)));
  if (s.from) check('the signed transaction comes from the derived address', s.from === hex(owner));
  return { path: hex(path), derivationText: k.addressText(path), epsilon: k.epsilon(k.addressText(path)).toString(16).padStart(64, '0'),
    address: hex(owner), calldata: networks.calldata(o), unsigned: u.bytes, signingHash: u.hash, signed: s.bytes, transactionId: s.id };
};
console.log(`\n${net.name}: the worked example`);
const amountWord = bytes(word(sum.toString(16)));
const payment = { selector: P.transferFromSelector(), wordCount: 3n, words: [bytes(word(hex(made.mainAddress))), bytes(word(hex(outside))), amountWord], asset: USDT.address };
const vector = {
  about: `Worked example for ${net.name}. Made with a published test key: never use these addresses.`,
  askerAddress: ASKER, tokenContractAddress: TOKEN, rootPublicKey: k.PUBLISHED.root,
  person: hex(person.bytes), index: '0', outsideAddress: hex(outside), token: hex(USDT.address),
  tokenDomain: hex(P.tokenDomain(USDT.address)),
  tokenKind,
  answerDerivationText: k.answerText(), answerKey: k.pointHex(made.answerKey),
  mainAddress: { path: hex(P.mainPath()), address: hex(made.mainAddress) },
  deposit: { amount: String(paid), fields: inFees, ...example(orderIn, inFees, inPath), requestId: hex(inId),
    executionDest: hex(stored.executionDest), schema: hex(stored.outputDeserializationSchema), notice },
  answer: { ...paidIn.posted, output: hex(out) },
  answerForTheCircuit: { bigRx: paidIn.forCircuit.signature.bigR.x, s: paidIn.forCircuit.signature.s },
  lane: { secret: hex(secret), commitment: hex(commitment), path: hex(lane), address: hex(k.addressOf(lane)), requestId: hex(laneId), fields: laneFees,
    calldata: networks.calldata({ selector: laneRequest.txParams.calldata.value.selector, wordCount: 2n, words: laneRequest.txParams.calldata.value.words }) },
  withdrawal: { amount: String(sum), fields: outFees, ...example(payment, outFees, lane), requestId: hex(outId) },
  sendOut: { token: hex(strange), amount: '7', fields: awayFees, requestId: hex(awayId), calldata: awayCall },
  ticket: { destination: hex(outside), until: String(until), domain: hex(P.ticketDomain(inPath, outside, until)) },
};
const show = (_, v) => (typeof v === 'bigint' ? String(v) : v instanceof Uint8Array ? hex(v) : v);
const file = new URL(`../vectors/${net.name}.json`, import.meta.url);
const text = JSON.stringify(vector, show, 2) + '\n';
if (process.argv.includes('--write')) writeFileSync(file, text);
check(`the worked example equals vectors/${net.name}.json`, readFileSync(file, 'utf8') === text);
console.log(`\n${net.name}: ${checks.passed} checks passed, ${checks.failed} failed`);
process.exit(checks.failed ? 1 : 0);

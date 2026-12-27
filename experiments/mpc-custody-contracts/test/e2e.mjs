// Runs every flow, every rejection, and one worked example, for one chain. Usage: node test/e2e.mjs ethereum|tron [--write], or npm run test:mpc-custody
// The worked example is compared with the file in vectors/. With --write the file is made again.
import { readFileSync, writeFileSync } from 'node:fs';
import * as rt from '@midnight-ntwrk/compact-runtime';
import * as k from '../../shared/test/keys.mjs';
import * as midnight from '../../shared/test/midnight.mjs';
import * as networks from '../../shared/test/networks.mjs';
import { bridge } from './fixtures.mjs';

const { REQUESTER, bytes, hex } = k;
const { EXECUTED, FAILED, TOKEN, UNVIABLE, attest, check, checks, tokenTypeOf, rejects } = midnight;

const net = networks[process.argv[2] ?? 'ethereum'];
const tron = net.name === 'tron';
const USDT = net.tokens.at(-1);
const settings = { network: net.name, chainId: net.chainId, tokens: net.tokens, now: net.start };
const user = { bytes: bytes('33'.repeat(32)) };
const destination = bytes('d8da6bf26964af9d7eed9e03e53415d37aa96045');
const secret = bytes('5e'.repeat(32));
const now = () => BigInt(w.now);
const txFields = (n, more) => net.fields(n, w.now, more);
const returnData = net.output(USDT);

let w = await bridge(settings);
const pure = w.tokenModule.pureCircuits;
const depositPath = pure.depositPath(user, 0n);
const requestCredit = (amount, fields, o = {}) =>
  w.requester('requestCredit', w.signerRef, o.now ?? now(), o.token ?? USDT.address, amount, user, 0n, fields);
const mint = (a, amount, fields) => w.token('mint', a.forCircuit, USDT.address, amount, user, 0n, fields);
const withdraw = (amount, fields, o = {}) => w.requester('withdraw', w.signerRef, now(), o.token ?? USDT.address, amount, o.destination ?? destination,
  user, o.secret ?? secret, fields);
const resubmit = (withdrawalId, fields) => w.requester('resubmitWithdrawal', w.signerRef, now(), withdrawalId, fields);
const settleWithdrawal = (a, withdrawalId, fields) => (tron ? w.token('settleWithdrawal', a.forCircuit, withdrawalId) : w.token('settleWithdrawal', a.forCircuit, withdrawalId, fields));
const tokenTypeHex = tokenTypeOf(pure.tokenDomain(USDT.address));
// One mint: this token type, this amount, for this user, and nothing else.
const mintedTo = (domain, amount) => midnight.mintedTo(w, domain, amount, user);
const received = (type, amount) => midnight.received(w, type, amount);
const word = (h) => h.padStart(64, '0');
const callOf = (id) => {
  const { txParams: t, path } = w.requesterState().requests.lookup(id);
  const c = t.calldata.value;
  return [hex(path), hex(t.to ?? t.contractAddress.slice(1)), networks.calldata({ selector: c.selector, wordCount: c.noWords, words: c.words })].join(' ');
};
const orders = (id, path, token, data) => callOf(id) === [hex(path), hex(token), data].join(' ');

console.log(`\n${net.name}: setting up`);
await rejects('a request before the requester is paired', 'not paired', () => requestCredit(25_000_000n, txFields(0)));
await w.requester('pair', w.tokenRef);
await rejects('pair twice', 'already paired', () => w.requester('pair', w.tokenRef));
const tokenLedger = w.tokenState();
check('the response key equals the one Sig Network publishes for this test key', k.pointHex(tokenLedger.responseKey) === k.PUBLISHED.responseKey);
check('another path gives the key Sig Network publishes for it',
  k.pointHex(k.pointOf(k.secretFor(k.addressText(bytes(k.PUBLISHED.otherPath))))) === k.PUBLISHED.otherKey);
check('the main address equals an independent calculation', hex(tokenLedger.mainAddress) === hex(k.addressOf(pure.mainPath())));
await rejects('root key not set', 'root key not set', () => fresh((s, a) => [a[0], { x: 0n, y: 0n, identity: true }, ...a.slice(2)]));
await rejects('the zero address as a token', 'zero or duplicate token',
  () => bridge({ ...settings, tokens: net.tokens.map((t) => ({ ...t, address: new Uint8Array(20) })) }));
if (net.tokens.length > 1) {
  await rejects('a duplicate token', 'zero or duplicate token',
    () => bridge({ ...settings, tokens: net.tokens.map((t) => ({ ...t, address: USDT.address })) }));
}
await rejects('a root key that would leave no response key', 'response key not set', () => bridge({ ...settings, root: k.compactPoint(k.pointOf(k.ORDER - k.epsilon(k.responseKeyText()) % k.ORDER)) }));
async function fresh(change) {
  const chain = net.chainId === undefined ? [] : [net.chainId];
  const args = change(null, [{ bytes: bytes(REQUESTER) }, k.compactPoint(k.pointOf(k.ROOT_SECRET)), ...chain,
    net.tokens.map((t) => t.address), net.tokens.map((t) => ({ returnsValue: t.returnsValue, minAmount: t.minAmount }))]);
  return new w.tokenModule.Contract({}).initialState(rt.createConstructorContext(undefined, '0'.repeat(64)), ...args);
}

console.log(`\n${net.name}: deposit`);
const depositAmount = 25_000_000n;
await rejects('an unsupported token', 'unsupported token', () => requestCredit(depositAmount, txFields(0), { token: bytes('ab'.repeat(20)) }));
await rejects('less than the minimum amount', 'amount below minimum', () => requestCredit(999_999n, txFields(0)));
await rejects('a time in the future', 'timestamp out of range', () => requestCredit(depositAmount, txFields(0), { now: now() + 1200n }));
await rejects('a time in the past', 'timestamp out of range', () => requestCredit(depositAmount, txFields(0), { now: now() - 5n }));
if (tron) {
  await rejects('an expiry more than a day ahead', 'expiration more than a day ahead', () => requestCredit(depositAmount, txFields(0, { expiration: now() + 90_000n })));
  await rejects('a fee limit of 0', 'fee limit out of range', () => requestCredit(depositAmount, txFields(0, { feeLimit: 0n })));
  await rejects('a timestamp above int64', 'exceeds int64', () => requestCredit(depositAmount, txFields(0, { timestamp: 2n ** 64n - 1n })));
} else {
  await rejects('too little gas', 'gas limit out of range', () => requestCredit(depositAmount, txFields(0, { gasLimit: 99_999n })));
  await rejects('too much gas', 'gas limit out of range', () => requestCredit(depositAmount, txFields(0, { gasLimit: 1_000_001n })));
  await rejects('a priority fee above the maximum fee', 'priority fee above max fee', () => requestCredit(depositAmount, txFields(0, { maxPriorityFeePerGas: 21_000_000_000n })));
}
const creditFields = txFields(0);
const creditRequestId = await requestCredit(depositAmount, creditFields);
check('three calls in one transaction: token contract, Signer, requester',
  w.last.trace.map((t) => t.circuitId).join() === 'requestCredit,signBidirectional,requestCredit');
check('the Signer received this id', hex(w.signerState().lastId) === hex(creditRequestId));
const stored = w.requesterState().requests.lookup(creditRequestId);
check('the request is stored, and names the requester', hex(stored.sender.bytes) === REQUESTER);
check('it orders a transfer of exactly this to the main address',
  orders(creditRequestId, depositPath, USDT.address, 'a9059cbb' + word(hex(tokenLedger.mainAddress)) + word(depositAmount.toString(16))));
check('the user and the index are published, for whoever mints',
  (({ requestedAt, to, index }) => requestedAt === now() && hex(to.bytes) === hex(user.bytes) && index === 0n)(w.requesterState().requestDetails.lookup(creditRequestId)));
const notification = hex(w.signerState().lastNotification.payload);
const depositAttestation = attest(creditRequestId, EXECUTED, 21_000_000n, returnData);
await rejects('an attestation with a changed outcome', 'invalid attestation signature', () => mint({ forCircuit: { ...attest(creditRequestId, FAILED, 21_000_000n).forCircuit, outputKind: EXECUTED } }, depositAmount, creditFields));
await rejects('an attestation from another key', 'invalid attestation signature', () => mint(attest(creditRequestId, EXECUTED, 21_000_000n, returnData, 12345n), depositAmount, creditFields));
await rejects('another amount than was moved', 'request id mismatch', () => mint(depositAttestation, depositAmount + 1n, creditFields));
await rejects('a transfer that failed', 'transfer not executed', () => mint(attest(creditRequestId, FAILED, 21_000_000n), depositAmount, creditFields));
await rejects('a transfer that never landed', 'transfer not executed', () => mint(attest(creditRequestId, UNVIABLE, 21_000_000n), depositAmount, creditFields));
await mint(depositAttestation, depositAmount, creditFields);
check('one mint: the right token type and amount, for the right user', mintedTo(pure.tokenDomain(USDT.address), depositAmount));
await rejects('the same attestation again', 'already minted', () => mint(depositAttestation, depositAmount, creditFields));

console.log(`\n${net.name}: reclaiming a deposit`);
const deadline = now() + 600n;
await w.token('issueTicket', user, 0n, destination, deadline);
const ticketDomain = pure.ticketDomain(depositPath, destination, deadline);
check('one ticket is minted, for the owner', mintedTo(ticketDomain, 1n));
check('what the ticket does is published',
  ((t) => hex(t.path) === hex(depositPath) && hex(t.destination) === hex(destination) && t.deadline === deadline)(w.tokenState().tickets.lookup(ticketDomain)));
await rejects('a ticket whose deadline has already passed', 'ticket expired', () => w.token('issueTicket', user, 0n, destination, now()));
await rejects('a ticket valid for more than a day', 'deadline more than a day ahead', () => w.token('issueTicket', user, 0n, destination, now() + 86_401n));
await rejects('the same ticket twice', 'ticket already issued', () => w.token('issueTicket', user, 0n, destination, deadline));
await rejects('pruning a ticket that can still be used', 'ticket not expired', () => w.token('pruneTicket', ticketDomain));
await rejects('pruning an unknown ticket', 'unknown ticket', () => w.token('pruneTicket', depositPath));
const unsupportedToken = bytes('ab'.repeat(20));
const reclaimDeposit = (destination, end) => w.requester('reclaimDeposit', w.signerRef, now(), unsupportedToken, 7n, destination, user, 0n, end, txFields(1));
await rejects('an expired ticket', 'ticket expired', () => reclaimDeposit(destination, now()));
await rejects('reclaiming to the main address', 'invalid destination', () => reclaimDeposit(tokenLedger.mainAddress, deadline));
const reclaimFields = txFields(1);
const reclaimRequestId = await reclaimDeposit(destination, deadline);
const reclaimCalldata = callOf(reclaimRequestId).split(' ')[2];
check('it uses one ticket of this path, destination and deadline', received(tokenTypeOf(ticketDomain), 1n) && !w.tokenState().tickets.member(ticketDomain));
check('it orders a transfer to the ticket\'s destination', orders(reclaimRequestId, depositPath, unsupportedToken, 'a9059cbb' + word(hex(destination)) + word('7')));
check('an unsupported token declares no return', w.requesterState().requests.lookup(reclaimRequestId).outputDeserializationSchema.every((b) => b === 0));

await w.token('issueTicket', user, 0n, destination, deadline);
w.now += 600;
await w.token('pruneTicket', ticketDomain);
check('an expired ticket is removed', !w.tokenState().tickets.member(ticketDomain));
w.now -= 600;

console.log(`\n${net.name}: opening a payout address`);
const commitment = pure.payoutCommitment(secret);
const payout = pure.payoutPath(commitment);
await rejects('a payout address for an unsupported token', 'unsupported token',
  () => w.requester('openPayoutAddress', w.signerRef, now(), unsupportedToken, commitment, txFields(0)));
const openFields = txFields(0);
const openRequestId = await w.requester('openPayoutAddress', w.signerRef, now(), USDT.address, commitment, openFields);
const openRequest = w.requesterState().requests.lookup(openRequestId);
check('the approval comes from the main address, for this token', callOf(openRequestId).startsWith([hex(pure.mainPath()), hex(USDT.address), '095ea7b3'].join(' ')));
check('the main address approves the payout address, derived inside the circuit',
  hex(openRequest.txParams.calldata.value.words[0].slice(12)) === hex(k.addressOf(payout)));

console.log(`\n${net.name}: withdrawal`);
const withdrawalAmount = 10_000_000n;
await rejects('a withdrawal of 0', 'amount is zero', () => withdraw(0n, txFields(0)));
await rejects('withdraw to the zero address', 'invalid destination', () => withdraw(withdrawalAmount, txFields(0), { destination: new Uint8Array(20) }));
await rejects('withdraw to the main address', 'invalid destination', () => withdraw(withdrawalAmount, txFields(0), { destination: tokenLedger.mainAddress }));
await rejects('withdraw an unsupported token', 'unsupported token', () => withdraw(withdrawalAmount, txFields(0), { token: unsupportedToken }));
if (!tron) await rejects('a nonce that is not the next', "unexpected nonce", () => withdraw(withdrawalAmount, txFields(1)));
const withdrawalFields = txFields(0);
const withdrawalRequestId = await withdraw(withdrawalAmount, withdrawalFields);
const published = JSON.stringify(w.last.trace.map((t) => t.publicTranscript), (_, v) =>
  (typeof v === 'bigint' ? String(v) : v instanceof Uint8Array ? hex(v) : v));
check('the bridged token is received', received(tokenTypeHex, withdrawalAmount));
const expectedPayment = '23b872dd' + word(hex(tokenLedger.mainAddress)) + word(hex(destination)) + word(withdrawalAmount.toString(16));
check('it orders exactly this payment, from the payout address', orders(withdrawalRequestId, payout, USDT.address, expectedPayment));
check("the payout address's path is in the public part of the calls, and its secret is not",
  published.includes(hex(payout)) && !published.includes(hex(secret)));
check('the record is under the request id', w.tokenState().withdrawals.member(withdrawalRequestId));
if (tron) await rejects('the same expiration again', "expiration not after the previous one", () => withdraw(withdrawalAmount, withdrawalFields));
else await rejects('the same nonce again', "unexpected nonce", () => withdraw(withdrawalAmount, withdrawalFields));
const secondFields = txFields(1);
const secondRequestId = await withdraw(withdrawalAmount, secondFields); // equal to the first in everything but its nonce or expiration
const unknown = bytes('99'.repeat(32));
await rejects('resubmitting an unknown withdrawal', 'unknown withdrawal', () => resubmit(unknown, withdrawalFields));
await rejects('settling an unknown withdrawal', 'unknown withdrawal', () => settleWithdrawal(attest(withdrawalRequestId, EXECUTED, 1n, returnData), unknown, withdrawalFields));
if (tron) {
  await rejects('resubmitting with other fields', 'request mismatch', () => resubmit(withdrawalRequestId, txFields(0, { feeLimit: 31_000_000n })));
  check('resubmitting gives the same request', hex(await resubmit(withdrawalRequestId, withdrawalFields)) === hex(withdrawalRequestId));
  await rejects("one withdrawal settled with another's attestation", 'request id mismatch', () => settleWithdrawal(attest(secondRequestId, EXECUTED, 5n, returnData), withdrawalRequestId));
  await settleWithdrawal(attest(withdrawalRequestId, UNVIABLE, 5n), withdrawalRequestId);
  check('a payment that never landed mints the token back, to the refund address', mintedTo(pure.tokenDomain(USDT.address), withdrawalAmount));
  const thirdId = await withdraw(withdrawalAmount, txFields(2));
  await settleWithdrawal(attest(thirdId, FAILED, 5n), thirdId);
  check('a failed payment mints it back too', mintedTo(pure.tokenDomain(USDT.address), withdrawalAmount));
} else {
  const higherFees = txFields(0, { maxPriorityFeePerGas: 3_000_000_000n, maxFeePerGas: 60_000_000_000n });
  await rejects("resubmitting under another withdrawal's nonce", "nonce mismatch", () => resubmit(withdrawalRequestId, txFields(1)));
  const higherId = await resubmit(withdrawalRequestId, higherFees);
  check('higher fees give another id for the same payment', hex(higherId) !== hex(withdrawalRequestId) && orders(higherId, payout, USDT.address, expectedPayment));
  await rejects("one withdrawal settled with another's attestation", "nonce mismatch", () => settleWithdrawal(attest(secondRequestId, EXECUTED, 5n, returnData), withdrawalRequestId, secondFields));
  await rejects("another's attestation under its own nonce", 'request id mismatch', () => settleWithdrawal(attest(secondRequestId, EXECUTED, 5n, returnData), withdrawalRequestId, withdrawalFields));
  await rejects('an attempt whose nonce was used', 'attempt may have been replaced', () => settleWithdrawal(attest(withdrawalRequestId, UNVIABLE, 5n), withdrawalRequestId, withdrawalFields));
  await settleWithdrawal(attest(higherId, FAILED, 5n), withdrawalRequestId, higherFees);
  check('a payment that failed mints the token back, to the refund address', mintedTo(pure.tokenDomain(USDT.address), withdrawalAmount));
}
// Someone calls the token contract directly: the withdrawal is recorded and nothing is requested. Anyone completes it from public data.
const directSecret = bytes('6f'.repeat(32));
await w.token('withdraw', USDT.address, withdrawalAmount, destination, user, directSecret, txFields(0));
const [directRequestId, record] = [...w.tokenState().withdrawals].find(([, x]) => hex(x.payout) === hex(pure.payoutPath(pure.payoutCommitment(directSecret))));
check('a withdrawal made without the requester is recorded and not requested', !w.requesterState().requests.member(directRequestId));
const helped = await resubmit(directRequestId, tron ? record.fields : txFields(0));
check('anyone can request it, from the public record', hex(helped) === hex(directRequestId) && orders(helped, record.payout, USDT.address, expectedPayment));
await settleWithdrawal(attest(directRequestId, EXECUTED, 6n, returnData), directRequestId, txFields(0));
await rejects('settling twice', 'unknown withdrawal', () => settleWithdrawal(attest(withdrawalRequestId, FAILED, 5n), withdrawalRequestId, withdrawalFields));
const secondAttestation = attest(secondRequestId, EXECUTED, 6n, returnData);
await rejects('an attestation from another key', 'invalid attestation signature', () => settleWithdrawal(attest(secondRequestId, EXECUTED, 6n, returnData, 777n), secondRequestId, secondFields));
await settleWithdrawal(secondAttestation, secondRequestId, secondFields);
check('a payment that succeeded mints nothing', w.minted().length === 0 && !w.tokenState().withdrawals.member(secondRequestId));

console.log(`\n${net.name}: pruning`);
const four = [creditRequestId, withdrawalRequestId, creditRequestId, unknown];
await w.requester('prune', four);
check('prune skips a request younger than an hour', w.requesterState().requests.member(creditRequestId));
w.now += 3600;
await w.requester('prune', four);
check('two requests are removed, and unknown ids are skipped', !w.requesterState().requests.member(creditRequestId) && !w.requesterState().requests.member(withdrawalRequestId));
check('the minted deposit is still recorded', w.tokenState().minted.member(creditRequestId));
await rejects('the same attestation after pruning', 'already minted', () => mint(depositAttestation, depositAmount, creditFields));

// The worked example of the specification: every number below comes out of this run.
const creditOrder = { selector: stored.txParams.calldata.value.selector, wordCount: stored.txParams.calldata.value.noWords, words: stored.txParams.calldata.value.words, target: USDT.address };
const example = (o, fields, path) => {
  const owner = k.addressOf(path);
  const u = net.unsigned(o, fields, owner);
  const s = net.signed(u, k.sign(k.secretFor(k.addressText(path)), bytes(u.hash)));
  if (s.from) check('the signed transaction comes from the derived address', s.from === hex(owner));
  return { path: hex(path), derivationText: k.addressText(path), epsilon: k.epsilon(k.addressText(path)).toString(16).padStart(64, '0'),
    address: hex(owner), calldata: networks.calldata(o), unsigned: u.bytes, signingHash: u.hash, signed: s.bytes, transactionId: s.id };
};
console.log(`\n${net.name}: the worked example`);
const amountWord = bytes(word(withdrawalAmount.toString(16)));
const payment = { selector: pure.transferFromSelector(), wordCount: 3n, words: [bytes(word(hex(tokenLedger.mainAddress))), bytes(word(hex(destination))), amountWord], target: USDT.address };
const vector = {
  about: `Worked example for ${net.name}. Made with a published test key: never use these addresses.`,
  requesterAddress: REQUESTER, tokenContractAddress: TOKEN, rootPublicKey: k.PUBLISHED.root,
  user: hex(user.bytes), index: '0', destination: hex(destination), token: hex(USDT.address),
  tokenDomain: hex(pure.tokenDomain(USDT.address)),
  tokenType: tokenTypeHex,
  responseKeyDerivationText: k.responseKeyText(), responseKey: k.pointHex(tokenLedger.responseKey),
  mainAddress: { path: hex(pure.mainPath()), address: hex(tokenLedger.mainAddress) },
  deposit: { amount: String(depositAmount), fields: creditFields, ...example(creditOrder, creditFields, depositPath), requestId: hex(creditRequestId),
    executionDest: hex(stored.executionDest), schema: hex(stored.outputDeserializationSchema), notification },
  attestation: { ...depositAttestation.posted, output: hex(returnData) },
  attestationForCircuit: { bigRx: depositAttestation.forCircuit.signature.bigR.x, s: depositAttestation.forCircuit.signature.s },
  payoutAddress: { secret: hex(secret), commitment: hex(commitment), path: hex(payout), address: hex(k.addressOf(payout)), requestId: hex(openRequestId), fields: openFields,
    calldata: networks.calldata({ selector: openRequest.txParams.calldata.value.selector, wordCount: 2n, words: openRequest.txParams.calldata.value.words }) },
  withdrawal: { amount: String(withdrawalAmount), fields: withdrawalFields, ...example(payment, withdrawalFields, payout), requestId: hex(withdrawalRequestId) },
  reclaimDeposit: { token: hex(unsupportedToken), amount: '7', fields: reclaimFields, requestId: hex(reclaimRequestId), calldata: reclaimCalldata },
  ticket: { destination: hex(destination), deadline: String(deadline), domain: hex(pure.ticketDomain(depositPath, destination, deadline)) },
};
const show = (_, v) => (typeof v === 'bigint' ? String(v) : v instanceof Uint8Array ? hex(v) : v);
const file = new URL(`../vectors/${net.name}.json`, import.meta.url);
const text = JSON.stringify(vector, show, 2) + '\n';
if (process.argv.includes('--write')) writeFileSync(file, text);
check(`the worked example equals vectors/${net.name}.json`, readFileSync(file, 'utf8') === text);
console.log(`\n${net.name}: ${checks.passed} checks passed, ${checks.failed} failed`);
process.exit(checks.failed ? 1 : 0);

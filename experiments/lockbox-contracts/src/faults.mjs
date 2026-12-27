// Faults, each put into a copy of the contracts. The run must notice every one. Needs COMPACT_TOOLS, as build.sh does.
// Usage: node src/faults.mjs [first] [last], to play only some of them.
import { play } from '../../shared/src/faults.mjs';

const T = 'common/token.compact';
const S = 'outside/Lockbox.sol';
const R = 'outside/LockboxWithRescue.sol';
play('lockbox-contracts', [
  ['ask names another amount', T, 'numericAbiWord(amount), to.bytes', 'numericAbiWord((amount + 1) as Uint<64>), to.bytes'],
  ['a payment goes to another address', T, 'evmAddressAbiWord(w.dest)', 'evmAddressAbiWord(w.asset)'],
  ['a payment has the name of its sender and not of the withdrawal', T, 'evmAddressAbiWord(w.dest), id, path]', 'evmAddressAbiWord(w.dest), path, path]'],
  ['mint creates one unit too many', T, 'mintUnshieldedToken(tokenDomain(t), m,', 'mintUnshieldedToken(tokenDomain(t), (m + 1) as Uint<64>,'],
  ['mint forgets the deposit', T, '  created.insert(n);\n', ''],
  ['mint accepts any outcome', T, '  assert(a.outputKind == OutputKind.executed, "the deposit was not counted");\n', ''],
  ['mint does not look at the signature', T, '  assert(verifyRespondBidirectionalAttestationV1(a, answerKey), "answer not signed by the signers");\n', ''],
  ['mint does not compare the answer with the deposit', T, '  assert(a.requestId == idOf<5>(built<5>(asker, o, disclose(f))), "answer to another request");\n', ''],
  ['withdraw takes in a worthless kind', T, 'receiveUnshielded(tokenType(tokenDomain(a)', 'receiveUnshielded(tokenType(pad(32, "worthless")'],
  ['one secret serves two withdrawals', T, '  assert(!withdrawals.member(id), "this secret was already used");\n', ''],
  ['a ticket goes to somebody else', T, 'withdrawals.lookup(i).owner));', 'UserAddress { bytes: i }));'],
  ['the address changes without a ticket', T, '  receiveUnshielded(tokenType(ticketDomain(i), kernel.self()), 1);\n', ''],
  ['a ticket for one withdrawal changes any', T, 'tokenType(ticketDomain(i), kernel.self())', 'tokenType(ticketDomain(pad(32, "")), kernel.self())'],
  ['clear removes a fresh request', 'common/asker.compact', ' && blockTimeGte((asked.lookup(id) + 3600) as Uint<64>)', ''],
  ['an order to take may live for ever', T, '  assert(blockTimeGte((end - 86400) as Uint<64>), "ends more than a day ahead");\n', ''],
  ['a deposit is recorded as sent, not as it arrived', S, 'uint256 arrived = held - before;', 'uint256 arrived = amount;'],
  ['a deposit is not kept apart', S, '        waiting[token] += arrived;\n', '        waiting[token] += 0;\n'],
  ['anybody can refund', S, '        require(msg.sender == d.from, "not the depositor");\n', ''],
  ['a refund forgets to remove the deposit', S, '        delete deposits[number];\n', ''],
  ['a counted deposit can be refunded', S, 'require(d.state == State.waiting, "not waiting");', 'require(d.state != State.none, "not waiting");'],
  ['take does not compare the words', S, '        require(d.token == token && d.amount == amount && d.to == to, "not this deposit");\n', ''],
  ['anybody can count a deposit', S, '        require(msg.sender == d.taker, "not its one-time address");\n', ''],
  ['counting again adds again', S, 'if (d.state == State.counted) return true;', ''],
  ['a late order still counts', S, '        require(block.timestamp <= until, "the order has ended");\n', ''],
  ['a token that can never be counted is taken in', S, '        require(limitOf(token) > 0, "this token is never counted");\n', ''],
  ['a lockbox that is short takes deposits in', S, '        require(before >= waiting[token] + counted[token], "money is missing");\n', ''],
  ['a lockbox that is short goes on counting', S, '        require(IBalance(token).balanceOf(address(this)) >= waiting[token] + counted[token], "money is missing");\n', ''],
  ['there is no limit', S, '        require(counted[token] <= limitOf(token), "limit reached");\n', ''],
  ['anybody can order a payment', S, '        require(msg.sender == derived(path), "not the bridge");\n', ''],
  ['a payment is not remembered', S, '        paid[id] = true;\n', ''],
  ['a payment is not taken off the counted money', S, '        counted[token] -= amount;\n', ''],
  ['a payment can use waiting money', S, '        require(IBalance(token).balanceOf(address(this)) >= waiting[token], "this would use waiting money");\n', ''],
  ['what left is not measured', S, '        require(IBalance(token).balanceOf(address(this)) + amount == before, "another amount left");\n', ''],
  ['a transfer that failed is not noticed', S, '        require(ok, "the token refused");\n', ''],
  ['a token can call back', S, '        require(!busy, "busy");\n', ''],
  ['an address is derived for another asker', S, 'askerHex1, askerHex2, ":"', 'askerHex2, askerHex1, ":"'],
  ['the rescue opens without a notice', R, ' && block.timestamp > announced + notice', '', 'rescue'],
  ['a payment counts as a sign of life', R, 'if (didCount) lastHeard', 'lastHeard', 'rescue'],
  ['orders go on after the opening', R, '        require(!opened(), "the rescue has opened");\n', '', 'rescue'],
  ['the committee can pay while asleep', R, '        require(opened(), "still asleep");\n', '', 'rescue'],
]);

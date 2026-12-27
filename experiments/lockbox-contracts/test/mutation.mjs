// Mutants, each put into a copy of the contracts. The tests must detect every one. Needs COMPACT_TOOLS, as build.sh does.
// Usage: node test/mutation.mjs [first] [last], to run only some of them.
import { mutate } from '../../shared/test/mutation.mjs';

const T = 'common/token.compact';
const S = 'solidity/Lockbox.sol';
const R = 'solidity/LockboxWithRecovery.sol';
mutate('lockbox-contracts', [
  ['requestCredit names another amount', T, 'numericAbiWord(amount), to.bytes', 'numericAbiWord((amount + 1) as Uint<64>), to.bytes'],
  ['a payment goes to another address', T, 'evmAddressAbiWord(withdrawal.destination)', 'evmAddressAbiWord(withdrawal.token)'],
  ['a payment carries the id of its sender and not of the withdrawal', T, 'evmAddressAbiWord(withdrawal.destination), withdrawalId, path]', 'evmAddressAbiWord(withdrawal.destination), path, path]'],
  ['mint mints one unit too many', T, 'mintUnshieldedToken(tokenDomain(publicToken), publicAmount,', 'mintUnshieldedToken(tokenDomain(publicToken), (publicAmount + 1) as Uint<64>,'],
  ['mint does not record the deposit id', T, '  minted.insert(publicDepositId);\n', ''],
  ['mint accepts any outcome', T, '  assert(publicAttestation.outputKind == OutputKind.executed, "deposit not credited");\n', ''],
  ['mint does not verify the signature', T, '  assert(verifyRespondBidirectionalAttestationV1(publicAttestation, responseKey), "invalid attestation signature");\n', ''],
  ['mint does not compare the attestation with the deposit', T, '  assert(publicAttestation.requestId == requestIdOf<5>(buildRequest<5>(requester, order, disclose(fields))), "request id mismatch");\n', ''],
  ['withdraw takes in a worthless token type', T, 'receiveUnshielded(tokenType(tokenDomain(publicToken)', 'receiveUnshielded(tokenType(pad(32, "worthless")'],
  ['one secret serves two withdrawals', T, '  assert(!withdrawals.member(withdrawalId), "secret already used");\n', ''],
  ['a ticket goes to someone else', T, 'withdrawals.lookup(id).owner));', 'UserAddress { bytes: id }));'],
  ['the destination changes without a ticket', T, '  receiveUnshielded(tokenType(ticketDomain(id), kernel.self()), 1);\n', ''],
  ['a ticket for one withdrawal changes any', T, 'tokenType(ticketDomain(id), kernel.self())', 'tokenType(ticketDomain(pad(32, "")), kernel.self())'],
  ['prune removes a fresh request', 'common/requester.compact', ' && blockTimeGte((requestedAt.lookup(id) + 3600) as Uint<64>)', ''],
  ['an order to credit can have a deadline more than a day ahead', T, '  assert(blockTimeGte((publicDeadline - 86400) as Uint<64>), "deadline more than a day ahead");\n', ''],
  ['a deposit is recorded as sent, not as received', S, 'uint256 received = held - before;', 'uint256 received = amount;'],
  ['a deposit is not added to pending', S, '        totalPending[token] += received;\n', '        totalPending[token] += 0;\n'],
  ['anyone can refund', S, '        require(msg.sender == d.depositor, "caller is not the depositor");\n', ''],
  ['a refund does not remove the deposit', S, '        delete deposits[depositId];\n', ''],
  ['a credited deposit can be refunded', S, 'require(d.state == State.Pending, "deposit not pending");', 'require(d.state != State.None, "deposit not pending");'],
  ['credit does not compare the arguments', S, '        require(d.token == token && d.amount == amount && d.to == to, "deposit mismatch");\n', ''],
  ['anyone can credit a deposit', S, '        require(msg.sender == d.creditAddress, "caller is not the credit address");\n', ''],
  ['a second credit counts twice', S, 'if (d.state == State.Credited) return true;', ''],
  ['a late order still credits', S, '        require(block.timestamp <= deadline, "order expired");\n', ''],
  ['an unsupported token is accepted', S, '        require(limitOf(token) > 0, "unsupported token");\n', ''],
  ['a lockbox with insufficient backing accepts deposits', S, '        require(before >= totalPending[token] + totalCredited[token], "insufficient backing");\n', ''],
  ['a lockbox with insufficient backing goes on crediting', S, '        require(IBalance(token).balanceOf(address(this)) >= totalPending[token] + totalCredited[token], "insufficient backing");\n', ''],
  ['the limit is not enforced', S, '        require(totalCredited[token] <= limitOf(token), "limit exceeded");\n', ''],
  ['anyone can order a payment', S, '        require(msg.sender == deriveAddress(path), "caller is not the bridge");\n', ''],
  ['a paid withdrawal is not recorded', S, '        withdrawalPaid[withdrawalId] = true;\n', ''],
  ['a payment is not subtracted from credited', S, '        totalCredited[token] -= amount;\n', ''],
  ['a payment can use pending funds', S, '        require(IBalance(token).balanceOf(address(this)) >= totalPending[token], "would use pending funds");\n', ''],
  ['the transferred amount is not checked', S, '        require(IBalance(token).balanceOf(address(this)) + amount == before, "transfer amount mismatch");\n', ''],
  ['a failed transfer is ignored', S, '        require(ok, "token call failed");\n', ''],
  ['a token can reenter', S, '        require(!entered, "reentrant call");\n', ''],
  ['an address is derived for another requester', S, 'requesterHex1, requesterHex2, ":"', 'requesterHex2, requesterHex1, ":"'],
  ['recovery opens without the notice period', R, ' && block.timestamp > announcedAt + noticePeriod', '', 'recovery'],
  ['a payment counts as activity', R, 'if (didCredit) lastActivity', 'lastActivity', 'recovery'],
  ['orders go on while recovery is open', R, '        require(!recoveryOpen(), "recovery is open");\n', '', 'recovery'],
  ['the committee can pay before recovery is open', R, '        require(recoveryOpen(), "recovery is not open");\n', '', 'recovery'],
]);

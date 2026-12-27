// 20 mutants, each put into a copy of the contracts. The tests must detect every one. Needs COMPACT_TOOLS, as build.sh does.
// Usage: node test/mutation.mjs [first] [last], to run only some of them.
import { mutate } from '../../shared/test/mutation.mjs';

const T = 'common/token.compact';
mutate('mpc-custody-contracts', [
  ['reclaimDeposit takes a ticket for another destination', T, 'const domain = ticketDomain(path, publicDestination, publicDeadline)', 'const domain = ticketDomain(path, default<Bytes<20>>, publicDeadline)'],
  ['requestCredit orders a transfer to another address', T, '[evmAddressAbiWord(mainAddress), numericAbiWord(amount)', '[evmAddressAbiWord(token), numericAbiWord(amount)'],
  ['a payment goes to another address', T, 'evmAddressAbiWord(withdrawal.destination)', 'evmAddressAbiWord(withdrawal.token)'],
  ['a payment comes from the payout address and not the main address', T, '[evmAddressAbiWord(mainAddress), evmAddressAbiWord(withdrawal.destination)', '[evmAddressAbiWord(withdrawal.token), evmAddressAbiWord(withdrawal.destination)'],
  ['mint mints one unit too many', T, 'mintUnshieldedToken(tokenDomain(publicToken), publicAmount,', 'mintUnshieldedToken(tokenDomain(publicToken), (publicAmount + 1) as Uint<64>,'],
  ['mint does not record the deposit', T, '  minted.insert(publicAttestation.requestId);\n', ''],
  ['mint accepts any outcome', T, '  assert(publicAttestation.outputKind == OutputKind.executed, "transfer not executed");\n', ''],
  ['the same ticket can be issued twice', T, '  assert(!tickets.member(domain), "ticket already issued");\n', ''],
  ['a ticket can have a deadline more than a day ahead', T, '  assert(blockTimeGte((ticket.deadline - 86400) as Uint<64>), "deadline more than a day ahead");\n', ''],
  ['a ticket that can still be used is pruned', T, '  assert(blockTimeGte(tickets.lookup(publicDomain).deadline), "ticket not expired");\n', ''],
  ['withdraw takes in a worthless token type', '*/token.compact', 'receiveUnshielded(tokenType(tokenDomain(publicToken)', 'receiveUnshielded(tokenType(pad(32, "worthless")'],
  ['settleWithdrawal gives the token to someone else', '*/token.compact', 'right<ContractAddress, UserAddress>(withdrawal.refundTo)', 'right<ContractAddress, UserAddress>(UserAddress { bytes: withdrawal.payout })'],
  ['settleWithdrawal returns nothing after a failed payment', '*/token.compact', 'if (publicAttestation.outputKind != OutputKind.executed)', 'if (publicAttestation.outputKind == OutputKind.unviable)'],
  ['settleWithdrawal does not verify the signature', '*/token.compact', '  assert(verifyRespondBidirectionalAttestationV1(publicAttestation, responseKey), "invalid attestation signature");\n', ''],
  ['the constructor accepts a token twice', 'ethereum/token.compact', ' && !supportedTokens.member(token)', ''],
  ['two withdrawals may share a nonce', 'ethereum/token.compact', 'nextPayoutNonce.insert(payout, (publicFields.nonce + 1) as Uint<64>)', 'nextPayoutNonce.insert(payout, publicFields.nonce)'],
  ['settleWithdrawal does not compare the nonce', 'ethereum/token.compact', /(const publicFields = disclose\(fields\);\n  assert\(withdrawals[^\n]*\n[^\n]*\n)  assert\(publicFields\.nonce[^\n]*\n/, ''],
  ['two withdrawals may share an expiration', 'tron/token.compact', 'lastPayoutExpiration.insert(payout, publicFields.expiration)', 'lastPayoutExpiration.insert(payout, 0)'],
  ['the Tron fields are not recorded', 'tron/token.compact', 'payout: payout, fields: publicFields }', 'payout: payout, fields: default<TxFields> }'],
  ['prune removes a fresh request', '*/requester.compact', ' && blockTimeGte((requestDetails.lookup(id).requestedAt + 3600) as Uint<64>)', ''],
]);

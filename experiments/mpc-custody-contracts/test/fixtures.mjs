// The two contracts of this design, set up with a published test key.
import { REQUESTER, ROOT_SECRET, bytes, compactPoint, pointOf } from '../../shared/test/keys.mjs';
import { runtime } from '../../shared/test/midnight.mjs';

export function bridge({ network, chainId, tokens, now, root = compactPoint(pointOf(ROOT_SECRET)) }) {
  const chain = chainId === undefined ? [] : [chainId];
  return runtime({ design: 'mpc-custody-contracts', network, now,
    called: ['requestCredit', 'reclaimDeposit', 'openPayoutAddress', 'withdraw', 'resubmitWithdrawal'],
    constructorArgs: [{ bytes: bytes(REQUESTER) }, root, ...chain, tokens.map((t) => t.address),
      tokens.map((t) => ({ returnsValue: t.returnsValue, minAmount: t.minAmount }))] });
}

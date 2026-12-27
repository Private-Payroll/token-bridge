// The two contracts of this design, made with a published test key.
import { ASKER, ROOT_SECRET, bytes, compactPoint, pointOf } from '../../shared/src/keys.mjs';
import { machine } from '../../shared/src/machine.mjs';

export function world({ network, chainId, tokens, now, root = compactPoint(pointOf(ROOT_SECRET)) }) {
  const chain = chainId === undefined ? [] : [chainId];
  return machine({ design: 'mpc-custody-contracts', network, now,
    called: ['count', 'sendOut', 'openLane', 'withdraw', network === 'tron' ? 'remind' : 'sendAgain'],
    made: [{ bytes: bytes(ASKER) }, root, ...chain, tokens.map((t) => t.address),
      tokens.map((t) => ({ returnsValue: t.returnsValue, smallest: t.smallest }))] });
}

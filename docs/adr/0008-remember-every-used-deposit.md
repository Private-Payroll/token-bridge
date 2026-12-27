# 0008: Remember every used deposit

Status: **proposed**, 27 December 2026

## The situation

An answer stays valid for ever. Without a memory, the same answer could create the token twice.

## The decision

The token contract keeps the identity of every deposit it has created a token for, and never removes one. In mpc-custody that is the id of the request that moved it. In the lockbox design it is the number the lockbox gave it, so that a deposit may be asked for as often as needed. The lockbox does the same with every withdrawal it has paid.

## What follows

- The rule is one line and needs no clock and no block height.
- The state grows with every deposit, by 96 bytes in mpc-custody and 63 in the lockbox design. The messenger never reads it ([0001](0001-two-contracts-on-midnight.md)). Whether Midnight minds is [M6](../open-questions.md#for-midnight).

## What was refused

| Instead | Why not |
|---|---|
| Sig Network's own way: stamp each request with the highest outside block seen so far, refuse an answer that is not above the stamp, and forget the request when it is closed ([the erc20-vault's two counters](https://github.com/sig-net/midnight-examples/blob/fe064a6d59a191c7265af1ca4aab357e2d0a4bc8/examples/erc20-vault/docs/contention-handling.md?plain=1#L26-L50)) | a good design, in which nobody collides and no honest late answer is refused. It needs a compiler that is not final yet ([0.38.0-rc.1](https://github.com/sig-net/midnight-examples/blob/fe064a6d59a191c7265af1ca4aab357e2d0a4bc8/README.md?plain=1#L221)). And a request that never lands stays open and stored, so a stranger can still make the state grow. A few bytes for each deposit is the simpler rule. To be looked at again when that compiler is final |
| Remember for a while | the answer does not expire |

## What shows it

`already created` is refused in the local machine, also after the request was cleared. Taking the rule out breaks both models: [mpc-custody](../../experiments/mpc-custody-model/), [lockbox](../../experiments/lockbox-model/).

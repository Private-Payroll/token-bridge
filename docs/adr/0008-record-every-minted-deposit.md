# 0008: Record every minted deposit

Status: **proposed**, 27 December 2026

## Context

An attestation stays valid permanently. Without a record, the same attestation could mint the token twice.

## Decision

The token contract records the identity of every deposit it has minted, and never removes one. In mpc-custody this is the id of the request that moved the deposit. In the lockbox design it is the deposit id that the lockbox gave it, so that the credit of a deposit may be requested as often as needed. In the same way, the lockbox records every withdrawal it has paid.

## Consequences

- The rule is one line and needs no clock and no block height.
- The state grows with every deposit, by 96 or 97 bytes in mpc-custody and 63 bytes in the lockbox design. Sig Network never reads it ([0001](0001-two-contracts-on-midnight.md)). Whether this growth is a problem for Midnight is [M6](../open-questions.md#for-midnight).

## Alternatives considered

| Instead | Why not |
|---|---|
| Sig Network's own method: stamp each request with the highest external block seen so far, reject an attestation that is not above the stamp, and forget the request when it is settled ([the erc20-vault's two counters](https://github.com/sig-net/midnight-examples/blob/fe064a6d59a191c7265af1ca4aab357e2d0a4bc8/examples/erc20-vault/docs/contention-handling.md?plain=1#L26-L50)) | a good design, in which no one collides and no honest late attestation is rejected. It needs a compiler that is not final yet ([0.38.0-rc.1](https://github.com/sig-net/midnight-examples/blob/fe064a6d59a191c7265af1ca4aab357e2d0a4bc8/README.md?plain=1#L221)). And a request that never lands stays open and stored, so a third party can still make the state grow. A few bytes for each deposit is the simpler rule. To be reconsidered when that compiler is final |
| Keep the record only for a limited time | the attestation does not expire |

## Evidence

Local tests show that `already minted` rejects a second mint, also after the request was pruned. Removing the rule breaks both models: [mpc-custody](../../experiments/mpc-custody-model/), [lockbox](../../experiments/lockbox-model/).

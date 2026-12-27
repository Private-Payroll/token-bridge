# 0014: An exact limit that never changes

Status: **proposed**, 27 December 2026. For the lockbox design only.

## Context

No one can pause or repair these contracts ([0005](0005-no-admin-keys.md)). What a fault or a stolen key can cost has to be bounded in some other way, and a bridge should be able to start small.

## Decision

The lockbox does not credit a deposit above a limit for each token, set when the lockbox is created. The limit applies to funds that are credited and still in the lockbox, so room returns as users withdraw. A deposit above the limit stays pending, and its depositor can refund it at any time.

## Consequences

- The limit is exact, because every deposit passes through the one contract that keeps the total.
- It caps the balance at any one time, not the total an attacker takes over time.
- A higher limit later means another bridge with another token.
- Someone with enough funds can fill the limit, and stop new deposits from being credited until they withdraw. An order already on its way then fails, and its fee is lost.

## Alternatives considered

| Instead | Why not |
|---|---|
| A total kept by the token contract on Midnight | everybody who deposits or withdraws at the same moment would collide, or it would be only [a soft limit](../designs/mpc-custody/README.md#deferred-options) |
| A limit that rises on dates fixed at the start | it rises even when a fault is known, and no one can stop it |
| A limit that someone can change | that is a key |

## Evidence

`limit exceeded` was run in [local tests](../../experiments/lockbox-contracts/), for a token's own limit and the default limit. See `limit` in the [model](../../experiments/lockbox-model/).

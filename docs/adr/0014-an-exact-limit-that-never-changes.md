# 0014: An exact limit that never changes

Status: **proposed**, 27 December 2026. For the lockbox design only.

## The situation

Nobody can pause or repair these contracts ([0005](0005-nobody-holds-a-key.md)). What a fault or a stolen key can cost has to be bounded some other way, and a bridge should be able to start small.

## The decision

The lockbox refuses to count above a limit for each token, given when it is created. It is on money that is counted and still there, so room comes back as people leave. A deposit above it waits, and goes back when its depositor wants.

## What follows

- The limit is exact, because every deposit passes the one contract that keeps the sum.
- It bounds one moment. A thief goes on taking what arrives.
- A higher limit later is another bridge with another token.
- Somebody with enough money can fill it, and close the bridge to new deposits until he leaves. An order already on its way then fails, and its fee is lost.

## What was refused

| Instead | Why not |
|---|---|
| A sum kept by the token contract on Midnight | everybody who comes in or goes out at the same moment would collide, or it would be only [a soft limit](../designs/mpc-custody/README.md#options-left-open) |
| A limit that rises on dates fixed at the start | it rises also when a fault is known, and nobody can stop it |
| A limit that somebody can change | that is a key |

## What shows it

`limit reached` was run in the [local machine](../../experiments/lockbox-contracts/), for a token's own limit and the common one. `limit` in the [model](../../experiments/lockbox-model/).

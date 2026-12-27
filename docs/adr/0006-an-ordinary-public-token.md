# 0006: An ordinary public token

Status: **proposed**, 27 December 2026

## Context

The result on Midnight could be a private (shielded) token, a public (unshielded) one, or a balance kept inside our own contract.

## Decision

The bridge mints an ordinary **public** token, with one token type for each external token. That token type belongs to the token contract alone ([standard-library.compact:118-120](https://github.com/LFDT-Minokawa/compact/blob/60d8bf03033698ffcad47d905f861fcfae639859/compiler/standard-library.compact#L118-L120)).

## Consequences

- Any wallet and any contract can use the bridged token without knowing about the bridge.
- Only a user's address can receive a deposit or a returned withdrawal. A contract that is to receive tokens has to take part in that very transaction, and `mint` is open to anyone. So a contract gets the bridged token from a user, like any other token.
- Anyone can count how much was minted.
- The amount and the Midnight address are public. They are in the request anyway.
- The bridged tokens of two bridges are different tokens, even for the same external token.
- One mint is at most 2^64 - 1 units ([standard-library.compact:298-311](https://github.com/LFDT-Minokawa/compact/blob/60d8bf03033698ffcad47d905f861fcfae639859/compiler/standard-library.compact#L298-L311)).

## Alternatives considered

| Instead | Why not |
|---|---|
| A private token from the start | the deposit already shows the amount and the address in public, so it would promise more than it gives. Making it private is a separate step, for a separate contract |
| A balance inside the contract | no other contract could use it |

## Evidence

The mint, with its token type and amount, was read back in local tests.

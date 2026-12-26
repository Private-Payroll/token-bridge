# 0006: An ordinary public token

Status: **proposed**, 27 December 2026

## The situation

The result on Midnight could be a private (shielded) token, a public (unshielded) one, or a balance kept inside our own contract.

## The decision

The bridge creates an ordinary **public** token, one kind for each outside token, whose kind belongs to the token contract alone ([standard-library.compact:118-120](https://github.com/LFDT-Minokawa/compact/blob/60d8bf03033698ffcad47d905f861fcfae639859/compiler/standard-library.compact#L118-L120)).

## What follows

- Any wallet and any contract can use it without knowing about the bridge.
- Only a person's address can receive a deposit or a returned withdrawal. A contract that is to receive has to take part in that very transaction, and `mint` is open to anybody. It gets the token from a person, as any other.
- Anybody can count how much was created.
- The amount and the Midnight address are public. They are in the request anyway.
- Two bridges' tokens are different tokens, also for the same outside token.
- One creation is at most 2^64 - 1 units ([standard-library.compact:298-311](https://github.com/LFDT-Minokawa/compact/blob/60d8bf03033698ffcad47d905f861fcfae639859/compiler/standard-library.compact#L298-L311)).

## What was refused

| Instead | Why not |
|---|---|
| A private token from the start | the deposit shows amount and address in public already, so it would promise more than it gives. Making it private is a step of its own, for a separate contract |
| A balance inside the contract | no other contract could use it |

## What shows it

The creation, with its kind and amount, was read back in the local machine.

# 0005: Nobody holds a key

Status: **proposed**, 27 December 2026

## The situation

Bridges are often lost through the key that could upgrade or pause them. And whoever can stop a payment can also demand something for letting it go.

## The decision

No owner, no administrator, no pause, no upgrade, on any network. Contracts on Midnight are deployed with no maintenance authority, and the lockbox has no function that changes it. The steps that set a bridge up can be done by anyone, once, with the same result.

## What follows

- Nobody can take, hold or be forced to hold the money, us included.
- **A fault can never be repaired,** and if Midnight stops accepting their circuits ([Midnight docs, contract updatability](https://docs.midnight.network/guides/making-decision-on-contract-updatability), [M1](../open-questions.md#for-midnight)), the contracts cannot follow. Nor can new ones take over, because every outside address comes from the asker's.
- Every circuit has to be in the first deployment.
- It says nothing about the messenger, which can still take everything ([threat model](../threat-model.md)).

## What was refused

| Instead | Why not |
|---|---|
| A maintenance authority held by a committee | the committee could replace the circuits and take everything |
| A pause that can only stop | on the way out, stopping is holding |
| An authority that is given up later | until then it is a key like any other |

The lockbox design has an [option](../designs/lockbox/contracts.md#option-a-rescue-that-sleeps) that is an exception to this, and says so. On Tron, whoever creates a contract keeps [three settings](../designs/lockbox/contracts.md#where-ethereum-and-tron-differ) that touch no money.

## What shows it

That a second `pair` is refused was run in the local machine, in both designs.

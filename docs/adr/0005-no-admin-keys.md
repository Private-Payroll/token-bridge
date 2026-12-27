# 0005: No admin keys

Status: **proposed**, 27 December 2026

## Context

Bridges are often lost through the key that could upgrade or pause them. And whoever can stop a payment can also demand something in return for releasing it.

## Decision

No owner, no administrator, no pause and no upgrade, on any network. Contracts on Midnight are deployed with no maintenance authority, and the lockbox has no function that changes it. The steps that set up a bridge can be taken by anyone, once each, with the same result.

## Consequences

- No one, including us, can take or hold the funds, or be forced to hold them.
- **A fault can never be repaired,** and if Midnight stops accepting the circuits of these contracts ([Midnight docs, contract updatability](https://docs.midnight.network/guides/making-decision-on-contract-updatability), [M1](../open-questions.md#for-midnight)), the contracts cannot follow. New contracts cannot take over either, because every external address is derived from the requester's address.
- Every circuit has to be in the first deployment.
- This says nothing about Sig Network, which can still take everything ([threat model](../threat-model.md)).

## Alternatives considered

| Instead | Why not |
|---|---|
| A maintenance authority held by a committee | the committee could replace the circuits and take everything |
| A pause that can only stop | for withdrawals, stopping a payment means holding the funds |
| An authority that is given up later | until then it is a key like any other |

The lockbox design has an [option](../designs/lockbox/contracts.md#option-inactivity-recovery) that is an exception to this, and says so. On Tron, whoever creates a contract keeps [three settings](../designs/lockbox/contracts.md#differences-between-ethereum-and-tron) that touch no funds.

## Evidence

Local tests show that a second `pair` is rejected, in both designs.

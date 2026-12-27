# 0009: A ticket proves ownership

Status: **proposed**, 27 December 2026. In mpc-custody for a deposit, in the lockbox design for a withdrawal.

## Context

In mpc-custody the owner of a deposit may send it to any address until it is credited. In the lockbox design the owner of a withdrawal may change its destination until it is paid. No one else may do either. Both owners are Midnight addresses, so a contract has to know that whoever calls it controls that address.

## Decision

The token contract mints one unit of a special token to that address: a **ticket**. Whoever gives the ticket back has shown that they hold it, and Midnight lets only the owner spend it. Anyone may have a ticket issued, because it always goes to the owner.

## Consequences

- There is no secret that could be lost: the Midnight wallet is enough.
- One more transaction is needed before `reclaimDeposit` or `changeDestination`.
- A ticket can be passed on, and then its new holder can use it. The danger is described for [mpc-custody](../designs/mpc-custody/states.md#ticket) and for the [lockbox design](../designs/lockbox/states.md#ticket).
- **The two tickets differ.** In mpc-custody a ticket names a destination and a deadline, and the contract keeps what each ticket does, because nothing else on Midnight says that the deposit exists. In the lockbox design a ticket names only a withdrawal, which is already on record, and the destination is given when the ticket is used. That takes no storage. The ticket can be used until the payment is made.

## Alternatives considered

| Instead | Why not |
|---|---|
| `kernel.caller()`, which is meant to name the user when all public tokens in a transaction are theirs | it cannot be used for this yet: off chain the call returns no one, and the transaction then fails on chain ([midnight-ledger.ss:330-341](https://github.com/LFDT-Minokawa/compact/blob/60d8bf03033698ffcad47d905f861fcfae639859/compiler/midnight-ledger.ss#L330-L341)). If that changes, tickets can be removed: [M4](../open-questions.md#for-midnight) |
| A signature by the owner's key, checked in the circuit | a Midnight address can be the hash of a secp256k1 key ([coin.rs:929-936](https://github.com/midnightntwrk/midnight-ledger/blob/80cdb4c8ef8fd392e805aacd6c8c8e1e61e907cd/coin-structure/src/coin.rs#L929-L936)), and Compact can check that curve. It would shut out every address of the other kind, and we have not tried whether wallets sign for it |
| A secret chosen for each deposit or withdrawal | if the secret is lost, the owner loses this control. A user who pays from an exchange has nowhere to keep it. A withdrawal could then be locked permanently |

## Evidence

The issue and use of both kinds of ticket, and the rejection and expiry of the mpc-custody ticket, were run in local tests: [mpc-custody](../../experiments/mpc-custody-contracts/), [lockbox](../../experiments/lockbox-contracts/). That only its owner can spend a ticket is Midnight's rule, and was not run.

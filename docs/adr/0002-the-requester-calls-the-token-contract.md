# 0002: The requester calls the token contract

Status: **proposed**, 27 December 2026

## Context

The two contracts of [0001](0001-two-contracts-on-midnight.md) must agree on what is requested. If the token contract called the requester, the requester would have to be sure who is calling, because whoever can give it orders can take the funds.

## Decision

Users call the **requester**, and the requester calls the one token contract it was paired with. It knows which contract it calls, so nothing has to be proved between them. The token contract makes the decision, writes its record and returns the order.

The token contract does not check who calls it. A direct caller can only cost themselves something. A withdrawal is then recorded and not requested, and **anyone can request it later, from the public record.** In mpc-custody a withdrawal on Tron keeps the caller's Tron fields for this purpose, because there the request can be made again only with exactly those fields, and only for a short time ([`resubmitWithdrawal`](../designs/mpc-custody/contracts.md#resubmitwithdrawal-tron)). A direct `reclaimDeposit` uses up the ticket and does nothing more, and its owner has another one issued. The lockbox design needs neither: any new request is enough.

## Consequences

- No secret, no list and no special token is needed between the two contracts.
- A called circuit may not use a witness ([compact-reference.mdx:820-827](https://github.com/LFDT-Minokawa/compact/blob/60d8bf03033698ffcad47d905f861fcfae639859/doc/compact-reference.mdx?plain=1#L820-L827)), so everything it needs is passed as an argument.
- Between the calls the values are published only as a commitment ([Passport, finding 7](https://github.com/midnightntwrk/passport/blob/49e4173acfd71750f61d322b181ccaa89b56edb2/experiments/cross-contract-calls/FINDINGS.md?plain=1#L111-L121)). Compact still counts them as disclosed, so nothing that must stay secret should rest on this alone. In mpc-custody a payout address's secret passes here, and in the lockbox design the secret of a one-time address. Whoever learned one could spend the gas funds at that address, or have someone's pending deposit credited, and no more.

## Alternatives considered

| Instead | Why not |
|---|---|
| The token contract calls the requester, with a one-off token as proof of who calls | works on paper, and is a home-made version of what the platform provides |
| The token contract calls the requester, which reads `kernel.caller()` | possible: it names the calling contract ([midnight-ledger.ss:330-341](https://github.com/LFDT-Minokawa/compact/blob/60d8bf03033698ffcad47d905f861fcfae639859/compiler/midnight-ledger.ss#L330-L341)). The funds would then rest on that check |
| The requester calls, **and** the token contract rejects every other caller with `kernel.caller()` | it would work as far as we can read, since the warning beside it is about calls that come straight from a user. It protects no funds, and no one has published a run on a node in which a called circuit reads its caller. We do not want that under contracts that can never change |

## Evidence

The calls were run in local tests, for [mpc-custody](../../experiments/mpc-custody-contracts/) and for the [lockbox](../../experiments/lockbox-contracts/). The Midnight Passport team ran calls between contracts on a local network ([Passport, findings 1, 2 and 4](https://github.com/midnightntwrk/passport/blob/49e4173acfd71750f61d322b181ccaa89b56edb2/experiments/cross-contract-calls/FINDINGS.md?plain=1#L36-L77)).

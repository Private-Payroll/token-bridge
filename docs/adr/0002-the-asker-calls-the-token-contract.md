# 0002: The asker calls the token contract

Status: **proposed**, 27 December 2026

## The situation

The two contracts of [0001](0001-two-contracts-on-midnight.md) must agree on what is asked for. If the token contract called the asker, the asker would have to be sure who is calling, because whoever can give it orders can take the money.

## The decision

People call the **asker**, and the asker calls the one token contract it was paired with. It knows whom it calls, so nothing has to be proved between them. The token contract makes the decision, writes its record and returns the order.

The token contract does not look at who calls it. Somebody who calls it directly can only cost himself something: a withdrawal is then recorded and not asked for, and **anyone can ask for it later, from the public record.** In mpc-custody a withdrawal on Tron keeps the caller's Tron fields for this, because there the request can be made again only with exactly those, and only soon ([`remind`](../designs/mpc-custody/contracts.md#remind-tron)); and a direct `sendOut` uses up the ticket and nothing more, and its owner makes another. In the lockbox design neither is needed: any new request does.

## What follows

- No secret, no list and no special token between the two.
- A called circuit may not use a witness ([compact-reference.mdx:820-827](https://github.com/LFDT-Minokawa/compact/blob/60d8bf03033698ffcad47d905f861fcfae639859/doc/compact-reference.mdx?plain=1#L820-L827)), so all they need is an argument.
- Between the calls the values are published only as a commitment ([Passport, finding 7](https://github.com/midnightntwrk/passport/blob/49e4173acfd71750f61d322b181ccaa89b56edb2/experiments/cross-contract-calls/FINDINGS.md?plain=1#L111-L121)). Compact counts them as disclosed all the same, so nothing that must stay secret should rest on this alone. In mpc-custody a lane's secret passes here, and in the lockbox design the secret of a one-time address. Whoever learned one could spend the fee money at that address, or have somebody's waiting deposit counted, and no more.

## What was refused

| Instead | Why not |
|---|---|
| The token contract calls the asker, with a one-off token as proof of who calls | works on paper, and is a home-made version of what the platform gives |
| The token contract calls the asker, which reads `kernel.caller()` | possible: it names the calling contract ([midnight-ledger.ss:330-341](https://github.com/LFDT-Minokawa/compact/blob/60d8bf03033698ffcad47d905f861fcfae639859/compiler/midnight-ledger.ss#L330-L341)). The money would then rest on that check |
| The asker calls, **and** the token contract refuses every other caller with `kernel.caller()` | it would work as far as we can read, since the warning beside it is about calls that come straight from a person. It protects no money, and nobody has published a run on a node in which a called circuit reads its caller. We do not want that under contracts that can never change |

## What shows it

The calls were run in a local machine, for [mpc-custody](../../experiments/mpc-custody-contracts/) and for the [lockbox](../../experiments/lockbox-contracts/). The Midnight Passport team ran calls between contracts on a local network ([Passport, findings 1, 2 and 4](https://github.com/midnightntwrk/passport/blob/49e4173acfd71750f61d322b181ccaa89b56edb2/experiments/cross-contract-calls/FINDINGS.md?plain=1#L36-L77)).

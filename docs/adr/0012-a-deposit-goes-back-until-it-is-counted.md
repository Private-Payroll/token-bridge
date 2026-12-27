# 0012: A deposit goes back until it is counted

Status: **proposed**, 27 December 2026. For the lockbox design only.

## The situation

A contract on the outside network can give money back without asking anybody. It cannot see whether a token was created on Midnight. So there has to be one moment after which it no longer gives a deposit back, and the messenger has to report that this moment came.

## The decision

A deposit has two states that matter: **waiting** and **counted**. While it is waiting, its depositor takes it back at once, with no reason and no end date. Counting is a separate step, `take`, on the bridge's signed order. The token is created on the answer to that step, never on the deposit itself. Taking a counted deposit again answers "true" and changes nothing. The order to count ends within a day, and the first time only the deposit's own one-time address can be its sender.

## What follows

- As long as the messenger has signed nothing, no money depends on it.
- Token and refund exclude each other inside one contract, not across two networks.
- An answer that was lost is replaced by asking the same thing again.
- One more outside transaction for each deposit, 51,058 to 68,146 gas on Ethereum.
- What is counted when the messenger stops for good is lost. [No design with one messenger escapes that](../requirements.md#a-limit-no-design-here-escapes).

## What was refused

| Instead | Why not |
|---|---|
| Report the deposit itself, with no refund | one step fewer, and everything on its way in is lost with the messenger |
| A refund after a wait, unless a token was created | the lockbox would have to learn that from the messenger, or from somebody who has to act in time. If that person acts too late, the money is paid twice |
| Let the depositor count his deposit himself | he would give up his refund before the messenger has shown that it works, and anybody could fill the limit without it |
| Let any address of the bridge count any deposit, as any may pay a withdrawal | simpler: no secret, no path, and anybody could finish from the start. But a stranger could then count a deposit whose owner is about to take it back, or while the messenger signs and does not answer |
| An order to count with no end | a signed order is public. One that never landed could count a deposit years later, when the messenger is gone |

## What shows it

Both orders of `refund` and `take` were run in the [local machine](../../experiments/lockbox-contracts/), the second `take`, and an order that comes too late. `refund-or-count` and `true-again` in the [model](../../experiments/lockbox-model/).

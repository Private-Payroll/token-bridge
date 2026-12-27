# 0012: A deposit is refundable until it is credited

Status: **proposed**, 27 December 2026. For the lockbox design only.

## Context

A contract on the external chain can return funds without asking anyone. It cannot see whether a token was minted on Midnight. So there has to be one moment after which it no longer returns a deposit, and Sig Network has to report that this moment has passed.

## Decision

A deposit has two states that matter: **pending** and **credited**. While it is pending, its depositor can refund it at once, with no reason and no deadline. Crediting is a separate step, `credit`, on the bridge's signed order. The token is minted on the attestation of that step, never on the deposit itself. Crediting a credited deposit again returns true and changes nothing. The order to credit has a deadline at most a day away, and the first time only the deposit's own one-time address can send it.

## Consequences

- As long as Sig Network has signed nothing, no funds depend on it.
- Token and refund exclude each other inside one contract, not across two networks.
- A lost attestation is replaced by requesting the same thing again.
- Each deposit needs one more external transaction, 51,036 to 68,124 gas on Ethereum.
- What is credited when Sig Network stops permanently is lost. [No design that relies on one signing network escapes that](../requirements.md#a-limitation-common-to-every-design-here).

## Alternatives considered

| Instead | Why not |
|---|---|
| Report the deposit itself, with no refund | one step fewer, but every deposit in progress is lost if Sig Network stops |
| A refund after a waiting time, unless a token was minted | the lockbox would have to learn that from Sig Network, or from someone who has to act in time. If they act too late, the funds are paid out twice |
| Let depositors credit their own deposits | a depositor would give up the refund before Sig Network has shown that it works, and anyone could fill the limit without it |
| Let any address of the bridge credit any deposit, as any may pay a withdrawal | simpler: no secret, no path, and anyone could complete the deposit from the start. But a third party could then credit a deposit whose owner is about to refund it, or while Sig Network signs and gives no attestation |
| An order to credit with no deadline | a signed order is public. One that never landed could credit a deposit years later, when Sig Network is gone |

## Evidence

Both orderings of `refund` and `credit`, the second `credit`, and an order that comes too late were run in [local tests](../../experiments/lockbox-contracts/). See `refund-xor-credit` and `idempotent-credit` in the [model](../../experiments/lockbox-model/).

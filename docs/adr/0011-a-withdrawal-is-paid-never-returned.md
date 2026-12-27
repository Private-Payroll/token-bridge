# 0011: A withdrawal is paid, never returned

Status: **proposed**, 27 December 2026. For the lockbox design only.

## Context

A withdrawal can fail on the external chain, for example because the token rejects the destination address. Its owner then needs another way to complete it. In mpc-custody the token is minted back on the attestation "failed". In the lockbox design several payments of one withdrawal may be signed at once, from several addresses, because anyone can resubmit it.

## Decision

A withdrawal stays a withdrawal until it is paid. The bridged token is never returned. If the destination address does not work, the owner names another one, and proves ownership with [a ticket](0009-a-ticket-proves-ownership.md). Anyone can then resubmit the payment.

## Consequences

- Nothing on Midnight waits for an attestation about a payment, so none can be missed, and there is no step to settle a withdrawal.
- Protection against paying twice does not depend on any attestation.
- A user who wants the bridged token back after all withdraws to their own external address and deposits again.
- The record of every withdrawal stays permanently, 102 bytes, because an id must never be used twice.
- If Sig Network is gone, the bridged token of a withdrawal that was not paid is gone too. It could not have been redeemed.

## Alternatives considered

| Instead | Why not |
|---|---|
| Return the token on the attestation "failed" | one payment failed, and another that is already signed may still succeed. The user would have both the token and the funds |
| A second function in the lockbox that cancels an id, whose attestation returns the token | it works. It is one more function, one more circuit and one more request, for what a new destination address also achieves |
| Only one payment for each withdrawal, as mpc-custody has on Tron | then no one but the holder of the secret could help, or one blocked payment would hold up the withdrawal |
| A deadline in the order to pay, as the order to credit has | a payment that lands late harms no one, and an order that is already signed when Sig Network stops can still be used. The price: after a change of destination the old address can still be paid, and the optional recovery cannot treat payments as activity |
| A secret that lets its holder change the address | if it is lost and the address rejects the transfer, the funds are locked permanently |

## Evidence

A rejected payment, the ticket, the new address and the payment after it were run in [local tests](../../experiments/lockbox-contracts/). The rules `change-destination` and `resubmit` in the [model](../../experiments/lockbox-model/): without either, some runs cannot finish.

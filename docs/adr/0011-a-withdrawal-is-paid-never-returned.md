# 0011: A withdrawal is paid, never returned

Status: **proposed**, 27 December 2026. For the lockbox design only.

## The situation

A withdrawal can fail outside, for example because the token refuses the address. Its owner then needs a way on. In mpc-custody the token comes back on the answer "failed". Here several payments of one withdrawal may be signed at once, from several addresses, because anybody can have it sent again.

## The decision

A withdrawal stays a withdrawal until it is paid. The token never comes back. If the address does not work, the owner names another, and shows with [a ticket](0009-a-ticket-shows-who-the-owner-is.md) that he is the owner. Anyone then has the payment sent again.

## What follows

- Nothing on Midnight waits for an answer about a payment, so none can be missed, and there is no step to close a withdrawal.
- Paying twice does not depend on any answer at all.
- A person who wants the token back after all withdraws to his own outside address and comes in again.
- Every withdrawal's record stays for ever, 102 bytes, because an id must never be used twice.
- If the messenger is gone, the token of a withdrawal that was not paid is gone too. It could not have been cashed.

## What was refused

| Instead | Why not |
|---|---|
| Return the token on the answer "failed" | one payment failed, and another that is signed already may still work. The person would have both |
| A second function in the lockbox that cancels an id, whose answer returns the token | it works. It is one more function, one more circuit and one more request, for what a new address does as well |
| Only one payment for each withdrawal, as mpc-custody has on Tron | then nobody but the holder of the secret could help, or one stuck payment would hold it up |
| An end time in the order to pay, as the order to count has | an order to pay harms nobody by landing late, and one that is signed when the messenger stops can still be used. The price: after a change of address the old one can still be paid, and the optional rescue cannot take payments as a sign of life |
| A secret that lets its holder change the address | if it is lost and the address refuses, the money is stuck for good |

## What shows it

A refused payment, the ticket, the new address and the payment after it were run in the [local machine](../../experiments/lockbox-contracts/). `new-address` and `send-again` in the [model](../../experiments/lockbox-model/): without either, games end stuck.

# 0013: Measure the balance and ask the token nothing

Status: **proposed**, 27 December 2026. For the lockbox design only.

## The situation

Tokens differ in what they return, some take a cut, and some of this can change later. Contracts that cannot be changed have to live with whatever tokens do.

## The decision

The lockbox reads its own balance before and after every transfer. What arrived is what is recorded. What leaves has to be exactly the amount. Only whether a call **failed** is looked at, never what it returned. Any token may come in that has a limit above 0, and each token's books are kept apart.

## What follows

- No list of tokens, and no special case for USDT.
- A token that begins to take a cut stays backed.
- If an issuer lowers the balance, the lockbox sees it, and takes in and counts nothing new until it is made good. Nobody who comes later pays for the loss.
- A token that lies about balances hurts only its own holders.
- Two reads more for each transfer, and a guard against tokens that call back.
- A token that takes more from the sender than the amount, or a little less, cannot leave while it does so.

## What was refused

| Instead | Why not |
|---|---|
| A list of tested tokens, as in [mpc-custody](../designs/mpc-custody/contracts.md#constructor) | needed there, because Midnight cannot see what arrived. Here it would only shut out later tokens |
| A library that reads returns where there are some | USDT on Tron returns "false" after a transfer that worked ([Sig Network's Tron example](https://github.com/sig-net/midnight-examples/blob/fe064a6d59a191c7265af1ca4aab357e2d0a4bc8/examples/tron-vault/docs/deposit.md?plain=1#L54-L61)) |

## What shows it

Tokens that return nothing, return "false", move nothing, take a cut, charge the sender, refuse an address, lose balance and call back were run in the [local machine](../../experiments/lockbox-contracts/).

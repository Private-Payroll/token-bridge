# 0013: Measure balances, not return values

Status: **proposed**, 27 December 2026. For the lockbox design only.

## Context

Tokens differ in what they return, some charge a transfer fee, and some of this can change later. Contracts that cannot be changed have to work with whatever tokens do.

## Decision

The lockbox reads its own balance before and after every transfer. What arrived is what is recorded. What leaves has to be exactly the amount. The lockbox checks only whether a call **failed**, never what it returned. Any token with a limit above 0 may be deposited, and the balances of each token are kept separately.

## Consequences

- No list of tokens is needed, and there is no special case for USDT.
- A token that begins to charge a transfer fee stays fully backed.
- If an issuer lowers the balance, the lockbox detects it, and accepts and credits nothing new until the shortfall is made good. No one who comes later pays for the loss.
- A token that reports false balances harms only its own holders.
- Each transfer needs two more reads, and a guard against reentrancy is needed.
- A token that moves more or less than the amount out of the lockbox cannot leave it while the token does that.

## Alternatives considered

| Instead | Why not |
|---|---|
| A list of tested tokens, as in [mpc-custody](../designs/mpc-custody/contracts.md#constructor) | needed there, because Midnight cannot see what arrived. Here it would only shut out later tokens |
| A library that reads return values where there are some | USDT on Tron returns "false" after a transfer that succeeded ([Sig Network's Tron example](https://github.com/sig-net/midnight-examples/blob/fe064a6d59a191c7265af1ca4aab357e2d0a4bc8/examples/tron-vault/docs/deposit.md?plain=1#L54-L61)) |

## Evidence

[Local tests](../../experiments/lockbox-contracts/) ran tokens that return nothing, return "false", move nothing, charge a transfer fee, charge the sender, reject an address, lose balance and call back.

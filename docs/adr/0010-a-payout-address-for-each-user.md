# 0010: A payout address for each user

Status: **proposed**, 27 December 2026. For the mpc-custody design only.

## Context

All credited funds are at one main address. If that address sent the payments itself, they would share its nonces on Ethereum: one payment that no one pays the fee for would hold up everybody behind it.

## Decision

Each user has a **payout address**, derived from a secret of their own. The main address approves the payout address, once for each token, to move that token. The payout address then sends that user's payments out of the main address.

## Consequences

- No one waits behind a third party. Payments through one payout address go in order.
- The contract counts the nonce of each payout address itself, so a second withdrawal can never take the place of the first.
- Before the first withdrawal of a token, one more request is needed, and on Ethereum 46,671 gas with a plain token and 21,000 gas to send the gas funds.
- Opening payout addresses does share the main address's nonces. Only new payout addresses wait there, never payments.
- The allowance has no limit and no expiry. It is safe only as long as Sig Network signs for a payout address nothing but recorded withdrawals: [I7](../designs/mpc-custody/invariants.md#i7-funds-leave-the-main-address-only-for-a-recorded-withdrawal).

## Alternatives considered

| Instead | Why not |
|---|---|
| The main address pays, and the contract hands out its nonces | Sig Network's example does this without collisions ([the erc20-vault's two counters](https://github.com/sig-net/midnight-examples/blob/fe064a6d59a191c7265af1ca4aab357e2d0a4bc8/examples/erc20-vault/docs/contention-handling.md?plain=1#L26-L50)). A payment that cannot land blocks the rest until someone replaces its nonce, and in that example only the deployer may do so ([nonce replacement](https://github.com/sig-net/midnight-examples/blob/fe064a6d59a191c7265af1ca4aab357e2d0a4bc8/examples/erc20-vault/docs/contention-handling.md?plain=1#L318-L349)). If everybody could do so, a third party could cancel payments |
| A few shared payout addresses | the same queue, only shorter |
| A payout address derived from the Midnight address, with no secret | a third party could then use up its nonces, unless its owner showed a ticket first |

The lockbox design needs no payout addresses: its lockbox accepts a payment from any address of the bridge and [remembers what it paid](0008-record-every-minted-deposit.md), so each payment can have an address of its own.

## Evidence

The order of a payout address's payments and the address given to the approval were checked in [local tests](../../experiments/mpc-custody-contracts/). The rules `one-nonce` and `next-nonce` in the [model](../../experiments/mpc-custody-model/) show what the nonces are for.

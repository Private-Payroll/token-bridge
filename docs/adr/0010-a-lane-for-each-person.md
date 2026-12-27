# 0010: A lane for each person

Status: **proposed**, 27 December 2026. For the mpc-custody design only.

## The situation

All counted money is at one main address. If that address sent the payments itself, they would share its nonces on Ethereum: one payment that nobody pays the fee for would hold up everybody behind it.

## The decision

Each person has a **lane**, an address derived from a secret of his own. The main address allows the lane, once for each token, to move that token. The lane then sends that person's payments out of the main address.

## What follows

- Nobody waits behind a stranger. Payments through one lane go in order.
- The contract counts each lane's nonce itself, so a second withdrawal can never take the place of the first.
- Before the first withdrawal of a token, one more request, and on Ethereum 46,671 gas with a plain token and 21,000 to send the fee money.
- Opening lanes does share the main address's nonces. Only new lanes wait there, never payments.
- The allowance has no limit and no end. It is safe only as long as the signers sign for a lane nothing but recorded withdrawals: [I7](../designs/mpc-custody/invariants.md#i7-money-leaves-the-main-address-only-as-a-recorded-withdrawal).

## What was refused

| Instead | Why not |
|---|---|
| The main address pays, and the contract hands out its nonces | Sig Network's example does this without collisions ([the erc20-vault's two counters](https://github.com/sig-net/midnight-examples/blob/fe064a6d59a191c7265af1ca4aab357e2d0a4bc8/examples/erc20-vault/docs/contention-handling.md?plain=1#L26-L50)). A payment that cannot land blocks the rest until somebody replaces its nonce, and there that is reserved to the deployer ([nonce replacement](https://github.com/sig-net/midnight-examples/blob/fe064a6d59a191c7265af1ca4aab357e2d0a4bc8/examples/erc20-vault/docs/contention-handling.md?plain=1#L318-L349)). Open to everybody, it would let a stranger cancel payments |
| A few shared lanes | the same queue, only shorter |
| A lane from the Midnight address, with no secret | a stranger could then use up its nonces, unless its owner showed a ticket first |

The lockbox design needs no lanes: its lockbox accepts a payment from any address of the bridge and [remembers what it paid](0008-remember-every-used-deposit.md), so each payment can have an address of its own.

## What shows it

The order of a lane's payments and the address given to the approval were run in the [local machine](../../experiments/mpc-custody-contracts/). `one-number` and `next-number` in the [model](../../experiments/mpc-custody-model/) show what the nonces are for.

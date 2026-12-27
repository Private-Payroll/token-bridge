# The lockbox rules in a small model

## What it asks

Do the rules of the [lockbox design](../../docs/designs/lockbox/README.md) keep the money right, whatever order things happen in? And is each rule needed?

A game has one lockbox with a limit, any number of deposits, withdrawals and signed orders, and an outside network with nonces (Ethereum) or expiry (Tron). For 400 steps something random happens: money arrives, somebody refunds, asks, asks again for what is counted, sends a payment again, changes an address; an order lands, fails or expires; one answer in four is lost; somebody tries to create a token with the answer to another deposit; an address refuses the money. Orders to take a deposit end after a while. In one game of five the issuer destroys part of what the lockbox holds, sometimes waiting money too. After every step it checks the [money invariants](../../docs/designs/lockbox/invariants.md#money). Then every waiting deposit has to go back, and every person has to finish with nothing but new requests and signed answers.

## How to run it

Python 3.9 or later. Nothing to install.

```sh
python3 model.py --games 20000    # about two minutes
python3 model.py --break-each     # leaves out one rule at a time
```

## What it printed

```text
ethereum: 20000 games, 166267 deposits counted, 246147 withdrawals, every rule held
tron: 20000 games, 68284 deposits counted, 144669 withdrawals, every rule held
```

```text
ethereum without refund-or-count caught, game 1: books: 9 held, 11 waiting, 0 counted
tron     without refund-or-count caught, game 1: books: 9 held, 11 waiting, 0 counted
ethereum without created-once    caught, game 1: backing: 2 counted, 4 in hands, 0 to create, 0 owed
tron     without created-once    caught, game 1: backing: 2 counted, 4 in hands, 0 to create, 0 owed
ethereum without executed-only   caught, game 0: backing: 0 counted, 28 in hands, 0 to create, 0 owed
tron     without executed-only   caught, game 0: backing: 0 counted, 28 in hands, 0 to create, 0 owed
ethereum without same-deposit    caught, game 3: backing: 57 counted, 28 in hands, 56 to create, 1 owed
tron     without same-deposit    caught, game 3: backing: 57 counted, 28 in hands, 56 to create, 1 owed
ethereum without true-again      caught, game 1: somebody is stuck
tron     without true-again      caught, game 2: somebody is stuck
ethereum without ask-again       caught, game 1: somebody is stuck
tron     without ask-again       caught, game 6: somebody is stuck
ethereum without paid-once       caught, game 1: backing: 39 counted, 0 in hands, 41 to create, 0 owed
tron     without paid-once       caught, game 1: backing: 20 counted, 0 in hands, 22 to create, 0 owed
ethereum without send-again      caught, game 1: somebody is stuck
tron     without send-again      caught, game 1: somebody is stuck
ethereum without on-record       caught, game 1: backing: 216 counted, 0 in hands, 177 to create, 40 owed
tron     without on-record       caught, game 2: backing: 54 counted, 0 in hands, 53 to create, 2 owed
ethereum without new-address     caught, game 1: somebody is stuck
tron     without new-address     caught, game 2: somebody is stuck
ethereum without nothing-missing caught, game 0: new money was counted to cover an old loss
tron     without nothing-missing caught, game 0: new money was counted to cover an old loss
ethereum without no-deposit      caught, game 0: a waiting deposit cannot be paid back
tron     without no-deposit      caught, game 0: a waiting deposit cannot be paid back
ethereum without keep-apart      caught, game 10: waiting money was used
tron     without keep-apart      caught, game 15: waiting money was used
ethereum without limit           caught, game 1: above the limit
tron     without limit           caught, game 457: above the limit
```

Each game is fixed by its number, so you should get the same text.

## What it does not show

- **It is not the contracts.** It has the same rules written again, more simply. Whether the contracts follow them is what [the other experiment](../lockbox-contracts/README.md) checks.
- It knows nothing of fee money, secrets, tickets, storage, requests the signers ignore, the rescue, or false answers.
- In a game where the issuer destroyed money, only the waiting deposits he did not touch have to come back, and nobody who comes later may pay for it. Somebody always loses there.
- Random games find faults. They do not prove that there are none.

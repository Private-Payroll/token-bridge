# The mpc-custody rules in a small model

## What it asks

Do the rules of the [mpc-custody design](../../docs/designs/mpc-custody/README.md) keep the money right, whatever order things happen in? And is each rule needed?

A game has four deposit addresses, three lanes, one main address and an outside network with nonces (Ethereum) or expiry (Tron). For 400 steps something random happens: money arrives, somebody counts too much or with the wrong number, a transfer lands, fails or expires, one answer in four is lost, a stranger acts first, two equal withdrawals wait at once. After every step it checks the [money invariants](../../docs/designs/mpc-custody/invariants.md#money). Then every person has to finish from signed answers alone.

## How to run it

Python 3.9 or later. Nothing to install.

```sh
python3 model.py --games 20000    # about two minutes
python3 model.py --break-each     # leaves out one rule at a time
```

## What it printed

```text
ethereum: 20000 games, 219114 withdrawals, every rule held
tron: 20000 games, 131900 withdrawals, every rule held
```

```text
ethereum without ask-again      caught, game 0: somebody is stuck
tron     without ask-again      caught, game 1: somebody is stuck
ethereum without created-once   caught, game 0: backing: 372 held, 57 in hands, 248 to create, 124 owed
tron     without created-once   caught, game 1: backing: 56 held, 2 in hands, 54 to create, 2 owed
ethereum without executed-only  caught, game 0: backing: 75 held, 46 in hands, 75 to create, 0 owed
tron     without executed-only  caught, game 0: backing: 0 held, 59 in hands, 0 to create, 0 owed
ethereum without one-number     caught, game 0: somebody is stuck
ethereum without next-number    caught, game 0: somebody is stuck
ethereum without same-number    caught, game 6: a withdrawal was closed and never paid
ethereum without no-unviable    caught, game 4: backing: 72 held, 5 in hands, 59 to create, 13 owed
ethereum without answer-first   caught, game 0: backing: 75 held, 3 in hands, 75 to create, 0 owed
tron     without answer-first   caught, game 0: backing: 54 held, 20 in hands, 2 to create, 37 owed
```

Each game is fixed by its number, so you should get the same text.

## What it does not show

- **It is not the contracts.** It has the same rules written again, more simply. Whether the contracts follow them is what [the other experiment](../mpc-custody-contracts/README.md) checks.
- **It assumes that a lost answer can be asked for again.** With that taken out it gets stuck, as it should. Whether it is true is [N5](../../docs/open-questions.md#for-sig-network).
- It knows nothing of fee money, lanes being opened, tickets, storage, requests the signers ignore, a listed token that takes a cut, or false answers.
- Random games find faults. They do not prove that there are none.

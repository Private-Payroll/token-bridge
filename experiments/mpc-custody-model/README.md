# mpc-custody: randomised model tests

## Questions

Do the rules of the [mpc-custody design](../../docs/designs/mpc-custody/README.md) keep the funds right, whatever order things happen in? And is each rule needed?

Each simulated run has four deposit addresses, three payout addresses, one main address and an external chain with nonces (Ethereum) or expiration (Tron). For 400 steps something random happens: funds arrive, someone requests too large an amount or uses the wrong nonce, a transfer lands, fails or expires, one attestation in four is lost, a third party acts first, two equal withdrawals wait at once. After every step it checks the [funds invariants](../../docs/designs/mpc-custody/invariants.md#funds). Then every user has to finish from signed attestations alone.

## Running the tests

Python 3.9 or later. Nothing to install.

```sh
python3 model.py --runs 20000    # about two minutes
python3 model.py --break-each     # leaves out one rule at a time
```

## Results

```text
ethereum: 20000 runs, 219114 withdrawals, every rule held
tron: 20000 runs, 131900 withdrawals, every rule held
```

```text
ethereum without request-again      caught, run 0: a deposit or withdrawal cannot progress
tron     without request-again      caught, run 1: a deposit or withdrawal cannot progress
ethereum without mint-once          caught, run 0: backing: 372 at the main address, 57 held by users, 248 to mint, 124 owed
tron     without mint-once          caught, run 1: backing: 56 at the main address, 2 held by users, 54 to mint, 2 owed
ethereum without executed-only      caught, run 0: backing: 75 at the main address, 46 held by users, 75 to mint, 0 owed
tron     without executed-only      caught, run 0: backing: 0 at the main address, 59 held by users, 0 to mint, 0 owed
ethereum without one-nonce          caught, run 0: a deposit or withdrawal cannot progress
ethereum without next-nonce         caught, run 0: a deposit or withdrawal cannot progress
ethereum without match-nonce        caught, run 6: a withdrawal was settled and never paid
ethereum without no-unviable        caught, run 4: backing: 72 at the main address, 5 held by users, 59 to mint, 13 owed
ethereum without attestation-first  caught, run 0: backing: 75 at the main address, 3 held by users, 75 to mint, 0 owed
tron     without attestation-first  caught, run 0: backing: 54 at the main address, 20 held by users, 2 to mint, 37 owed
```

Each run is fixed by its number, so you should get the same text.

## Limitations

- **It is not the contracts.** It has the same rules written again, more simply. Whether the contracts follow them is what [the other experiment](../mpc-custody-contracts/README.md) checks.
- **It assumes that a lost attestation can be recovered by requesting again.** With that taken out, a deposit or withdrawal cannot progress, as expected. Whether it is true is [N5](../../docs/open-questions.md#for-sig-network).
- It knows nothing of gas funds, payout addresses being opened, tickets, storage, requests Sig Network ignores, a supported token that takes a transfer fee, or false attestations.
- Random runs find faults. They do not prove that there are none.

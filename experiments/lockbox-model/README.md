# lockbox: randomised model tests

## Questions

Do the rules of the [lockbox design](../../docs/designs/lockbox/README.md) keep the funds right, whatever order things happen in? And is each rule needed?

Each simulated run has one lockbox with a limit, any number of deposits, withdrawals and signed orders, and an external chain with nonces (Ethereum) or expiry (Tron). For 400 steps something random happens: funds arrive; someone refunds, requests a credit, requests a credit again for a credited deposit, resubmits a payment or changes a destination address; an order lands, fails or expires; one attestation in four is lost; someone tries to mint with the attestation for another deposit; an address refuses the funds. Orders to credit a deposit expire after a while. In one run in five the issuer destroys part of what the lockbox holds, sometimes pending funds too. After every step the model checks the [funds invariants](../../docs/designs/lockbox/invariants.md#funds). At the end, every pending deposit has to be refunded, and every user has to finish with nothing but new requests and signed attestations.

## Running the tests

Python 3.9 or later. Nothing to install.

```sh
python3 model.py --runs 20000    # about two minutes
python3 model.py --break-each     # leaves out one rule at a time
```

## Results

```text
ethereum: 20000 runs, 166267 deposits credited, 246147 withdrawals, every rule held
tron: 20000 runs, 68284 deposits credited, 144669 withdrawals, every rule held
```

```text
ethereum without refund-xor-credit      caught, run 1: accounting: 9 held, 11 pending, 0 credited
tron     without refund-xor-credit      caught, run 1: accounting: 9 held, 11 pending, 0 credited
ethereum without mint-once              caught, run 1: backing: 2 credited, 4 held by users, 0 to mint, 0 owed
tron     without mint-once              caught, run 1: backing: 2 credited, 4 held by users, 0 to mint, 0 owed
ethereum without executed-only          caught, run 0: backing: 0 credited, 28 held by users, 0 to mint, 0 owed
tron     without executed-only          caught, run 0: backing: 0 credited, 28 held by users, 0 to mint, 0 owed
ethereum without bind-to-deposit        caught, run 3: backing: 57 credited, 28 held by users, 56 to mint, 1 owed
tron     without bind-to-deposit        caught, run 3: backing: 57 credited, 28 held by users, 56 to mint, 1 owed
ethereum without idempotent-credit      caught, run 1: a deposit or withdrawal cannot progress
tron     without idempotent-credit      caught, run 2: a deposit or withdrawal cannot progress
ethereum without request-again          caught, run 1: a deposit or withdrawal cannot progress
tron     without request-again          caught, run 6: a deposit or withdrawal cannot progress
ethereum without paid-once              caught, run 1: backing: 39 credited, 0 held by users, 41 to mint, 0 owed
tron     without paid-once              caught, run 1: backing: 20 credited, 0 held by users, 22 to mint, 0 owed
ethereum without resubmit               caught, run 1: a deposit or withdrawal cannot progress
tron     without resubmit               caught, run 1: a deposit or withdrawal cannot progress
ethereum without pay-as-recorded        caught, run 1: backing: 216 credited, 0 held by users, 177 to mint, 40 owed
tron     without pay-as-recorded        caught, run 2: backing: 54 credited, 0 held by users, 53 to mint, 2 owed
ethereum without change-destination     caught, run 1: a deposit or withdrawal cannot progress
tron     without change-destination     caught, run 2: a deposit or withdrawal cannot progress
ethereum without no-credit-when-short   caught, run 0: a new deposit was credited to cover an old loss
tron     without no-credit-when-short   caught, run 0: a new deposit was credited to cover an old loss
ethereum without no-deposit-when-short  caught, run 0: a pending deposit cannot be refunded
tron     without no-deposit-when-short  caught, run 0: a pending deposit cannot be refunded
ethereum without segregate-pending      caught, run 10: pending funds were used
tron     without segregate-pending      caught, run 15: pending funds were used
ethereum without limit                  caught, run 1: above the limit
tron     without limit                  caught, run 457: above the limit
```

Each run is fixed by its number, so you should get the same text.

## Limitations

- **It is not the contracts.** It has the same rules written again, more simply. Whether the contracts follow them is what [the other experiment](../lockbox-contracts/README.md) checks.
- It knows nothing of gas funds, secrets, tickets, storage, requests that Sig Network ignores, inactivity recovery, or false attestations.
- In a run where the issuer destroyed funds, only the pending deposits it did not touch have to be refunded, and no one who comes later may pay for the loss. Someone always loses there.
- Random runs find faults. They do not prove that there are none.

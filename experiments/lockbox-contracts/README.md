# lockbox contracts: local end-to-end tests

## Questions

1. Do the contracts of the [lockbox design](../../docs/designs/lockbox/contracts.md) compile, for Ethereum and for Tron, and how big are they?
2. Do they work **together**: does an order that the requester had signed do on the lockbox what the token contract meant, and does the attestation for it mint the bridged token?
3. Is each revert and rejection in the specification really there, on both sides?
4. Does the lockbox work out the same addresses as Sig Network derives?
5. What happens with non-standard tokens?
6. How much storage does everything take, and what does each step cost on Ethereum?
7. What are the exact bytes of a worked example?
8. Does [inactivity recovery](../../docs/designs/lockbox/contracts.md#option-inactivity-recovery) stay closed, reset and open when it should?

**These contracts are not ready for use.** They have not been audited, proved or deployed.

## Contents

| | |
|---|---|
| `solidity/Lockbox.sol` | the lockbox |
| `solidity/LockboxWithRecovery.sol` | the option, which inherits everything else |
| `common/` | the requester and the token contract, without the external transaction |
| `ethereum/`, `tron/` | what differs between the chains |
| [`../shared/`](../shared/) | what both designs share: in `compact/`, how an order and its transaction are built and the derivation; in `mocks/`, the mock Signer, the mock attestations and the test tokens; in `test/`, the code that runs the contracts and the local EVM |
| `test/e2e.mjs` | runs every deposit, withdrawal and refund flow and every revert and rejection, and compares the worked example with `vectors/` |
| `test/recovery.mjs` | tests the option |
| `test/mutation.mjs` | 40 mutants, each put into a copy of the contracts, to see whether the tests detect them |
| `test/benchmark.mjs` | how fast the two states grow, and what each step costs |
| `test/fixtures.mjs` | sets up the lockbox, the two contracts and the mock Signer for the tests |
| `vectors/` | the worked example. `node lockbox-contracts/test/e2e.mjs ethereum --write` makes it again |

**How the tests connect the two chains.** The tests request something from the requester, read the stored request back, build the external transaction from it, and sign it with the key that belongs to its path under a published test root key. For Ethereum these signed bytes are then executed by a local EVM that holds the real bytecode of the lockbox. For Tron the transaction is built and signed, and the same call is made from the same address in the same EVM, with `ecrecover` changed to return its result in Tron's form. The result is signed as an attestation, and goes back into `mint`.

This folder contains no third-party contract code. One file of Sig Network's published package is fetched, and its hash checked, as in [the other experiment](../mpc-custody-contracts/README.md). The plain test token is OpenZeppelin's published one. The compiler and the EVM are published packages, all at fixed versions in [`package.json`](../package.json).

## Running the tests

The same tools as [the other experiment](../mpc-custody-contracts/README.md#running-the-tests).

```sh
cd experiments
npm ci
export COMPACT_TOOLS=/where/you/unpacked/them
./build.sh lockbox-contracts   # compiles, makes 7 verifier keys, prints the sizes. About five minutes, 3 GB of memory
npm run test:lockbox           # about ten seconds
npm run test:lockbox:recovery  # a few seconds
npm run test:lockbox:mutation  # about seven minutes: puts in one mutant at a time, and each must be detected
npm run bench:lockbox          # about two minutes
```

## Results

On 27 December 2026, on Linux (arm64) with Node.js 22.24.0.

**The tests:** `ethereum: 115 checks passed, 0 failed` and `tron: 114 checks passed, 0 failed`. **The recovery:** `recovery: 35 checks passed, 0 failed`.

**The mutation tests:** `every mutant was detected`, 40 mutants in 55 runs: 15 in the contracts on Midnight, 21 in the lockbox, 4 in the option. Before a mutant is tried, the tests have to pass on the unchanged code.

**The addresses:** the lockbox's `deriveAddress` equals an independent library for 52 paths. The response key equals the value Sig Network publishes for a test key ([epsilon-derivation.test.ts:27-107](https://github.com/sig-net/midnight-integration/blob/9f7aae02a4d880b6d947bd551c96bf68fac9dbdb/packages/signet-midnight/tests/epsilon-derivation.test.ts#L27-L107)).

**The circuit sizes** are the table in [the specification](../../docs/designs/lockbox/contracts.md#circuit-sizes), and **the gas** is [the table below it](../../docs/designs/lockbox/contracts.md#gas-costs).

**The lockbox:** 7,416 bytes of code. With inactivity recovery 8,797.

**Storage on Midnight,** in bytes of the state as the runtime writes it:

| | Ethereum | Tron |
|---|---|---|
| a requester with no requests, without its verifier keys | 662 | 662 |
| each stored request, with its time | 542 | 562 |
| requests in 7 MiB | about 13,400 | about 13,000 |
| each minted deposit, permanently | 63 | 63 |
| each withdrawal, permanently | 102 | 102 |

From `npm run bench:lockbox`. The figures for requests are with 400 of them.

**Implementation notes.** Working out one hash twice in `withdraw` cost 13,000 rows and took it from k 16 to k 17. And `ecrecover` on Tron returns 21 bytes: a contract that read them in assembly without cutting off the first would reject every order.

## Limitations

- **No proof was made,** and Midnight's own rules are not run, as in [the other experiment](../mpc-custody-contracts/README.md#limitations).
- **Nothing was tried on Tron.** The bytecode ran in an Ethereum virtual machine. What Tron's own machine does with it, and what that costs, is [A6](../../docs/open-questions.md#for-anyone).
- **The tokens are test tokens.** They stand at the real addresses of USDT, and return what USDT returns on each chain. They are not USDT.
- **The Signer is a mock,** and one test key signs where a group of nodes would.
- **The recovery is tested on the Solidity side only,** with plain calls from the bridge's addresses. The two contracts on Midnight are the same with it as without.
- **No creating transaction was checked** as [the architecture](../../docs/architecture.md#verifying-the-lockbox) asks users to do.

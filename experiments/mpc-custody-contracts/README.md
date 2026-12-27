# mpc-custody contracts: local end-to-end tests

## Questions

1. Do the two contracts of the [mpc-custody design](../../docs/designs/mpc-custody/contracts.md) compile, for Ethereum and for Tron, and how big is each circuit?
2. Do they work **together**: the requester calling the token contract and the Signer in one transaction?
3. Is each rejection in the specification really there?
4. Do the addresses and the response key equal those Sig Network derives?
5. How much storage does everything take?
6. What are the exact bytes of a worked example?

**These contracts are not ready for use.** They have not been audited, proved or deployed.

## Contents

| | |
|---|---|
| `ethereum/`, `tron/` | the requester and the token contract for each chain, and how a request is built |
| `common/` | what both chains share |
| [`../shared/`](../shared/) | what both designs share: how a request is built, the derivation (in `compact/`), the mock Signer (in `mocks/`: **our own** contract, which only records what it receives), and the code that runs the contracts (in `test/`) |
| `test/e2e.mjs` | runs every deposit and withdrawal path and every rejection, and compares the worked example with `vectors/` |
| `test/mutation.mjs` | 20 mutants, each one change in a copy of the contracts, to see whether the tests detect it |
| `test/benchmark.mjs` | how fast the two states grow, and what the transfers on the external chain cost with a plain token |
| `test/fixtures.mjs` | the two contracts, set up with a published test key |
| `vectors/` | the worked example. `node mpc-custody-contracts/test/e2e.mjs ethereum --write` makes it again |

One third-party file is used: `Signet.compact` from the published package `@sig-net/midnight` 0.27.0. The build script fetches it and checks its hash. None of Sig Network's services is run or called.

## Running the tests

You need Node.js 22 or later, and the Compact **0.37.0** tools (`compactc` and `zkir-v3`) from [their release page](https://github.com/LFDT-Minokawa/compact/releases/tag/compactc-v0.37.0), unpacked in a folder. Linux or macOS.

```sh
cd experiments
npm ci
export COMPACT_TOOLS=/where/you/unpacked/them
./build.sh mpc-custody-contracts   # compiles, makes 11 verifier keys, prints the sizes. About ten minutes, 3 GB of memory
npm run test:mpc-custody           # a few seconds
npm run test:mpc-custody:mutation  # about five minutes: puts in one mutant at a time, and each must be detected
npm run bench:mpc-custody          # about three minutes
```

The keys are real, because the runtime compares the called contract's key with the one it expects. If `build.sh` is stopped, `./build.sh mpc-custody-contracts keys` goes on from there.

## Results

On 27 December 2026, on Linux (arm64) with Node.js 22.24.0.

**The tests:** `ethereum: 74 checks passed, 0 failed` and `tron: 69 checks passed, 0 failed`. Of these, 80 check a rejection, each with the message the specification names.

**The mutation tests:** `every mutant was detected`, 20 mutants in 35 runs.

**The calls** in one `requestCredit`: `requestCredit` on the token contract, `signBidirectional` on the Signer, `requestCredit` on the requester, so three proofs.

**The addresses:** the response key, derived by the constructor, and one address key equal the values Sig Network publishes for a test key ([epsilon-derivation.test.ts:27-107](https://github.com/sig-net/midnight-integration/blob/9f7aae02a4d880b6d947bd551c96bf68fac9dbdb/packages/signet-midnight/tests/epsilon-derivation.test.ts#L27-L107)).

**The circuit sizes** are the table in [the specification](../../docs/designs/mpc-custody/contracts.md#circuit-sizes).

**Storage,** in bytes of the state as the runtime writes it:

| | Ethereum | Tron |
|---|---|---|
| a requester with no requests, without its verifier keys (some kilobytes more when deployed) | 813 | 813 |
| each waiting request, with what is kept beside it | about 459 | about 513 |
| requests in 7 MiB | about 15,800 | about 14,300 |
| each used deposit, permanently | 97 | 96 |
| each withdrawal with a payout address of its own | 328 | 364 |
| each ticket not yet used | 174 | 174 |

From `npm run bench:mpc-custody`. The figures for requests are with 400 of them.

**Gas** of whole signed Ethereum transactions, with OpenZeppelin's plain token, from the same command. USDC and USDT do more work of their own:

| | to an address that holds none of the token | to one that holds some |
|---|---|---|
| `transfer`, as the user and `requestCredit` send it | 51,560 | 34,460 |
| `transferFrom`, as a payout address sends it | 54,370 | 37,270 |
| `approve`, once for each payout address and token | 46,671 | |

**Implementation notes.** Publishing two facts with an event cost `requestCredit` 45,000 rows, because the event is hashed whole. Keeping them in the state costs a few rows and about 50 bytes. And a circuit that splits bytes into digits with a witness compiles, but can never be called by another contract ([contract.ts:545-556](https://github.com/LFDT-Minokawa/compact/blob/60d8bf03033698ffcad47d905f861fcfae639859/runtime/src/contract.ts#L545-L556)), so [`bytes.compact`](../shared/compact/bytes.compact) works the digits out by comparing.

## Limitations

- **No proof was made.** The runtime executes the circuits' logic. Whether a wallet can build and prove such a transaction, and how long it takes, is open ([M2, M3](../../docs/open-questions.md#for-midnight)).
- **Midnight's own rules are not run:** that a transaction balances, that only a ticket's owner can spend it, fees, and two users acting at once ([what we expect](../../docs/designs/mpc-custody/contracts.md#concurrent-use)). No contract address is worked out from a deployment. The tests check what the contracts tell the ledger, for example "one ticket taken in".
- **The Signer is a mock of our own,** and one test key signs where a group of nodes would.
- **Nothing was tested on Ethereum or Tron.** The Ethereum transactions are built and read back by an independent library. The Tron bytes are built by our own code and checked by no one.

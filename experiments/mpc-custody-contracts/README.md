# The mpc-custody contracts, run together in a local machine

## What it asks

1. Do the two contracts of the [mpc-custody design](../../docs/designs/mpc-custody/contracts.md) compile, for Ethereum and for Tron, and how big is each circuit?
2. Do they work **together**: the asker calling the token contract and the Signer in one transaction?
3. Is each refusal in the specification really there?
4. Do the addresses and the answer key equal those Sig Network derives?
5. How much storage does everything take?
6. What are the exact bytes of a worked example?

**These contracts are not ready for use.** They have not been audited, proved or deployed.

## What is in it

| | |
|---|---|
| `ethereum/`, `tron/` | the asker and the token contract for each network, and how a request is built |
| `common/` | what both networks share |
| [`../shared/`](../shared/) | what both designs share: how a request is built, the derivation, the stand-in Signer (**our own** contract, which only writes down what it was told), and the code that runs the contracts |
| `src/run.mjs` | plays every way in and out and every refusal, and compares the worked example with `vectors/` |
| `src/faults.mjs` | 20 faults, each put into a copy of the contracts, to see whether the run notices |
| `src/size.mjs` | how fast the two states grow, and what the outside transfers cost with a plain token |
| `vectors/` | the worked example. `node mpc-custody-contracts/src/run.mjs ethereum --write` makes it again |

One file of somebody else's is used: `Signet.compact` from the published package `@sig-net/midnight` 0.27.0. The build script fetches it and checks its hash. None of Sig Network's services is run or called.

## How to run it

You need Node.js 22 or later, and the Compact **0.37.0** tools (`compactc` and `zkir-v3`) from [their release page](https://github.com/LFDT-Minokawa/compact/releases/tag/compactc-v0.37.0), unpacked in a folder. Linux or macOS.

```sh
cd experiments
npm ci
export COMPACT_TOOLS=/where/you/unpacked/them
./build.sh mpc-custody-contracts   # compiles, makes 11 verifier keys, prints the sizes. About ten minutes, 3 GB of memory
npm run mpc-custody                # a few seconds
npm run mpc-custody:faults         # about five minutes: puts in one fault at a time, and each must be noticed
npm run mpc-custody:size           # about three minutes
```

The keys are real, because the runtime compares the called contract's key with the one it expects. If `build.sh` is stopped, `./build.sh mpc-custody-contracts keys` goes on from there.

## What it printed

On 27 December 2026, on Linux (arm64) with Node.js 22.24.0.

**The run:** `ethereum: 74 checks passed, 0 failed` and `tron: 69 checks passed, 0 failed`. Of these, 80 are refusals, each with the message the specification names.

**The faults:** `every fault was noticed`, 20 faults in 35 plays.

**The calls** in one `count`: `count` on the token contract, `signBidirectional` on the Signer, `count` on the asker, so three proofs.

**The addresses:** the answer key, worked out by the constructor, and one address key equal the values Sig Network publishes for a test key ([epsilon-derivation.test.ts:27-107](https://github.com/sig-net/midnight-integration/blob/9f7aae02a4d880b6d947bd551c96bf68fac9dbdb/packages/signet-midnight/tests/epsilon-derivation.test.ts#L27-L107)).

**The circuit sizes** are the table in [the specification](../../docs/designs/mpc-custody/contracts.md#sizes).

**Storage,** in bytes of the state as the runtime writes it:

| | Ethereum | Tron |
|---|---|---|
| an asker with no requests, without its verifier keys (some kilobytes more when deployed) | 762 | 759 |
| each waiting request, with what is kept beside it | about 460 | 512 |
| requests in 7 MiB | about 15,800 | about 14,200 |
| each used deposit, for ever | 96 | 96 |
| each withdrawal with a lane of its own | 327 | 365 |
| each ticket not yet used | 174 | 174 |

From `npm run mpc-custody:size`. The figures for requests are with 400 of them.

**Gas** of whole signed Ethereum transactions, with OpenZeppelin's plain token, from the same command. USDC and USDT do more work of their own:

| | to an address that holds none of the token | to one that holds some |
|---|---|---|
| `transfer`, as the person and `count` send it | 51,560 | 34,460 |
| `transferFrom`, as a lane sends it | 54,370 | 37,270 |
| `approve`, once for each lane and token | 46,671 | |

**Two things worth knowing.** Publishing two facts with an event cost `count` 45,000 rows, because the event is hashed whole. Keeping them in the state costs a few rows and about 50 bytes. And a circuit that splits bytes into digits with a witness compiles, but can never be called by another contract ([contract.ts:545-556](https://github.com/LFDT-Minokawa/compact/blob/60d8bf03033698ffcad47d905f861fcfae639859/runtime/src/contract.ts#L545-L556)), so [`bytes.compact`](../shared/compact/bytes.compact) works the digits out by comparing.

## What it does not show

- **No proof was made.** The runtime executes the circuits' logic. Whether a wallet can build and prove such a transaction, and how long it takes, is open ([M2, M3](../../docs/open-questions.md#for-midnight)).
- **Midnight's own rules are not run:** that a transaction balances, that only a ticket's owner can spend it, fees, and two people acting at once ([what we expect](../../docs/designs/mpc-custody/contracts.md#two-people-at-once)). No contract address is worked out from a deployment. The run checks what the contracts tell the ledger, for example "one ticket taken in".
- **The Signer is ours,** and one test key signs where a group of nodes would.
- **Neither Ethereum nor Tron saw anything.** The Ethereum transactions are built and read back by an independent library. The Tron bytes are built by our own code and checked by nobody.

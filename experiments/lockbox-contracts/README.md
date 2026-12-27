# The three lockbox contracts, run together in a local machine

## What it asks

1. Do the contracts of the [lockbox design](../../docs/designs/lockbox/contracts.md) compile, for Ethereum and for Tron, and how big are they?
2. Do they work **together**: does an order that the asker had signed do on the lockbox what the token contract meant, and does the answer to it create the token?
3. Is each refusal in the specification really there, on both sides?
4. Does the lockbox work out the same addresses as Sig Network derives?
5. What happens with tokens that behave oddly?
6. How much storage does everything take, and what does each step cost on Ethereum?
7. What are the exact bytes of a worked example?
8. Does [the rescue that sleeps](../../docs/designs/lockbox/contracts.md#option-a-rescue-that-sleeps) sleep, wake and open when it should?

**These contracts are not ready for use.** They have not been audited, proved or deployed.

## What is in it

| | |
|---|---|
| `outside/Lockbox.sol` | the lockbox |
| `outside/LockboxWithRescue.sol` | the option, with everything else inherited |
| `common/` | the asker and the token contract, but for the outside transaction |
| `ethereum/`, `tron/` | what differs between the networks |
| [`../shared/`](../shared/) | what both designs share: how a request is built, the derivation, the stand-in Signer, the test tokens, and the code that runs the contracts and the local Ethereum machine |
| `src/run.mjs` | plays every way in and out and every refusal, and compares the worked example with `vectors/` |
| `src/rescue.mjs` | plays the option |
| `src/faults.mjs` | 40 faults, each put into a copy of the contracts, to see whether the run notices |
| `src/size.mjs` | how fast the two states grow, and what each step costs |
| `vectors/` | the worked example. `node lockbox-contracts/src/run.mjs ethereum --write` makes it again |

**How the two sides meet.** The run asks the asker for something, reads the stored request back, builds the outside transaction from it, and signs it with the key that belongs to its path under a published test root key. For Ethereum these signed bytes are then executed by a local Ethereum machine that holds the real bytecode of the lockbox. For Tron the transaction is built and signed, and the same call is made from the same address in the same machine, with `ecrecover` changed to answer in Tron's form. What came out is signed as an answer, and goes back into `mint`.

Nobody else's contract code is in this folder. One file of Sig Network's published package is fetched, and its hash checked, as in [the other experiment](../mpc-custody-contracts/README.md). The plain test token is OpenZeppelin's published one. The compiler and the Ethereum machine are published packages, all at fixed versions in [`package.json`](../package.json).

## How to run it

The same tools as [the other experiment](../mpc-custody-contracts/README.md#how-to-run-it).

```sh
cd experiments
npm ci
export COMPACT_TOOLS=/where/you/unpacked/them
./build.sh lockbox-contracts   # compiles, makes 7 verifier keys, prints the sizes. About five minutes, 3 GB of memory
npm run lockbox                # about ten seconds
npm run lockbox:rescue         # a few seconds
npm run lockbox:faults         # about seven minutes: puts in one fault at a time, and each must be noticed
npm run lockbox:size           # about two minutes
```

## What it printed

On 27 December 2026, on Linux (arm64) with Node.js 22.24.0.

**The run:** `ethereum: 115 checks passed, 0 failed` and `tron: 114 checks passed, 0 failed`. **The rescue:** `rescue: 35 checks passed, 0 failed`.

**The faults:** `every fault was noticed`, 40 faults in 55 plays: 15 in the contracts on Midnight, 21 in the lockbox, 4 in the option. Before the first one, the run has to pass with no fault.

**The addresses:** the lockbox's `derived` equals an independent library for 52 paths. The answer key equals the value Sig Network publishes for a test key ([epsilon-derivation.test.ts:27-107](https://github.com/sig-net/midnight-integration/blob/9f7aae02a4d880b6d947bd551c96bf68fac9dbdb/packages/signet-midnight/tests/epsilon-derivation.test.ts#L27-L107)).

**The circuit sizes** are the table in [the specification](../../docs/designs/lockbox/contracts.md#sizes), and **the gas** is [the table below it](../../docs/designs/lockbox/contracts.md#what-each-step-costs-outside).

**The lockbox:** 7,387 bytes of code. With the rescue 8,758.

**Storage on Midnight,** in bytes of the state as the runtime writes it:

| | Ethereum | Tron |
|---|---|---|
| an asker with no requests, without its verifier keys | 625 | 625 |
| each waiting request, with its time | 543 | 564 |
| requests in 7 MiB | about 13,400 | about 12,900 |
| each used deposit, for ever | 63 | 63 |
| each withdrawal, for ever | 102 | 102 |

From `npm run lockbox:size`. The figures for requests are with 400 of them.

**Two things worth knowing.** Working out one hash twice in `withdraw` cost 13,000 rows and took it from k 16 to k 17. And `ecrecover` on Tron returns 21 bytes: a contract that read them in assembly without cutting off the first would refuse every order.

## What it does not show

- **No proof was made,** and Midnight's own rules are not run, as in [the other experiment](../mpc-custody-contracts/README.md#what-it-does-not-show).
- **Tron saw nothing.** The bytecode ran in an Ethereum machine. What Tron's own machine does with it, and what that costs, is [A6](../../docs/open-questions.md#for-anyone).
- **The tokens are test tokens.** They stand at the real addresses of USDT, and return what USDT returns on each network. They are not USDT.
- **The Signer is ours,** and one test key signs where a group of nodes would.
- **The rescue is played outside only,** with plain calls from the bridge's addresses. The two contracts on Midnight are the same with it as without.
- **No creating transaction was checked** as [the architecture](../../docs/architecture.md#checking-the-lockbox) asks people to do.

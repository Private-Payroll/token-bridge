# Experiments

Code that anyone can run, one folder for each question. Each README says what is asked, how to run it, what it printed, and what it does not show.

**No contract here is ready for use.** They are written to find out whether a design can work. They have not been audited, proved or deployed.

| Folder | Asks | Answer |
|---|---|---|
| [lockbox-contracts](lockbox-contracts/README.md) | Do the design's three contracts compile, run together, and reject what they should? Do the signed orders of the two on Midnight work on the lockbox itself? What does everything cost, and what are the exact bytes? | Yes, in local tests: 229 checks, and 35 more for inactivity recovery. All 40 mutants detected. The largest circuit is k 17 |
| [lockbox-model](lockbox-model/README.md) | Do the design's rules keep the funds right under third parties, failures and lost attestations, and is each rule needed? | Yes, in 40,000 simulated runs; removing any of its 14 rules is detected |
| [mpc-custody-contracts](mpc-custody-contracts/README.md) | The same as the first, for two contracts | Yes, in local tests: 143 checks, and all 20 mutants detected. The largest circuit is k 17 |
| [mpc-custody-model](mpc-custody-model/README.md) | The same as the second | Yes, in 40,000 simulated runs; removing any of its 8 rules is detected |
| [shared](shared/) | no question of its own | the code that both designs use |

`package.json` and `build.sh` in this folder serve all of them, with every package at a fixed version.

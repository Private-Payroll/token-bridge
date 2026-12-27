# Experiments

Code that anyone can run, one folder for each question. Each README says what is asked, how to run it, what it printed, and what it does not show.

**No contract here is ready for use.** They are written to find out whether a design can work. They have not been audited, proved or deployed.

| Folder | Asks | Answer |
|---|---|---|
| [lockbox-contracts](lockbox-contracts/README.md) | Do the design's three contracts compile, run together, and refuse what they should? Do the signed orders of the two on Midnight work on the lockbox itself? What does everything cost, and what are the exact bytes? | Yes, in a local machine: 229 checks, and 35 more for the rescue. 40 planted faults noticed. The largest circuit is k 17 |
| [lockbox-model](lockbox-model/README.md) | Do the design's rules keep the money right under strangers, failures and lost answers, and is each rule needed? | Yes, in 40,000 random games; taking out any of its 14 rules is noticed |
| [mpc-custody-contracts](mpc-custody-contracts/README.md) | The same as the first, for two contracts | Yes, in a local machine: 143 checks, and 20 planted faults noticed. The largest circuit is k 17 |
| [mpc-custody-model](mpc-custody-model/README.md) | The same as the second | Yes, in 40,000 random games; taking out any of its 8 rules is noticed |
| [shared](shared/) | nothing of its own | the code that both designs use |

`package.json` and `build.sh` in this folder serve all of them, with every package at a fixed version.

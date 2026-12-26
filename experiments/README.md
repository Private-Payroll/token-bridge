# Experiments

Code that anyone can run, one folder for each question. Each README says what is asked, how to run it, what it printed, and what it does not show.

**No contract here is ready for use.** They are written to find out whether a design can work. They have not been audited, proved or deployed.

| Folder | Asks | Answer |
|---|---|---|
| [mpc-custody-contracts](mpc-custody-contracts/README.md) | Do the design's contracts compile, run together, and refuse what they should? How big are their circuits and records? What are the exact bytes? | Yes, in a local machine: 143 checks, and 20 planted faults noticed. The largest circuit is k 17 |
| [mpc-custody-model](mpc-custody-model/README.md) | Do the design's rules keep the money right under strangers, failures and lost answers, and is each rule needed? | Yes, in 40,000 random games; taking out any of its 8 rules is noticed at once |

The lockbox design's experiments come with the rest of its specification.

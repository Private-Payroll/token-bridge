# The documents

Start with the [comparison](comparison.md) if you have ten minutes, or with one design if you want to find its fault.

## What kind of fact lives where

Each fact has one home, and the other pages link to it.

| Question | Page |
|---|---|
| What must any bridge here do? | [requirements.md](requirements.md) |
| What is the same in both designs? Who trusts whom with what? | [architecture.md](architecture.md) |
| How does one design work, to the byte? | [designs/mpc-custody](designs/mpc-custody/README.md), [designs/lockbox](designs/lockbox/README.md) |
| Which design is better at what? | [comparison.md](comparison.md) |
| Who could take, block or lose the money? | [threat-model.md](threat-model.md) |
| Why was this chosen and that refused? | [adr/](adr/) |
| What do we not know? | [open-questions.md](open-questions.md) |
| What does this word mean? | [glossary.md](glossary.md) |
| How do you know? | our own numbers: [experiments/](../experiments/README.md). Other people's systems: the link beside the claim |

## Inside a design

| Page | What it fixes |
|---|---|
| `README.md` | the design in one page, with its picture |
| `contracts.md` | every contract, field, circuit and check |
| `messages.md` | every byte, with a worked example |
| `flows.md` | who does what in which order, and every failure |
| `states.md` | what each thing can become, and who can make it so |
| `invariants.md` | what must always hold, why, and what shows it |

The mpc-custody design has all six. **The lockbox design has its first page only;** the other five are being written.

## The decisions

Each is a proposal, open to argument until something is built on it.

| | |
|---|---|
| [0001](adr/0001-two-contracts-on-midnight.md) | Two contracts on Midnight |
| [0002](adr/0002-the-asker-calls-the-token-contract.md) | The asker calls the token contract |
| [0003](adr/0003-outside-addresses-derived-from-paths.md) | Outside addresses are derived, never registered |
| [0004](adr/0004-act-on-the-outcome-never-on-returned-data.md) | Act on the outcome, never on returned data |
| [0005](adr/0005-nobody-holds-a-key.md) | Nobody holds a key |
| [0006](adr/0006-an-ordinary-public-token.md) | An ordinary public token |
| [0007](adr/0007-one-bridge-for-each-outside-network.md) | One bridge for each outside network |
| [0008](adr/0008-remember-every-used-deposit.md) | Remember every used deposit |
| [0009](adr/0009-a-ticket-shows-who-owns-a-deposit.md) | mpc-custody: a ticket shows who owns a deposit |
| [0010](adr/0010-a-lane-for-each-person.md) | mpc-custody: a lane for each person |

Which **design** to build is not among them. That is not decided.

## Rules for these pages

- A claim about somebody else's system has a link to the file and line, at a fixed commit where it is code in a repository we could fix.
- A number of ours has an experiment that prints it, or says that it is an estimate, or that the code is not here yet.
- What was not tried is said at that place.
- A change to a design changes its pages, the comparison and the experiment together.

# Documentation

Start with the [comparison](comparison.md) if you have ten minutes, or with one design if you want to find its flaws.

## Where to find what

Each fact has one home, and the other pages link to it.

| Question | Page |
|---|---|
| What must any bridge here do? | [requirements.md](requirements.md) |
| What is the same in both designs? Who trusts whom with what? How is a bridge checked before use? | [architecture.md](architecture.md) |
| Which contract, circuits and bytes do both designs share? | [designs/shared.md](designs/shared.md) |
| How does one design work, to the byte? | [designs/mpc-custody](designs/mpc-custody/README.md), [designs/lockbox](designs/lockbox/README.md) |
| Which design is better at what? | [comparison.md](comparison.md) |
| Who could take, block or lose the funds? | [threat-model.md](threat-model.md) |
| Why was one option chosen and another rejected? | [adr/](adr/) |
| What do we not know? | [open-questions.md](open-questions.md) |
| What does this word mean? | [glossary.md](glossary.md) |
| How do you know? | our own numbers: [experiments/](../experiments/README.md). Other parties' systems: the link beside the claim |

## Structure of a design

| Page | Specifies |
|---|---|
| `README.md` | the design in one page, with its picture |
| `contracts.md` | every contract, field, circuit and check |
| `messages.md` | every byte that is the design's own, with a worked example |
| `flows.md` | who does what in which order, and every failure |
| `states.md` | the states of each item, and who can move it on |
| `invariants.md` | what must always hold, why, and what demonstrates it |

Both designs have all six. What the two have in common is not repeated in them: it is in [shared.md](designs/shared.md).

## Decision records

Each is a proposal, open to argument until something is built on it.

| | |
|---|---|
| [0001](adr/0001-two-contracts-on-midnight.md) | Two contracts on Midnight |
| [0002](adr/0002-the-requester-calls-the-token-contract.md) | The requester calls the token contract |
| [0003](adr/0003-external-addresses-derived-from-paths.md) | External addresses are derived from paths |
| [0004](adr/0004-act-on-outcomes-not-return-data.md) | Act on outcomes, not on return data |
| [0005](adr/0005-no-admin-keys.md) | No admin keys |
| [0006](adr/0006-an-ordinary-public-token.md) | An ordinary public token |
| [0007](adr/0007-one-bridge-per-external-chain.md) | One bridge per external chain |
| [0008](adr/0008-record-every-minted-deposit.md) | Record every minted deposit |
| [0009](adr/0009-a-ticket-proves-ownership.md) | A ticket proves ownership |
| [0010](adr/0010-a-payout-address-for-each-user.md) | mpc-custody: a payout address for each user |
| [0011](adr/0011-a-withdrawal-is-paid-never-returned.md) | lockbox: a withdrawal is paid, never returned |
| [0012](adr/0012-a-deposit-is-refundable-until-credited.md) | lockbox: a deposit is refundable until it is credited |
| [0013](adr/0013-measure-balances-not-return-values.md) | lockbox: measure balances, not return values |
| [0014](adr/0014-an-exact-limit-that-never-changes.md) | lockbox: an exact limit that never changes |

Which **design** to build is not among them. That is not decided.

## Editorial rules

The same as for [contributions](../CONTRIBUTING.md#style): one home for each fact, a public source for each claim about another system, and a plain statement of what was not tried.

# Token bridge

**This is research. Nothing is deployed, nothing is ready for use, and neither design is chosen.** The designs are published so that people who know Midnight, Sig Network, Ethereum and Tron can point out what is wrong with them before anything is built.

The question: can a user bring stablecoins (USDC, USDT) from Ethereum or Tron onto [Midnight](https://midnight.network) and withdraw them again, through contracts that no one holds a key to, so that funds are never locked while Sig Network is available?

Both designs use [Sig Network](https://github.com/sig-net/mpc) to connect Midnight to the external chain: a contract on Midnight requests a signature for an external transaction, and Sig Network attests the outcome. This project is independent of Sig Network and of the Midnight Foundation, and neither has reviewed it.

![The two designs compared. Lockbox: a deposit is pending in a contract on the external chain, and its depositor can refund it until it is credited. mpc-custody: a deposit is pending at an address that only Sig Network can sign for. On Midnight both have the same two contracts.](docs/designs/side-by-side.svg)

| | [lockbox](docs/designs/lockbox/README.md) | [mpc-custody](docs/designs/mpc-custody/README.md) |
|---|---|---|
| Who holds the funds | a small contract on Ethereum or Tron | Sig Network's MPC network, at ordinary addresses |
| Contracts | two on Midnight, one on the external chain | two on Midnight |
| If Sig Network disappears | deposits not yet credited can be refunded; the rest is lost | everything is lost |
| Deposit directly from an exchange | no | yes, by design |
| Fees on Ethereum | about three times those of mpc-custody for a deposit, twice for a withdrawal | the lower of the two |

## Reading guide

| If you | Read |
|---|---|
| have ten minutes | [the comparison](docs/comparison.md) |
| want to find a flaw | one design, then its invariants: each says why it holds and what shows it. [lockbox](docs/designs/lockbox/invariants.md), [mpc-custody](docs/designs/mpc-custody/invariants.md) |
| would build it | [what both share](docs/designs/shared.md), then the contracts of one: [lockbox](docs/designs/lockbox/contracts.md), [mpc-custody](docs/designs/mpc-custody/contracts.md) |
| work on Midnight or Sig Network | [the open questions](docs/open-questions.md): one list for each |
| doubt a number | [the experiments](experiments/README.md) print it. A claim about someone else's system has its source beside it |

[docs/README.md](docs/README.md) is the map of everything.

## Status

| | |
|---|---|
| Design | proposed, open to comment. [The decisions](docs/README.md#decision-records) are written down |
| Code | [experiments](experiments/README.md) only: for each design, contracts that run together in local tests, and a model |
| Never done | a real proof, a deployment, a run with Sig Network's nodes, an audit |
| Next | comments; one request sent through Sig Network's real Signer on a test network, which would test what is so far only asked in writing ([N2, N5, N9](docs/open-questions.md#for-sig-network)); then a choice between the designs, with its reasons |

## Feedback

Open an issue: [CONTRIBUTING.md](CONTRIBUTING.md) says what helps most. If what you found also affects something that is live, [SECURITY.md](SECURITY.md) says what to do.

## Licence

Apache-2.0. See [LICENSE](LICENSE).

# Token bridge

**This is research. Nothing is deployed, nothing is ready for use, and neither design is chosen.** The designs are published so that people who know Midnight, Sig Network, Ethereum and Tron can say what is wrong with them before anything is built.

The question: can a person bring dollar tokens (USDC, USDT) from Ethereum or Tron onto [Midnight](https://midnight.network) and take them out again, through contracts that nobody holds a key to, so that the money cannot get stuck?

Both designs use [Sig Network](https://github.com/sig-net/mpc) as the messenger between the networks: a contract on Midnight asks it to sign a transaction on the other network, and it reports back what happened. This project is independent of Sig Network and of the Midnight Foundation, and neither has reviewed it.

![Side by side. Lockbox: a deposit waits in a contract on the outside network, from which its owner can take it back until it is counted. mpc-custody: a deposit waits at an address that only Sig Network's signers can sign for. On Midnight both have the same two contracts.](docs/designs/side-by-side.svg)

| | [lockbox](docs/designs/lockbox/README.md) | [mpc-custody](docs/designs/mpc-custody/README.md) |
|---|---|---|
| Who holds the money | a small contract on Ethereum or Tron | Sig Network's group of signers, at plain addresses |
| Contracts | two on Midnight, one outside | two on Midnight |
| If Sig Network disappears | deposits not yet counted come back; the rest is lost | everything is lost |
| Paying in straight from an exchange | no | yes, by design |
| Fees outside, Ethereum | about three times as high coming in, twice going out | the lower ones |

## What to read first

| If you | Read |
|---|---|
| have ten minutes | [the comparison](docs/comparison.md) |
| want to find the hole | one design, then its invariants: each says why it holds and what shows it. [lockbox](docs/designs/lockbox/invariants.md), [mpc-custody](docs/designs/mpc-custody/invariants.md) |
| would build it | [what both share](docs/designs/shared.md), then the contracts of one: [lockbox](docs/designs/lockbox/contracts.md), [mpc-custody](docs/designs/mpc-custody/contracts.md) |
| work on Midnight or Sig Network | [the open questions](docs/open-questions.md): one list for each |
| doubt a number | [the experiments](experiments/README.md) print it. A claim about somebody else's system has its source beside it |

[docs/README.md](docs/README.md) is the map of everything.

## Status

| | |
|---|---|
| Design | proposed, open to comment. [The decisions](docs/README.md#the-decisions) are written down |
| Code | [experiments](experiments/README.md) only: for each design, contracts that run together in a local machine, and a model |
| Never done | a real proof, a deployment, a run with Sig Network's nodes, an audit |
| Next | comments; one request sent through Sig Network's real Signer on a test network, which would show what we now ask on paper ([N2, N5, N9](docs/open-questions.md#for-sig-network)); then a choice between the designs, with its reasons |

## Comments and problems

Open an issue: [CONTRIBUTING.md](CONTRIBUTING.md) says what helps most. If what you found also affects something that is live, [SECURITY.md](SECURITY.md) says what to do.

## Licence

Apache-2.0. See [LICENSE](LICENSE).

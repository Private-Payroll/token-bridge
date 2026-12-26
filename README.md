# Token bridge

**This is research. Nothing here is built, and neither design is chosen.** The documents
are published so that people who know Midnight, Sig Network, Ethereum and Tron can say
what is wrong with them before any code is written.

The question: can a person bring dollar tokens (USDC, USDT) from Ethereum or Tron onto
[Midnight](https://midnight.network) and take them out again, through contracts that
nobody holds a key to, so that the money cannot get stuck?

Both designs use [Sig Network](https://github.com/sig-net/mpc) as the messenger between
the networks. A contract on Midnight asks it to sign a transaction on the other network,
and it reports back what happened. This project is independent of Sig Network and of the
Midnight Foundation, and neither has reviewed it.

## The two designs

| | [Lockbox](docs/designs/lockbox.md) | [Direct](docs/designs/direct.md) |
|---|---|---|
| Where the money waits | in a small contract on Ethereum or Tron | at plain addresses that Sig Network signs for |
| Contracts | two on Midnight, one outside | two on Midnight |
| If Sig Network disappears | deposits not yet counted come back; the rest is lost | everything is lost |
| Paying in straight from an exchange | no | yes |

[The comparison](docs/comparison.md) has the rest, with a recommendation.

## What to read

| If you | Read |
|---|---|
| have ten minutes | [the comparison](docs/comparison.md) |
| work on Midnight or Sig Network | [the open questions](docs/open-questions.md): one list for each |
| want to find the hole | [the requirements](docs/requirements.md), then either design, then [the threat model](docs/threat-model.md) |
| doubt a claim | [the evidence](docs/evidence.md): each one with the public file and commit it was read in |

## How to comment

Open an issue. [CONTRIBUTING.md](CONTRIBUTING.md) says what helps most.

## What happens next

1. Comments from the Midnight and Sig Network teams, and from anyone else.
2. A choice between the designs, written down with its reasons in `docs/decisions/`.
3. Only then code, starting with the measurements that could still end the chosen design.

## Licence

Apache-2.0. See [LICENSE](LICENSE).

# Contributing

The most useful contribution now is an argument.

## What helps most

1. **An order of steps that loses money.** Who does what, in which order, and what is lost. If it breaks a [requirement](docs/requirements.md#what-must-hold) or an invariant ([lockbox](docs/designs/lockbox/invariants.md), [mpc-custody](docs/designs/mpc-custody/invariants.md)), name it.
2. **A wrong fact.** Say which sentence, and where the right answer is: a file and a commit, or a document.
3. **An answer to an [open question](docs/open-questions.md).** Say whether we may quote you.
4. **A simpler design** that meets the same requirements.
5. **An experiment that disagrees** with one of [ours](experiments/README.md), or shows something none of them does.

## Where

- **An issue** for anything above. One subject for each issue.
- **A pull request** for a correction. One subject for each commit.

No contract from this repository is deployed, so a flaw in a design can be discussed in public. If it also affects something that **is** live, read [SECURITY.md](SECURITY.md) first.

## Style

- Plain words, short sentences. A term is explained in the [glossary](docs/glossary.md) and means one thing.
- Each fact has [one home](docs/README.md#what-kind-of-fact-lives-where). Other pages link to it.
- A claim about somebody else's system has its public source beside it, with the commit.
- Say what was measured, what was worked out, and what is not known.
- Flows, states and parts are drawn in Mermaid, so that a comment can point at a line. No picture says something the text does not.
- A change to a design changes its pages, [the comparison](docs/comparison.md) and the experiment in the same pull request.
- Commit titles are `kind(part): what changed`, at most 72 characters, for example `docs(comparison): correct the fee on Tron`.

## Before you open a pull request

If you changed anything in an experiment, run it as its README says and put what it printed in the pull request.

By contributing you agree that your contribution is licensed under [Apache-2.0](LICENSE).

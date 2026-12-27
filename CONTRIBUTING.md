# Contributing

Technical critique of the designs is worth more to us now than code.

## What we need most

1. **An attack sequence that loses funds.** Say who does what, in which order, and what is lost. If it breaks a [requirement](docs/requirements.md#requirements-for-every-design) or an invariant ([lockbox](docs/designs/lockbox/invariants.md), [mpc-custody](docs/designs/mpc-custody/invariants.md)), name it.
2. **A wrong fact or assumption** about Sig Network, Midnight, a chain or a token. Quote the sentence, and point to the correct source: a file and a commit, or a document.
3. **A missing failure case.** Say what happens, and what each design does then.
4. **An answer to an [open question](docs/open-questions.md).** Say whether we may quote you.
5. **A simpler design** that meets the same requirements.
6. **An experiment that disagrees** with one of [ours](experiments/README.md), or shows something none of them does.

## Where to post

- **An issue** for anything above. One subject for each issue.
- **A pull request** for a correction. One subject for each commit.

No contract from this repository is deployed, so a flaw in a design can be discussed in public. If it also affects something that **is** live, read [SECURITY.md](SECURITY.md) first.

## Style

- Plain words, short sentences. A term is explained in the [glossary](docs/glossary.md) and means one thing.
- Each fact has [one home](docs/README.md#where-to-find-what). Other pages link to it.
- A claim about another party's system has its public source beside it, pinned to a commit where possible.
- Say what was measured, what was calculated, and what is not known.
- Flows, states and components are drawn in Mermaid, so that a comment can point at a line. No diagram says something the text does not.
- A change to a design changes its pages, [the comparison](docs/comparison.md) and the experiment in the same pull request.
- Commits follow [Conventional Commits](https://www.conventionalcommits.org): `type(scope): subject`, at most 72 characters, for example `docs(comparison): correct the fee on Tron`.

## Before you open a pull request

If you changed anything in an experiment, run it as its README says and include its output in the pull request.

By contributing you agree that your contribution is licensed under [Apache-2.0](LICENSE).

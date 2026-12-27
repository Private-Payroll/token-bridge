# Requirements

What any design in this repository has to do. The two designs are measured against
this page in [comparison.md](comparison.md).

## Purpose

Let a user or a company bring stablecoins that they hold on another chain onto
Midnight, and withdraw them again. First chains: Ethereum (USDC and USDT) and
Tron (USDT). On Midnight the result is an ordinary public (unshielded) token, so
any contract or application can use it without knowing about the bridge.
Depositing and withdrawing do need a user address on Midnight: a contract
cannot be the recipient of a deposit, nor of a withdrawal that is minted back. Two bridges'
tokens never mix, because the contract that mints a token is part of its token type
([standard-library.compact:118-120](https://github.com/LFDT-Minokawa/compact/blob/60d8bf03033698ffcad47d905f861fcfae639859/compiler/standard-library.compact#L118-L120)). Words are explained in the [glossary](glossary.md).

## Requirements for every design

| Id | Requirement |
|---|---|
| Q1 | **Backed.** The bridge mints the bridged token only for an external token that has been credited, and never more than once for the same one. |
| Q2 | **Paid once.** A withdrawal is paid at most once on the external chain, however often it is resubmitted. |
| Q3 | **Never locked while Sig Network is available.** No single unreadable, late or lost attestation, no unusual token, no third party and no page closed halfway leaves a deposit or a withdrawal with no way forward. |
| Q4 | **What happens if Sig Network disappears is stated.** Each design says exactly what is lost, and what can be refunded or reclaimed. |
| Q5 | **No privileged keys.** No owner, no administrator, no pause, no upgrade. No one who builds, deploys or runs an application on top can move or hold the funds. |
| Q6 | **No service of ours is needed.** Anyone can carry out every step with public information and an ordinary wallet. A step that needs a particular user says why. |
| Q7 | **Harm from third parties is bounded.** They cannot take funds, and what they can cost someone else is stated. |
| Q8 | **Verifiable by anyone.** Anyone can verify which contracts belong together and that the tokens are backed. |

## Out of scope

- **Privacy of deposits and withdrawals.** Both designs show the external address, the amount and the
  Midnight address in public. Making the token private is a later, separate step.
- **Protection from a stolen Sig Network key.** Neither design has it, and both say so.
- **More than one signing network.** Out of scope here, and an [open question](open-questions.md).

## A limitation common to every design here

With one signing network, these three cannot all hold: *funds are never locked*,
*nothing is paid twice*, and *Sig Network may stop permanently*.

Take a deposit that was credited just before Sig Network stopped. Either its token was
minted on Midnight or it was not, and from the external chain the two look the
same. If the funds can be refunded, a user who has the token is paid twice. If they
cannot, a user who does not have the token has lost the funds. And once a token has changed
hands on Midnight, only Sig Network can tell the external chain who holds it now.

So a design can choose how short that moment is and which side loses. It cannot
remove it. This is why Q3 is limited to the time when Sig Network is available, and Q4 requires the rest to
be stated.

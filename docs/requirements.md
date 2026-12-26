# Requirements

What any design in this repository has to do. The two designs are measured against
this page in [comparison.md](comparison.md).

## Purpose

Let a person or a company bring dollar tokens they hold on another network onto
Midnight, and take them out again. First networks: Ethereum (USDC and USDT) and
Tron (USDT). On Midnight the result is an ordinary public (unshielded) token, so
any contract or application can use it without knowing about the bridge. Two bridges'
tokens never mix, because the contract that creates a token is part of its kind
([E20](evidence.md#e20)).

## Words used here

| Word | Meaning |
|---|---|
| outside network | the network the dollars come from: Ethereum or Tron |
| the bridge | the contracts on Midnight that create the token and ask for payments out |
| the token | what the bridge creates on Midnight, one kind for each outside token |
| to count a deposit | to move it from "can go back" to "stands behind the token" |
| the messenger | the service that signs outside transactions the bridge asks for, and reports what happened to them. In both designs it is [Sig Network](https://github.com/sig-net/mpc) |
| request, answer | what the bridge asks the messenger to sign, and the messenger's signed report (its attestation): executed, failed, or unviable, meaning it can never land ([E5](evidence.md#e5)) |
| final block | a block its network will not undo (finalized on Ethereum, solidified on Tron). The messenger acts on nothing else ([E4](evidence.md#e4)) |
| account number | the number each Ethereum transaction of an address carries (its nonce). Ethereum accepts each number once |
| fails | a transaction that is in a block and had no effect (it reverted) |
| healthy | the messenger signs, watches the outside network and answers. One answer may still be late, lost or impossible to give |

## What must hold

| Id | Requirement |
|---|---|
| Q1 | **Backed.** The bridge creates a token only for an outside token that has been counted, and never more than once for the same one. |
| Q2 | **Paid once.** A withdrawal is paid at most once on the outside network, however often it is sent again. |
| Q3 | **Never stuck while the messenger is healthy.** No single unreadable, late or lost answer, no unusual token, no stranger and no page closed halfway leaves a deposit or a withdrawal with no way forward. |
| Q4 | **What happens if the messenger disappears is stated.** Each design says exactly what is lost, and what comes back. |
| Q5 | **No keys held by anyone who made it.** No owner, no administrator, no pause, no upgrade. Nobody who builds, deploys or runs an application on top can move or hold the money. |
| Q6 | **No service of ours is needed.** Anyone can carry out every step with public information and an ordinary wallet. A step that needs a particular person says why. |
| Q7 | **Strangers waste only their own money.** What a stranger can cost somebody else is bounded and stated. |
| Q8 | **Checkable from outside.** Anyone can verify which contracts belong together and that the tokens are backed. |

## What is not asked

- **Privacy on the way.** Both designs show the outside address, the amount and the
  Midnight address in public. Making the token private is a later, separate step.
- **Protection from a stolen messenger key.** Neither design has it. Both say what it
  would cost.
- **More than one messenger.** Out of scope here, and an [open question](open-questions.md).

## A limit no design here escapes

With one messenger, these three cannot all hold: *never stuck*, *never paid twice*,
and *the messenger may fall silent for ever*.

Take a deposit that was counted just before the silence. Either its token was
created on Midnight or it was not, and from the outside network the two look the
same. If the money can go back, somebody who has the token is paid twice. If it
cannot, somebody who does not have it has lost it. And once a token has changed
hands on Midnight, only the messenger can tell the outside network who holds it now.

So a design can choose how short that moment is and which side loses. It cannot
remove it. This is why Q3 speaks of a healthy messenger, and Q4 asks for the rest to
be written down.

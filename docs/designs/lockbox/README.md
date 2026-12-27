# Design: lockbox

**A small contract on the outside network holds the money.** Dollars go into the **lockbox**, a contract on Ethereum or Tron that nobody owns. Until a deposit is counted, the person who made it takes it back at once, needing nobody. Once it is counted, the token exists on Midnight, and the lockbox pays out only what the bridge there orders, signed by [Sig Network](https://github.com/sig-net/mpc).

Status: **proposal. Not built, not chosen.** The other design is [mpc-custody](../mpc-custody/README.md), and the [comparison](../../comparison.md) sets them side by side.

![A person deposits tokens into the lockbox on the outside network, where they are waiting and can be refunded. The asker on Midnight has Sig Network's signers sign an order that counts the deposit, and the token contract creates the token. Going out, a signed order from a one-time address has the lockbox pay the destination.](overview.svg)

## In one page

**Coming in.** The person lets the lockbox take the tokens and calls `deposit`, naming a Midnight address and the path of a secret. The deposit is **waiting**. The person, or an application that holds the deposit's secret, asks for it to be counted (`ask`). When the messenger's signed order has landed (`take`), the deposit is **counted**, and when the messenger confirms it, anyone can have the token created on Midnight for that person (`mint`).

**Changing your mind.** As long as the deposit is waiting, `refund` gives it back, to any address. That takes one outside transaction, no messenger and no Midnight.

**Going out.** The holder gives the token back and names an outside address (`withdraw`). The lockbox pays it, once (`pay`). If the payment did not land, anyone has it sent again. If the address refuses the money, its owner names another.

**What the design accepts.** Everything after counting needs the messenger. While it works, no lost answer, odd token or stranger should strand anybody's money, with the exceptions named below. **If it stops for good, what is waiting comes back and what is counted is lost.** What is counted is what the bridge holds.

## The parts

| Part | Where | What it does |
|---|---|---|
| **lockbox** | outside, one for each bridge | holds all the money, waiting and counted kept apart; gives back, counts, and pays each withdrawal once |
| **asker** | Midnight | keeps the requests and has them signed. It keeps nothing for ever |
| **token contract** | Midnight | decides what may be ordered, creates the token, keeps every permanent record |
| **one-time address** | outside, one for each secret | sends one order to the lockbox, and holds only fee money |
| **Sig Network** | a network of its own | signs, watches the outside network, answers |

One bridge serves one outside network. The two bridges are made from one source. The contracts on Midnight differ only in the form of the outside transaction, and the lockbox not at all.

## The specification

| Page | What it fixes |
|---|---|
| [contracts.md](contracts.md) | every field, every function and circuit, every check and its refusal, in Solidity and in Compact |
| [messages.md](messages.md) | every byte that is this design's own, with a worked example |
| [flows.md](flows.md) | who does what in which order, for every way in and out and every failure |
| [states.md](states.md) | what a deposit, a withdrawal, a one-time address and a ticket can become, and who can make it so |
| [invariants.md](invariants.md) | what must always hold, why, and what shows it |
| [shared.md](../shared.md) | the asker, requests, signatures and answers, which are the same in both designs |

To check any of it, run [the contracts](../../../experiments/lockbox-contracts/) and [the model](../../../experiments/lockbox-model/).

## What it does not protect against

1. **The messenger stops,** or stops signing for this key version. Every counted deposit is lost, and with it all the money behind the token.
2. **The messenger's key is stolen or misused.** The thief can empty the lockbox, waiting deposits included if he counts them first, and create tokens with nothing behind them.
3. **The token's issuer freezes the lockbox.** That token is stuck, waiting deposits included.
4. **Midnight stops accepting circuits of this age** ([Midnight docs, contract updatability](https://docs.midnight.network/guides/making-decision-on-contract-updatability)). What is counted is stuck, and what is waiting comes back: [the flow](flows.md#midnight-stops-accepting-old-circuits).
5. **A fault in the contracts.** Nobody can repair them. There are three, in two languages.
6. **A flood of requests.** Anybody can fill the asker for as long as they pay for it. Everybody waits, and nothing is lost: [the flow](../shared.md#a-stranger-floods-the-bridge).
7. **Somebody rich fills the limit** with money of his own. New deposits go back until he leaves.
8. **An issuer destroys part of what the lockbox holds,** as Tether can. The last holders to leave are not paid, and nobody new can come in with that token.

There is **a limit on counted money** for each token, and it is exact. It bounds what stands in the lockbox at one moment, not what a thief takes over time.

## Before anybody builds it

| Not settled | Why it matters |
|---|---|
| Whether Sig Network wants its signature to move other people's money, and how long it signs under this key version ([N10, N1](../../open-questions.md#for-sig-network)) | everything that is counted depends on it |
| Whether the lockbox runs on Tron as it does in the local Ethereum machine, and at what cost ([A6](../../open-questions.md#for-anyone)) | nothing of this design was tried on Tron |
| What `deposit` and `pay` cost with the real USDC and USDT | the measured token is a plain one |
| Three proofs in one transaction, up to k 16, and `mint` at k 17, from an ordinary wallet ([M2, M3](../../open-questions.md#for-midnight)) | every request needs it |
| Nothing has been proved, deployed, or run with the real signers | the local run covers the contracts' logic and nothing around it |

## Options left open

**A rescue that sleeps.** A lockbox can be created with a committee that may pay people out after seven months in which no deposit was counted. It is meant for the messenger disappearing. Nobody has been asked to be a member. What it adds, what it can and can never do, and what it costs in trust: [contracts.md](contracts.md#option-a-rescue-that-sleeps).

Two about clearing requests are [the same in both designs](../shared.md#two-options-left-open).

**Paying in with a plain transfer.** A small contract for each person could receive a plain transfer, also from an exchange, and call `deposit`. It would be the depositor, so it would have to be able to refund and pass the money on. Not sketched.

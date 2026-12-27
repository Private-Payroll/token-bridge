# Design: lockbox

**A small contract on the external chain holds the funds.** USDC and USDT go into the **lockbox**, a contract on Ethereum or Tron that no one owns. Until a deposit is credited, the user who made it can refund it at once, needing no one else. Once it is credited, the bridged token can be minted on Midnight, and the lockbox pays out only what the bridge there orders, signed by [Sig Network](https://github.com/sig-net/mpc).

Status: **proposal. Not built, not chosen.** The other design is [mpc-custody](../mpc-custody/README.md), and the [comparison](../../comparison.md) sets them side by side.

![A user deposits tokens into the lockbox on the external chain, where the deposit is pending and can be refunded. The requester on Midnight has Sig Network sign an order that credits the deposit, and the token contract mints the bridged token. For a withdrawal, a signed order from a one-time address has the lockbox pay the destination.](overview.svg)

## Overview

**Deposit.** The user approves the lockbox to take the tokens and calls `deposit`, naming a Midnight address and the path of a secret. The deposit is **pending**. The user, or an application that holds the deposit's secret, requests the credit (`requestCredit`). When Sig Network's signed order has landed (`credit`), the deposit is **credited**, and when Sig Network attests it, anyone can mint the bridged token on Midnight for that user (`mint`).

**Refund.** While the deposit is pending, `refund` returns it, to any address. That takes one external transaction, and needs neither Sig Network nor Midnight.

**Withdrawal.** The holder gives the bridged token back and names a destination address (`withdraw`). The lockbox pays it, once (`pay`). If the payment did not land, anyone can have it sent again. If the address refuses the funds, the owner of the withdrawal can name another.

**What the design accepts.** Everything after crediting needs Sig Network. While it works, no lost attestation, non-standard token or third party should lock anyone's funds, with the exceptions named below. **If it stops permanently, pending deposits can be refunded and credited funds are lost.** The credited funds are what the bridge holds.

## Components

| Part | Where | What it does |
|---|---|---|
| **lockbox** | external chain, one for each bridge | holds all the funds, pending and credited kept apart; refunds, credits, and pays each withdrawal once |
| **requester** | Midnight | keeps the requests and has them signed. It keeps nothing permanently |
| **token contract** | Midnight | decides what may be ordered, mints the bridged token, keeps every permanent record |
| **one-time address** | external chain, one for each secret | sends one order to the lockbox, and holds only gas funds |
| **Sig Network** | a network of its own | signs, watches the external chain, attests results |

One bridge serves one external chain. The Ethereum bridge and the Tron bridge share one source: the contracts on Midnight differ only in the form of the external transaction, and the lockbox is identical.

## Specification

| Page | Specifies |
|---|---|
| [contracts.md](contracts.md) | every field, every function and circuit, every check and its revert or rejection message, in Solidity and in Compact |
| [messages.md](messages.md) | every byte that is this design's own, with a worked example |
| [flows.md](flows.md) | who does what in which order, for every deposit, withdrawal and failure |
| [states.md](states.md) | what a deposit, a withdrawal, a one-time address and a ticket can become, and who can make it so |
| [invariants.md](invariants.md) | what must always hold, why, and what shows it |
| [shared.md](../shared.md) | the requester, requests, signatures and attestations, which are the same in both designs |

To check any of it, run [the contracts](../../../experiments/lockbox-contracts/) and [the model](../../../experiments/lockbox-model/).

## Known limitations

1. **Sig Network stops,** or stops signing for this key version. Every credited deposit is lost, and with it all the funds behind the token.
2. **Sig Network's key is stolen or misused.** The attacker can empty the lockbox, pending deposits included if they are credited first, and mint unbacked tokens.
3. **The token's issuer freezes the lockbox.** That token is locked, pending deposits included.
4. **Midnight stops accepting these older circuits** ([Midnight docs, contract updatability](https://docs.midnight.network/guides/making-decision-on-contract-updatability)). Credited funds are locked, and pending deposits can be refunded: [the flow](flows.md#midnight-stops-accepting-old-circuits).
5. **A fault in the contracts.** No one can repair them. There are three, in two languages.
6. **A flood of requests.** Anyone can fill the requester for as long as they pay for it. Everybody waits, and nothing is lost: [the flow](../shared.md#request-flooding).
7. **A large holder fills the limit** with their own funds. New deposits cannot be credited, only refunded, until they withdraw.
8. **An issuer destroys part of what the lockbox holds,** as Tether can. The last holders to withdraw are not paid, and no one new can deposit that token.

There is **a limit on credited funds** for each token, and it is exact. It caps the balance at any one time, not what an attacker takes over time.

## Open items before implementation

| Not settled | Why it matters |
|---|---|
| Whether Sig Network wants its signature to move other users' funds, and how long it signs under this key version ([N10, N1](../../open-questions.md#for-sig-network)) | everything that is credited depends on it |
| Whether the lockbox runs on Tron as it does in the local EVM, and at what cost ([A6](../../open-questions.md#for-anyone)) | nothing of this design was tried on Tron |
| What `deposit` and `pay` cost with the real USDC and USDT | the measured token is a plain one |
| Three proofs in one transaction, up to k 16, and `mint` at k 17, from an ordinary wallet ([M2, M3](../../open-questions.md#for-midnight)) | every request needs it |
| Nothing has been proved, deployed, or run with the real Sig Network | the local tests cover the contracts' logic and nothing around it |

## Deferred options

**Inactivity recovery.** A lockbox can be created with a committee that may pay users out after seven months in which no deposit was credited. It is meant for the case that Sig Network disappears. No one has been asked to be a member. What it adds, what it can and cannot do, and what it costs in trust: [contracts.md](contracts.md#option-inactivity-recovery).

Two options about pruning requests are [the same in both designs](../shared.md#deferred-options).

**Paying in with a plain transfer.** A small contract for each user could receive a plain transfer, also from an exchange, and call `deposit`. It would be the depositor, so it would have to be able to refund and pass the funds on. Not sketched.

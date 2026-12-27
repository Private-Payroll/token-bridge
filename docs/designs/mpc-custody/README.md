# Design: mpc-custody

**Sig Network holds the funds.** USDC and USDT go to plain addresses on Ethereum or Tron, and only Sig Network's MPC network, enough of its nodes together, can sign for them. It signs only what two contracts on Midnight order. No one holds a key alone, and there is no contract on the external chain.

Status: **proposal. Not built, not chosen.** It asks Sig Network to hold users' funds, with no end date, under one version of its keys. Whether Sig Network wants that is the first thing to settle ([N10, N1](../../open-questions.md#for-sig-network)). The other design is [lockbox](../lockbox/README.md), and the [comparison](../../comparison.md) sets them side by side.

![Tokens go from a user to their own deposit address and on to the bridge's main address on the external chain. On Midnight the requester sends orders to Sig Network and the token contract mints the bridged token. For a withdrawal, a payout address pays from the main address.](overview.svg)

## Overview

**Deposit.** Each user has a deposit address of their own, derived from their Midnight address, so there is no secret to lose. They send tokens there with one plain transfer. Anyone then has them moved to the bridge's main address (`requestCredit`), and when Sig Network attests that this happened, the bridged token is minted on Midnight for that user (`mint`).

**Withdrawal.** The holder gives the bridged token back to the contract and names a destination address (`withdraw`). The payment leaves the main address, sent by a **payout address**: an address that belongs to that user, so that no one waits behind anyone else. If the payment fails, the token is minted back (`settleWithdrawal`).

**Reclaim.** Until a deposit is credited, its owner can have it sent back, or anywhere else, by spending a ticket (`reclaimDeposit`).

**What the design accepts.** Every step needs Sig Network. While it is available, no single lost attestation, non-standard token or third party should lock anyone's funds, with the exceptions named below. **If Sig Network stops permanently, all funds on the external chain are lost,** credited or not.

## Components

| Part | Where | What it does |
|---|---|---|
| **requester** | Midnight | keeps the requests and has them signed. It keeps nothing permanently |
| **token contract** | Midnight | decides what may be ordered, mints the bridged token, keeps every permanent record |
| **deposit address** | external chain, one for each Midnight address and index | receives |
| **main address** | external chain, one for each bridge | holds all credited funds |
| **payout address** | external chain, one for each secret | pays withdrawals out of the main address, and holds only gas funds |
| **Sig Network** | a network of its own | signs, watches the external chain, attests |

One bridge serves one external chain. The two bridges are made from one source and differ in how a payment is retried: Ethereum by nonce, Tron by expiration.

## Specification

| Page | Specifies |
|---|---|
| [contracts.md](contracts.md) | every field, every circuit, every check and its rejection message; the external addresses |
| [messages.md](messages.md) | every byte: paths, addresses, ids, calls, with a worked example |
| [flows.md](flows.md) | who does what in which order, for every deposit and withdrawal path and every failure |
| [states.md](states.md) | what a deposit, a withdrawal, a request, a payout address and a ticket can become, and who can move each on |
| [invariants.md](invariants.md) | what must always hold, why, and what shows it |

To check any of it, run [the contracts](../../../experiments/mpc-custody-contracts/) and [the model](../../../experiments/mpc-custody-model/).

## Known limitations

1. **Sig Network stops,** or stops signing for this key version. All funds on the external chain are lost, and so is whatever users go on sending until it is noticed.
2. **Sig Network's key is stolen or misused.** Everything at every address can be taken, and unbacked tokens can be minted.
3. **The token's issuer freezes the main address.** That token is locked.
4. **Midnight stops accepting these older circuits** ([Midnight docs, contract updatability](https://docs.midnight.network/guides/making-decision-on-contract-updatability)). The contracts can neither follow nor be replaced: [what users have to do then](flows.md#midnight-stops-accepting-old-circuits).
5. **A fault in the contracts.** No one can repair them.
6. **A supported token starts taking a transfer fee.** USDT on Ethereum has that switch, below 0.20% and below 50 USDT ([Etherscan, verified source](https://etherscan.io/token/0xdac17f958d2ee523a2206206994597c13d831ec7#code)). The bridge cannot see what arrived. Each deposit after that leaves it short, and the last users to withdraw bear it.
7. **A wrong `unviable` attestation on Tron,** saying that a payment never landed. The token would be minted back although the payment was made. Each node judges from the one Tron endpoint it is set up with ([N2](../../open-questions.md#for-sig-network)).
8. **A flood of requests.** Anyone can fill the requester for as long as they pay for it. Everybody waits, and nothing is lost.

There is **no limit on the total.** An exact one is not possible here, and a soft one is [an option](#deferred-options).

## Open items before implementation

| Not settled | Why it matters |
|---|---|
| Whether the recovery procedure for a lost attestation works ([N5](../../open-questions.md#for-sig-network)) | without it, a deposit can stay locked while Sig Network is available |
| Whether each supported token always fails when it cannot move the full amount ([A4](../../open-questions.md#for-anyone)) | if one did not, anyone could mint tokens from nothing |
| Whether 100,000 gas is always enough for each supported token ([A5](../../open-questions.md#for-anyone)) | the bound can never be changed |
| Three proofs in one transaction, up to k 17, from an ordinary wallet ([M3](../../open-questions.md#for-midnight)) | every request needs it |
| Nothing has been proved, deployed, or run with Sig Network's real nodes | the local tests cover the contracts' logic and nothing around it |

## Deferred options

Two about pruning requests are [the same in both designs](../shared.md#deferred-options).

**A soft limit on the total.** Midnight's `Counter` can be raised without reading it, and asking whether it is below a limit publishes only yes or no ([midnight-ledger.ss:712-731](https://github.com/LFDT-Minokawa/compact/blob/60d8bf03033698ffcad47d905f861fcfae639859/compiler/midnight-ledger.ss#L712-L731)), so users would collide only when the result changes. `requestCredit` could reject a deposit above the limit. It would not be exact: transfers already signed still land, and `mint` must never reject them.

**No reclaim before crediting.** `issueTicket` and `reclaimDeposit` could go: a user would request the credit and then withdraw. Two circuits fewer in one contract, one in the other. The cost: an unsupported token, or too small an amount, would be lost at a deposit address.

**`requestCredit` only with a ticket.** Third parties could then waste no one's fees, nor make a deposit credited when that is [bad for it](flows.md#third-party-griefing). But no one else could start a deposit for a user either, not even an application acting on a payment from an exchange.

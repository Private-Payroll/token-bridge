# Design: mpc-custody

**Sig Network's group of signers holds the money.** Dollars go to plain addresses on Ethereum or Tron, and only that group, enough of its members together, can sign for them. It signs only what two contracts on Midnight order. Nobody holds a key alone, and there is no contract on the outside network.

Status: **proposal. Not built, not chosen.** It asks Sig Network to hold other people's money, with no end date, under one version of its keys. Whether Sig Network wants that is the first thing to settle ([N10, N1](../../open-questions.md#for-sig-network)). The other design is [lockbox](../lockbox/README.md), and the [comparison](../../comparison.md) sets them side by side.

![Tokens go from a person to their own deposit address and on to the bridge's main address on the outside network. On Midnight the asker sends orders to Sig Network's signers and the token contract creates the token. Going out, a lane pays from the main address.](overview.svg)

## In one page

**Coming in.** Each person has a deposit address of their own, worked out from their Midnight address, so there is no secret to lose. They send tokens there with one plain transfer. Anyone then has them moved to the bridge's main address (`count`), and when the signers confirm that this happened, the token is created on Midnight for that person (`mint`).

**Going out.** The holder gives the token back to the contract and names an outside address (`withdraw`). The payment leaves the main address, sent by a **lane**: an address that belongs to that person, so that nobody waits behind anybody else. If the payment fails, the token comes back by itself (`finish`).

**Changing your mind.** Until a deposit is counted, its owner can send it back, or anywhere else, by spending a ticket (`sendOut`).

**What the design accepts.** Every step needs the signers. While they work, no single lost answer, odd token or stranger should strand anybody's money, with the exceptions named below. **If they stop for good, everything outside is lost,** counted or not.

## The parts

| Part | Where | What it does |
|---|---|---|
| **asker** | Midnight | keeps the requests and has them signed. It keeps nothing for ever |
| **token contract** | Midnight | decides what may be ordered, creates the token, keeps every permanent record |
| **deposit address** | outside, one for each Midnight address | receives |
| **main address** | outside, one for each bridge | holds all counted money |
| **lane** | outside, one for each secret | pays withdrawals out of the main address, and holds only fee money |
| **Sig Network** | a network of its own | signs, watches the outside network, answers |

One bridge serves one outside network. The two bridges are made from one source and differ in how a payment is tried again: Ethereum by nonce, Tron by expiry.

## The specification

| Page | What it fixes |
|---|---|
| [contracts.md](contracts.md) | every field, every circuit, every check and its refusal; the outside addresses |
| [messages.md](messages.md) | every byte: paths, addresses, ids, calls, with a worked example |
| [flows.md](flows.md) | who does what in which order, for every way in and out and every failure |
| [states.md](states.md) | what a deposit, a withdrawal, a request, a lane and a ticket can become, and who can make it so |
| [invariants.md](invariants.md) | what must always hold, why, and what shows it |

To check any of it, run [the contracts](../../../experiments/mpc-custody-contracts/) and [the model](../../../experiments/mpc-custody-model/).

## What it does not protect against

1. **The signers stop,** or stop signing for this key version. Everything outside is lost, and so is whatever people go on sending until it is noticed.
2. **The signers' key is stolen or misused.** Everything at every address can be taken, and tokens created with nothing behind them.
3. **The token's issuer freezes the main address.** That token is stuck.
4. **Midnight stops accepting circuits of this age** ([Midnight docs, contract updatability](https://docs.midnight.network/guides/making-decision-on-contract-updatability)). The contracts can neither follow nor be replaced: [what people have to do then](flows.md#midnight-stops-accepting-old-circuits).
5. **A fault in the contracts.** Nobody can repair them.
6. **A listed token starts taking a cut** of each transfer. USDT on Ethereum has that switch, below 0.20% and below 50 USDT ([Etherscan, verified source](https://etherscan.io/token/0xdac17f958d2ee523a2206206994597c13d831ec7#code)). The bridge cannot see what arrived. Each deposit after that leaves it short, and the last people out bear it.
7. **A wrong "never landed" answer on Tron.** The token would come back although the payment was made. Each node judges from the one Tron endpoint it is set up with ([N2](../../open-questions.md#for-sig-network)).
8. **A flood of requests.** Anybody can fill the asker for as long as they pay for it. Everybody waits, and nothing is lost.

There is **no limit on the total.** An exact one is not possible here, and a soft one is [an option](#options-left-open).

## Before anybody builds it

| Not settled | Why it matters |
|---|---|
| Whether the cure for a lost answer works ([N5](../../open-questions.md#for-sig-network)) | without it, a deposit can get stuck while the signers are healthy |
| Whether each listed token always fails when it cannot move the full amount ([A4](../../open-questions.md#for-anyone)) | if one did not, anybody could create tokens from nothing |
| Whether 100,000 gas is always enough for each listed token ([A5](../../open-questions.md#for-anyone)) | the bound can never be changed |
| Three proofs in one transaction, up to k 17, from an ordinary wallet ([M3](../../open-questions.md#for-midnight)) | every request needs it |
| Nothing has been proved, deployed, or run with the real signers | the local run covers the contracts' logic and nothing around it |

## Options left open

**A soft limit on the total.** Midnight's `Counter` can be raised without reading it, and asking whether it is below a limit publishes only yes or no ([midnight-ledger.ss:712-731](https://github.com/LFDT-Minokawa/compact/blob/60d8bf03033698ffcad47d905f861fcfae639859/compiler/midnight-ledger.ss#L712-L731)), so people would collide only when the answer turns over. `count` could refuse above the limit. It would not be exact: transfers already signed still land, and `mint` must never refuse them.

**Clearing while asking.** Each asking circuit could remove two old requests itself, for about 400 rows, so that a bridge in use never fills up by neglect. The cost: when somebody else removed one of them first, the person's own transaction is refused with it.

**A shorter wait before clearing.** With ten minutes and not an hour, a flood needs about 26 requests a second on Ethereum, not 4 ([N9](../../open-questions.md#for-sig-network)).

**No way back before counting.** `ticket` and `sendOut` could go: a person would count and then withdraw. Two circuits fewer in one contract, one in the other. The cost: a token that is not listed, or too small an amount, would be lost at a deposit address.

**`count` only with a ticket.** Strangers could then waste nobody's fees, nor make a deposit counted when that is [bad for it](flows.md#a-stranger-interferes). But nobody else could start a deposit for a person either, not even an application acting on a payment from an exchange.

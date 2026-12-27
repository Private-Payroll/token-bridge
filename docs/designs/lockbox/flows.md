# lockbox: flows

One diagram for every way in and out on each network, then one for every failure in the [comparison](../../comparison.md#the-same-failures). The checks inside each step are in [contracts.md](contracts.md), the bytes in [messages.md](messages.md).

**In and out**

| | Ethereum | Tron |
|---|---|---|
| Set up the bridge | [the same on both](#setting-up) | |
| Come in | [diagram](#coming-in-on-ethereum) | [diagram](#coming-in-on-tron) |
| Go back before counting | [the same on both](#going-back-before-counting) | |
| Go out | [diagram](#going-out-on-ethereum) | [diagram](#going-out-on-tron) |

**When something goes wrong**

1. [The messenger disappears](#the-messenger-disappears)
2. [The messenger's key is stolen](#the-messengers-key-is-stolen)
3. [An answer is late or lost](#an-answer-is-late-or-lost)
4. [An answer cannot be given](#an-answer-cannot-be-given)
5. [A token behaves oddly](#a-token-behaves-oddly)
6. [A stranger interferes](#a-stranger-interferes)
7. [A stranger floods the bridge](../shared.md#a-stranger-floods-the-bridge): the same in both designs
8. [The page closes, the device is lost](#the-page-closes-the-device-is-lost)
9. [The outside address refuses the money](#the-outside-address-refuses-the-money)
10. [An issuer freezes the bridge's money](#an-issuer-freezes-the-bridges-money)
11. [Midnight stops accepting old circuits](#midnight-stops-accepting-old-circuits)
12. [A fault in the contracts](#a-fault-in-the-contracts)
13. [Money sent to the bridge's own address](#money-sent-to-the-bridges-own-address)

## How to read the diagrams

Who takes part, what `(...)` stands for, and what a bundle and "final" are: [shared.md](../shared.md#how-to-read-the-diagrams). **Fees outside** on Ethereum are [measured](contracts.md#what-each-step-costs-outside) in a local machine, with a plain token. A real token costs more. On Tron nothing is measured.

## Setting up

```mermaid
sequenceDiagram
    autonumber
    participant D as Whoever deploys
    participant A as Asker
    participant L as Lockbox
    participant T as Token contract
    participant E as Everybody
    D->>A: deploy, no maintenance authority
    D->>L: create with the asker's address, the root key, the limits
    D->>T: deploy with the asker's and the lockbox's address, the root key
    Note over T: the constructor<br/>works out the answer<br/>key
    D->>A: pair(token contract)
    D->>E: publishes the source, the values, both nonces, and the lockbox's creating transaction
    E->>E: works out both Midnight contracts' addresses from them
    E->>L: compares the creating transaction with the source
    E->>A: read: which token contract
    Note over E: Use it only if all<br/>of it fits
```

The [checks](../../architecture.md#checking-a-bridge-before-using-it) are not a formality: a bridge that names all the right values can still belong to its deployer.

## Coming in on Ethereum

```mermaid
sequenceDiagram
    autonumber
    actor P as Person
    participant X as Anyone
    participant A as Asker
    participant T as Token contract
    participant S as Signers
    participant L as Lockbox on Ethereum
    P->>P: make a secret, work out its take path
    P->>L: approve on the token, then deposit(...), with ETH for the fee
    L->>L: records the deposit, passes the ETH on
    Note over L: wait until final
    P->>A: ask(...), with the secret
    A->>T: ask
    T-->>A: order: take(token, amount, person, number, until)
    A->>S: signBidirectional(request id)
    Note over S: when final on Midnight
    S-->>X: signature
    X->>L: the signed order
    L->>L: the deposit is counted
    Note over S,L: when final on Ethereum
    S-->>X: answer: executed
    X->>T: mint(answer, the same fields)
    T->>P: the token, on Midnight
```

| Final when | |
|---|---|
| the person can no longer take the money back | the order is final |
| the person has the token | `mint` is final on Midnight |

| Costs | Who pays | |
|---|---|---|
| `approve` and `deposit` | the person, with the fee money for the order | 46,347 and 213,413 to 264,746 gas |
| the signed order | the fee money at the take address | 51,058 to 68,146 gas |
| `ask` | whoever has the secret | 1 Midnight transaction, 3 proofs |
| `mint` | anyone | 1 Midnight transaction, 1 proof |

- **Send an order as soon as it is signed.** If it ended or its fee was too low, whoever has the secret asks again with a new end. Read the nonce again first, and add fee money if somebody sent the old order meanwhile.
- **Waiting before `ask`** is not needed for safety. An order for a deposit that a reorganisation undid fails, and nothing is created.
- **An application can hold the secret** and do everything after the deposit. It can then do nothing but what the person wanted. If it does nothing, the person refunds.
- **A wallet that is a contract** can put `approve` and `deposit` into one action. It is then the depositor, and the only one who can refund.

## Coming in on Tron

```mermaid
sequenceDiagram
    autonumber
    actor P as Person
    participant X as Anyone
    participant A as Asker
    participant T as Token contract
    participant S as Signers
    participant L as Lockbox on Tron
    P->>P: make a secret, work out its take path
    P->>L: approve on USDT, then deposit(...), with TRX for the fee
    L->>L: records the deposit, passes the TRX on
    Note over L: wait until final
    P->>L: read a recent final block, for the reference
    P->>A: ask(...), with the secret
    A->>T: ask
    T-->>A: order: take(token, amount, person, number, until)
    A->>S: signBidirectional(request id)
    Note over S: when final on Midnight
    S-->>X: signature
    X->>L: the signed order, before it expires
    L->>L: the deposit is counted
    Note over S,L: when final on Tron
    S-->>X: answer: executed
    X->>T: mint(answer, the same fields)
    T->>P: the token, on Midnight
```

If the order expires, it is dead, and whoever has the secret asks again. Its fee money is still there, because nobody else can use it.

**Costs outside** are not measured. We expect the deposit to cost about 20 to 30 TRX: one USDT transfer, about 6.8 to 13.4 TRX ([Dwellir, 3 November 2026](https://www.dwellir.com/blog/tron-energy-usdt-transfers)), an approval, and new records. The signed order comes on top.

## Going back before counting

```mermaid
sequenceDiagram
    autonumber
    actor P as Person
    participant L as Lockbox
    P->>L: refund(number, where to)
    L->>L: the deposit is waiting, and this is its depositor
    L->>P: the tokens
    Note over P,L: an order signed for<br/>this deposit can never<br/>work now
```

One outside transaction, 58,847 gas on Ethereum. No Midnight, no messenger, no waiting, and no end date. The fee money at the take address does not come back: only an order can use it.

## Going out on Ethereum

```mermaid
sequenceDiagram
    autonumber
    actor P as Person
    participant X as Anyone
    participant A as Asker
    participant T as Token contract
    participant S as Signers
    participant L as Lockbox on Ethereum
    P->>P: make a secret
    P->>A: withdraw(...), giving the token, with the secret
    A->>T: withdraw
    T->>T: takes the token, records the withdrawal
    T-->>A: order: pay(token, amount, destination, id, path)
    A->>S: signBidirectional(request id)
    Note over S: when final on Midnight
    S-->>X: signature
    X->>L: one bundle: ETH to the pay address, and the signed order
    L->>P: the dollars, at the destination
```

If it has not landed because the fee is too low, whoever has the secret has the same payment signed with higher fees: `sendAgain` with the withdrawal's id, **the same secret** and the same nonce. Or **anyone** calls `sendAgain` with a secret of his own, and pays from his own address. Whichever lands first pays, and every other one fails.

| Final when | |
|---|---|
| the person has the dollars | the payment is final on Ethereum |

| Costs | Who pays | |
|---|---|---|
| `withdraw` | the person | 1 Midnight transaction, 3 proofs |
| fee money | anyone | 21,000 gas to send it |
| the signed order | the fee money at the pay address | 101,951 to 119,018 gas |

The answer is not used for anything.

## Going out on Tron

```mermaid
sequenceDiagram
    autonumber
    actor P as Person
    participant X as Anyone
    participant A as Asker
    participant T as Token contract
    participant S as Signers
    participant L as Lockbox on Tron
    P->>A: withdraw(...), giving the token, with a new secret
    A->>T: withdraw
    T->>T: takes the token, records the withdrawal
    T-->>A: order: pay(token, amount, destination, id, path)
    A->>S: signBidirectional(request id)
    Note over S: when final on Midnight
    S-->>X: signature
    X->>L: TRX to the pay address, then the signed order at once
    alt it lands before it expires
        L->>P: the dollars, at the destination
    else it expired
        X->>A: sendAgain(id, own secret, new fields)
        A->>S: signBidirectional(another request id)
        S-->>X: signature
        X->>L: TRX to that pay address, then the signed order
        L->>P: the dollars, at the destination
    end
```

Unlike in mpc-custody, nobody waits for the answer that the first one expired: the lockbox pays an id once, whatever is still signed. Costs outside are not measured.

## The messenger disappears

```mermaid
sequenceDiagram
    autonumber
    actor P as Person
    participant A as Asker
    participant S as Signers
    participant L as Lockbox
    S--xS: the signers stop for good
    alt the deposit is not counted
        P->>L: refund
        L->>P: the tokens
    else it is counted, or its token exists
        P->>A: ask, or withdraw
        A->>S: signBidirectional(request id)
        Note over S: no signature,<br/>no answer, ever
        Note over L: the lockbox obeys<br/>nobody else
    end
```

**Comes back:** every deposit that is not counted, at once. An order for it that is signed already can still land until it ends, within a day, so a depositor who sees the silence does not wait. **Lost:** everything counted, and that is what the bridge holds. The same happens if the signers stop signing for key version 2 ([lib.rs:21-30](https://github.com/sig-net/mpc/blob/bacdc5473790b499ef2ed9f7a217acfaa1e892a1/signet-primitives/src/lib.rs#L21-L30)).

In a long silence that ends, nothing is lost. Deposits can leave during it, and what is counted waits.

**What an application does:** it offers `ask` and `withdraw` only when it has seen a recent answer on that network. A recent signature is not enough ([why](../../architecture.md#7-how-a-bridge-is-deployed-and-paired)): a deposit would be counted and its token would wait. A cheap way to find out is to have the smallest amount counted first.

**What a bridge can be created with** against this: [a rescue that sleeps](contracts.md#option-a-rescue-that-sleeps). It is an option, and not part of the design.

## The messenger's key is stolen

```mermaid
sequenceDiagram
    autonumber
    participant K as Thief with the key
    participant T as Token contract
    participant S as Real signers
    participant L as Lockbox
    par take the money
        K->>L: pay(everything counted, himself), signed for any path
        L->>K: everything counted
    and count what is waiting
        K->>L: take, from each deposit's take address, and pay again
        L->>K: that too, up to the limit each time
    and make false tokens
        K->>T: mint(a false answer)
        T->>K: tokens with nothing behind them
        K->>S: withdraws them like anybody else
        S->>L: pays, if anything is left
    end
```

**Lost:** everything, in minutes. The lockbox checks who signed, and the thief signs as the bridge does. A depositor who refunds before his deposit is taken gets it back. The limit bounds what stands in the lockbox at one moment, not what the thief takes over time. There is no pause, because whoever could pause could also hold the money.

## An answer is late or lost

```mermaid
sequenceDiagram
    autonumber
    participant X as Anyone
    participant A as Asker
    participant T as Token contract
    participant S as Signers
    participant L as Lockbox
    Note over X,L: an order to take a deposit was sent, and no answer comes
    X->>L: read deposits(number)
    alt it is waiting
        Note over X: the order did not<br/>land. Send it again.<br/>If it ended, whoever<br/>has the secret asks<br/>again
    else it is counted
        X->>A: ask(the same deposit, own secret, own fees)
        A->>S: signBidirectional(another request id)
        S-->>X: signature
        X->>L: fee money to the own take address, then the signed order
        L->>L: already counted: answers "true", changes nothing
        S-->>X: answer: executed
        X->>T: mint(this answer)
        T->>T: the deposit's token was not created yet
    end
```

**The cure rests on nothing special in the signers' code:** the second order is a new transaction with a new answer. The run played it, with a stand-in for the signers. A lost answer about a **payment** matters to nobody.

**Cost:** 1 Midnight transaction with 3 proofs, 30,677 gas and 21,000 to send the fee money.

## An answer cannot be given

```mermaid
sequenceDiagram
    autonumber
    participant X as Anyone
    participant T as Token contract
    participant S as Signers
    participant L as Lockbox
    X->>L: a signed order
    alt it worked
        L-->>S: "true", always: one word
        S-->>X: answer: executed. Any word can be read
    else it was refused
        S-->>X: answer: failed
    end
    X->>T: mint, if it was a take that worked
```

The signers never answer for a transaction that worked and whose return does not fit what the request declared ([ops.rs:667-687](https://github.com/sig-net/mpc/blob/bacdc5473790b499ef2ed9f7a217acfaa1e892a1/chain-signatures/node/src/stream/ops.rs#L667-L687), [integration guide](https://github.com/sig-net/midnight-integration/blob/9f7aae02a4d880b6d947bd551c96bf68fac9dbdb/README.md?plain=1#L106)). Here **it cannot happen:** the only contract ever called is the lockbox, whose code never changes and which answers one word or fails. No token is called by an address of the bridge, so what a token returns reaches nobody.

**The one case left protects people:** a bridge that names a lockbox address with no contract. A call there works and returns nothing, so no answer is given, and no token is created.

## A token behaves oddly

```mermaid
sequenceDiagram
    autonumber
    actor P as Person
    participant T as Token contract
    participant L as Lockbox
    alt it takes a cut
        P->>L: deposit 100
        L->>L: 99.8 arrived, and 99.8 is recorded
        T->>P: mint creates 99.8
    else it says "false" and moves nothing
        P->>L: deposit 100
        L--xP: "nothing arrived"
    else it takes more than it was told, or a little less
        P->>L: refund, or a payment is ordered
        L--xP: "another amount left"
        Note over L: it cannot leave<br/>while it does that
    else its issuer lowers the lockbox's balance
        Note over L: payments go on until<br/>only waiting money<br/>is left
        L--xP: "this would use waiting money"
        Note over L: no new deposits,<br/>nothing new counted
        P->>L: refund still works
    end
```

**What an odd token costs, it costs its own holders.** [The whole list](contracts.md#what-an-odd-token-does-to-it). The lockbox needs no list of tokens to be safe, and our proposed values still let in only the named ones. An application still shows only tokens it knows, because anybody can make a token that is called USDC.

## A stranger interferes

```mermaid
sequenceDiagram
    autonumber
    actor P as Person
    participant Z as Stranger
    participant A as Asker
    participant T as Token contract
    participant L as Lockbox
    P->>L: deposit
    Z->>L: refund, or take
    L--xZ: "not the depositor", "not its one-time address"
    Z->>A: ask, with a secret of his own
    Note over Z,L: his order is signed, and fails:<br/>only its cost is lost, and it is his
    P->>A: withdraw
    Z->>A: sendAgain, with a secret of his own
    Note over Z,L: he pays the fee of the person's payment
    Z->>T: ticket, for the person's withdrawal
    T->>P: one ticket. The stranger cannot use it
    Z->>L: deposits and counts money of his own up to the limit
    Note over L: new deposits<br/>go back until<br/>he cashes out
```

**They can help, and they can waste their own money.** What they can do to others:

| | |
|---|---|
| fill the [limit](invariants.md#i8-counted-money-of-a-token-never-exceeds-its-limit) with their own money | nobody else can come in until they leave. An order that is on its way then fails, and its fee is lost. They lose fees and the use of the money |
| have a ticket made for an owner, and ask him for it | only an owner who hands it over [loses by it](states.md#a-ticket) |
| [flood](../shared.md#a-stranger-floods-the-bridge) the asker | everybody waits while they pay |

They can send a signed order that has ended, or whose deposit went back. On Ethereum it fails, costs the fee money at its address one fee, and uses the nonce. The deposit is untouched. Beyond that they cannot burn anybody's fee money, use up a nonce, or stand in front of a payment. **A signed order is public,** so anyone can send it, at a moment its owner no longer wants, but not after its end, at most a day later.

## The page closes, the device is lost

```mermaid
sequenceDiagram
    autonumber
    actor P as Person, on a new device
    participant X as Anyone
    participant A as Asker
    participant T as Token contract
    participant L as Lockbox
    X->>L: read the events and deposits(number)
    alt the deposit is waiting, and its secret is lost
        P->>L: refund, with the outside wallet, and start again
    else it is waiting, and somebody has its secret
        X->>A: ask
    else it is counted
        X->>A: ask, with a secret of their own, if no answer is known
        X->>T: mint
    else a withdrawal was under way
        X->>T: read withdrawals
        X->>L: read paid(id)
        X->>A: sendAgain, if it is not paid
    end
```

**Nothing is lost but fee money.** Before counting, the outside wallet is enough. After it, everything needed is public: the deposit is in the lockbox, for as long as Ethereum or Tron exists, and the withdrawal is in the token contract. No old events are needed, because asking again makes new ones.

If the **outside wallet** is lost as well as the secret while a deposit waits, that deposit is lost. If the **Midnight wallet** is lost, so is everything that belongs to it.

## The outside address refuses the money

```mermaid
sequenceDiagram
    autonumber
    actor P as Person
    participant X as Anyone
    participant A as Asker
    participant T as Token contract
    participant L as Lockbox
    X->>L: the signed payment, to an address the token refuses
    L--xX: "the token refused". Nothing moved
    P->>T: ticket(id)
    T->>P: one ticket
    P->>T: changeAddress(id, another address), giving the ticket
    X->>A: sendAgain(id, own secret)
    X->>L: the new signed payment
    L->>P: the dollars, at the new address
```

**Cost:** one outside fee for the payment that failed; 3 Midnight transactions with 1, 1 and 3 proofs; a new payment. The Midnight wallet is all the person needs.

**A blocked address is not always refused:** [shared.md](../shared.md#an-outside-address-that-an-issuer-has-blocked).

## An issuer freezes the bridge's money

```mermaid
sequenceDiagram
    autonumber
    participant I as Token's issuer
    actor P as Person
    participant X as Anyone
    participant L as Lockbox
    I->>L: freezes the lockbox's address
    P->>L: refund
    L--xP: "the token refused"
    X->>L: a signed payment
    L--xX: "the token refused"
    Note over P,L: both work again only after<br/>the issuer thaws the address
```

**That token is stuck, for everybody,** deposits that wait included, because they are at the same address. Other tokens go on. Withdrawals stay recorded, and `sendAgain` pays them if the issuer ever thaws the address.

While USDT on Ethereum is frozen here, its `transferFrom` still works towards the lockbox ([Tether's published source](https://github.com/tethercoin/USDT/blob/master/TetherToken.sol)), so a person can still deposit into it, and then cannot take it back. Applications look at the lockbox's address before they offer a deposit. Tether can also destroy what it has frozen in USDT on Ethereum ([Tether's published source](https://github.com/tethercoin/USDT/blob/master/TetherToken.sol)): see [a token behaves oddly](#a-token-behaves-oddly).

## Midnight stops accepting old circuits

```mermaid
sequenceDiagram
    autonumber
    actor P as Person
    participant A as Asker
    participant T as Token contract
    participant M as Midnight
    participant L as Lockbox
    M->>M: an upgrade stops accepting proofs of this kind
    P->>L: refund, if it is not counted
    L->>P: the tokens
    P->>A: ask, or withdraw
    M--xP: refused
    P->>T: mint
    M--xP: refused
    Note over A,T: no maintenance authority,<br/>so nobody can install new keys
```

**What is not counted comes back. Everything counted is stuck** ([Midnight docs, contract updatability](https://docs.midnight.network/guides/making-decision-on-contract-updatability)), unless the bridge was created with [the rescue](contracts.md#option-a-rescue-that-sleeps). A payment signed before the change can still be sent.

**The bridge cannot move to new contracts.** The lockbox obeys addresses that come from one asker, and that cannot be changed. **On the day it is announced,** everybody has to withdraw before the last day. How much notice there would be is [M1](../../open-questions.md#for-midnight).

## A fault in the contracts

```mermaid
sequenceDiagram
    autonumber
    participant F as Whoever finds it
    actor P as People
    participant L as Lockbox
    alt somebody honest finds it first
        F->>P: publishes it
        P->>L: refund what waits, withdraw the rest, while that works
        L->>P: the dollars
    else a thief finds it first
        F->>L: uses it
        L->>F: whatever the fault allows, up to everything
    end
    Note over L: nobody can pause,<br/>repair or replace<br/>the contracts
```

**There is no repair,** by design: a key that could repair could also take. What stands in the way is that the contracts are small and would have to be audited, all three of them, in two languages, and that there are [rules to test them against](invariants.md). The limit keeps small what a fault can cost at one moment, so a bridge can start small and be followed by another with a higher limit. That is another bridge, with [another token](../../adr/0006-an-ordinary-public-token.md).

## Money sent to the bridge's own address

```mermaid
sequenceDiagram
    autonumber
    actor P as Person
    participant T as Token contract
    participant L as Lockbox
    P->>L: a plain transfer of tokens, by mistake
    Note over L: no deposit recorded.<br/>The balance is above<br/>the books
    Note over T: nothing to mint
    Note over L: nobody can ask for it
```

**Lost.** An application must never show the lockbox as a place to send to. An exchange sends only plain transfers, so **a person cannot pay in straight from an exchange.** The same mistake towards a one-time address is also a loss. A plain transfer of ETH to the lockbox is refused. On Tron a plain transfer of TRX [reaches it](contracts.md#where-ethereum-and-tron-differ), and is lost.

A deposit into a real lockbox **on the wrong network** cannot happen by a wrong address alone: `deposit` has to find a lockbox there. If somebody runs one at the same address, the order never comes, because it is signed for one chain id on Ethereum and against one network's blocks on Tron, and the depositor refunds.

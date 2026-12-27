# lockbox: flows

One diagram for every deposit and withdrawal path on each network, then one for every failure in the [comparison](../../comparison.md#failure-scenarios). The checks inside each step are in [contracts.md](contracts.md), the bytes in [messages.md](messages.md).

**Deposits and withdrawals**

| | Ethereum | Tron |
|---|---|---|
| Set up the bridge | [the same on both](#deployment) | |
| Deposit | [diagram](#deposit-on-ethereum) | [diagram](#deposit-on-tron) |
| Refund before crediting | [the same on both](#refund-of-a-pending-deposit) | |
| Withdraw | [diagram](#withdrawal-on-ethereum) | [diagram](#withdrawal-on-tron) |

**Failures**

1. [Sig Network permanently unavailable](#sig-network-permanently-unavailable)
2. [Sig Network key compromise](#sig-network-key-compromise)
3. [Attestation late or lost](#attestation-late-or-lost)
4. [Attestation impossible](#attestation-impossible)
5. [Non-standard token behaviour](#non-standard-token-behaviour)
6. [Third-party griefing](#third-party-griefing)
7. [Request flooding](../shared.md#request-flooding): the same in both designs
8. [Interruption or lost device](#interruption-or-lost-device)
9. [Destination address rejects the transfer](#destination-address-rejects-the-transfer)
10. [Issuer freezes the bridge](#issuer-freezes-the-bridge)
11. [Midnight stops accepting old circuits](#midnight-stops-accepting-old-circuits)
12. [Contract vulnerability](#contract-vulnerability)
13. [Direct transfers to bridge addresses](#direct-transfers-to-bridge-addresses)

## How to read the diagrams

[shared.md](../shared.md#diagram-conventions) explains who takes part, what `(...)` stands for, and what a bundle and "final" are. **Gas on Ethereum** is [measured](contracts.md#gas-costs) in a local EVM, with a plain token. A real token costs more. On Tron nothing is measured.

## Deployment

```mermaid
%%{init: {"sequence": {"width": 130, "actorMargin": 24}}}%%
sequenceDiagram
    autonumber
    participant D as Deployer
    participant A as Requester
    participant L as Lockbox
    participant T as Token contract
    participant E as Anyone
    D->>A: deploy, no<br/>maintenance authority
    D->>L: create with the requester's<br/>address, the root key, the limits
    D->>T: deploy with the requester's and the lockbox's address, the root key
    Note over T: the constructor<br/>derives the<br/>response key
    D->>A: pair(token contract)
    D->>E: publishes the source, the values, both nonces, and the lockbox's creating transaction
    E->>E: computes both Midnight<br/>contracts' addresses from them<br/>#160;
    E->>L: compares the creating transaction with the source
    E->>A: read: which token contract
    Note over E: Use the bridge<br/>only if everything<br/>matches
```

**Correct published values are not enough.** Without the [checks](../../architecture.md#verifying-a-bridge-before-use), a bridge that shows them all can still be under its deployer's control.

## Deposit on Ethereum

```mermaid
%%{init: {"sequence": {"width": 130, "actorMargin": 24}}}%%
sequenceDiagram
    autonumber
    actor P as User
    participant X as Anyone
    participant A as Requester
    participant T as Token contract
    participant S as MPC network
    participant L as Lockbox on<br/>Ethereum
    P->>P: generate a secret,<br/>derive its credit path<br/>#160;
    P->>L: approve on the token, then deposit(...), with ETH for the fee
    L->>L: records the deposit,<br/>passes the ETH on<br/>#160;
    Note over L: wait until final
    P->>A: requestCredit(...), with the secret
    A->>T: requestCredit
    T-->>A: order: credit(token, amount,<br/>to, depositId, deadline)
    A->>S: signBidirectional(request id)
    Note over S: when final<br/>on Midnight
    S-->>X: signature
    X->>L: the signed order
    L->>L: the deposit is credited<br/>#160;
    Note over S,L: when final on Ethereum
    S-->>X: attestation: executed
    X->>T: mint(attestation, the same fields)
    T->>P: the bridged token, on Midnight
```

| Outcome | Final when |
|---|---|
| the user can no longer take the funds back | the order is final |
| the user has the bridged token | `mint` is final on Midnight |

| Costs | Who pays | |
|---|---|---|
| `approve` and `deposit` | the user, with the gas funds for the order | 46,347 and 213,369 to 264,702 gas |
| the signed order | the gas funds at the credit address | 51,036 to 68,124 gas |
| `requestCredit` | whoever has the secret | 1 Midnight transaction, 3 proofs |
| `mint` | anyone | 1 Midnight transaction, 1 proof |

- **Send an order as soon as it is signed.** If its deadline passed or its fee was too low, whoever has the secret requests again with a new deadline. Read the nonce again first, and add gas funds if someone sent the old order in the meantime.
- **Waiting before `requestCredit`** is not needed for safety. An order for a deposit that a reorganisation removed fails, and nothing is minted.
- **An application can hold the secret** and do everything after the deposit. It can then do only what the user wanted. If it does nothing, the user refunds.
- **A contract wallet** can put `approve` and `deposit` into one action. It is then the depositor, and the only one who can refund.

## Deposit on Tron

```mermaid
%%{init: {"sequence": {"width": 130, "actorMargin": 24}}}%%
sequenceDiagram
    autonumber
    actor P as User
    participant X as Anyone
    participant A as Requester
    participant T as Token contract
    participant S as MPC network
    participant L as Lockbox on Tron
    P->>P: generate a secret,<br/>derive its credit path<br/>#160;
    P->>L: approve on USDT, then deposit(...), with TRX for the fee
    L->>L: records the deposit,<br/>passes the TRX on<br/>#160;
    Note over L: wait until final
    P->>L: read a recent final block, for the reference
    P->>A: requestCredit(...), with the secret
    A->>T: requestCredit
    T-->>A: order: credit(token, amount,<br/>to, depositId, deadline)
    A->>S: signBidirectional(request id)
    Note over S: when final<br/>on Midnight
    S-->>X: signature
    X->>L: the signed order, before it expires
    L->>L: the deposit is credited<br/>#160;
    Note over S,L: when final on Tron
    S-->>X: attestation: executed
    X->>T: mint(attestation, the same fields)
    T->>P: the bridged token, on Midnight
```

An expired order can no longer be used, and whoever has the secret requests again. Its gas funds are still there, because no one else can use them.

**Costs on Tron** are not measured. We expect the deposit to cost about 20 to 30 TRX: one USDT transfer, about 6.8 to 13.4 TRX ([Dwellir, 3 November 2026](https://www.dwellir.com/blog/tron-energy-usdt-transfers)), an approval, and new records. The signed order comes on top.

## Refund of a pending deposit

```mermaid
sequenceDiagram
    autonumber
    actor P as User
    participant L as Lockbox
    P->>L: refund(depositId, destination)
    L->>L: the deposit is pending, and<br/>the caller is its depositor<br/>#160;
    L->>P: the tokens
    Note over P,L: an order signed for this<br/>deposit can never work now
```

One external transaction, 58,847 gas on Ethereum. No Midnight, no Sig Network, no waiting, and no deadline. The gas funds at the credit address are not returned: only an order can use them.

## Withdrawal on Ethereum

```mermaid
%%{init: {"sequence": {"width": 130, "actorMargin": 24}}}%%
sequenceDiagram
    autonumber
    actor P as User
    participant X as Anyone
    participant A as Requester
    participant T as Token contract
    participant S as MPC network
    participant L as Lockbox on<br/>Ethereum
    P->>P: generate a secret<br/>#160;
    P->>A: withdraw(...), giving the<br/>bridged token, with the secret
    A->>T: withdraw
    T->>T: takes the bridged token,<br/>records the withdrawal<br/>#160;
    T-->>A: order: pay(token, amount,<br/>destination, id, path)
    A->>S: signBidirectional(request id)
    Note over S: when final<br/>on Midnight
    S-->>X: signature
    X->>L: one bundle: ETH to the pay address, and the signed order
    L->>P: the funds, at the destination address
```

If the payment has not landed because its fee is too low, whoever has the secret can have the same payment signed with higher fees: `resubmitWithdrawal` with the withdrawal's id, **the same secret** and the same nonce. Alternatively, **anyone** can call `resubmitWithdrawal` with their own secret, and pay from their own one-time address. Whichever lands first pays, and every other one fails.

| Outcome | Final when |
|---|---|
| the user has the funds | the payment is final on Ethereum |

| Costs | Who pays | |
|---|---|---|
| `withdraw` | the user | 1 Midnight transaction, 3 proofs |
| gas funds | anyone | 21,000 gas to send it |
| the signed order | the gas funds at the pay address | 101,951 to 119,018 gas |

A withdrawal does not use the attestation.

## Withdrawal on Tron

```mermaid
%%{init: {"sequence": {"width": 130, "actorMargin": 24}}}%%
sequenceDiagram
    autonumber
    actor P as User
    participant X as Anyone
    participant A as Requester
    participant T as Token contract
    participant S as MPC network
    participant L as Lockbox on Tron
    P->>A: withdraw(...), giving the<br/>bridged token, with a new secret
    A->>T: withdraw
    T->>T: takes the bridged token,<br/>records the withdrawal<br/>#160;
    T-->>A: order: pay(token, amount,<br/>destination, id, path)
    A->>S: signBidirectional(request id)
    Note over S: when final<br/>on Midnight
    S-->>X: signature
    X->>L: TRX to the pay address, then the signed order at once
    alt it lands before it expires
        L->>P: the funds, at the destination address
    else it expired
        X->>A: resubmitWithdrawal(id,<br/>own secret, new fields)
        A->>S: signBidirectional(another request id)
        S-->>X: signature
        X->>L: TRX to that pay address, then the signed order
        L->>P: the funds, at the destination address
    end
```

Unlike in mpc-custody, no one waits for an attestation that the first order expired: the lockbox pays an id once, whatever other orders are still signed. Costs on Tron are not measured.

## Sig Network permanently unavailable

```mermaid
%%{init: {"sequence": {"width": 130, "actorMargin": 24}}}%%
sequenceDiagram
    autonumber
    actor P as User
    participant A as Requester
    participant S as MPC network
    participant L as Lockbox
    S--xS: the MPC network<br/>stops permanently<br/>#160;
    alt the deposit is not credited
        P->>L: refund
        L->>P: the tokens
    else it is credited, or its token is minted
        P->>A: requestCredit, or withdraw
        A->>S: signBidirectional(request id)
        Note over S: no signature, no<br/>attestation, ever
        Note over L: the lockbox obeys<br/>no one else
    end
```

**Comes back:** every deposit that is not credited, at once. An order for it that is already signed can still land until its deadline, at most a day away. So a depositor who sees that Sig Network has stopped should refund at once: if the order lands first, the deposit is credited and can no longer be refunded. **Lost:** everything credited, which is what the bridge holds. The same happens if Sig Network stops signing for key version 2 ([lib.rs:21-30](https://github.com/sig-net/mpc/blob/bacdc5473790b499ef2ed9f7a217acfaa1e892a1/signet-primitives/src/lib.rs#L21-L30)).

After a long outage that ends, nothing is lost. Pending deposits can be refunded during it, and credited funds wait.

**What an application does:** it offers `requestCredit` and `withdraw` only when it has seen a recent attestation on that network. A recent signature is not enough ([why](../../architecture.md#7-deployment-and-verification)): a deposit would be credited, and the minting of its token would have to wait. A cheap way to check is to have the smallest amount credited first.

**Protection a bridge can be created with:** [inactivity recovery](contracts.md#option-inactivity-recovery). It is an option, and not part of the design.

## Sig Network key compromise

```mermaid
%%{init: {"sequence": {"width": 130, "actorMargin": 24}}}%%
sequenceDiagram
    autonumber
    participant K as Attacker<br/>with the key
    participant T as Token contract
    participant S as Real MPC network
    participant L as Lockbox
    par take the funds
        K->>L: pay(everything credited, to the attacker), signed for any path
        L->>K: everything credited
    and credit what is pending
        K->>L: credit, from each deposit's credit address, and pay again
        L->>K: that too, up to the limit each time
    and mint unbacked tokens
        K->>T: mint(a false attestation)
        T->>K: tokens with nothing<br/>behind them
        K->>T: withdraw, like anyone else
        S->>L: pays, if anything is left
    end
```

**Lost:** everything, in minutes. The lockbox checks who signed, and the attacker signs as the bridge does. A depositor who refunds before the attacker credits the deposit gets it back. The limit bounds what is in the lockbox at one moment, not what the attacker takes over time. There is no pause, because whoever could pause could also hold the funds.

## Attestation late or lost

```mermaid
%%{init: {"sequence": {"width": 130, "actorMargin": 24}}}%%
sequenceDiagram
    autonumber
    participant X as Anyone
    participant A as Requester
    participant T as Token contract
    participant S as MPC network
    participant L as Lockbox
    Note over X,L: an order to credit a deposit was sent, and no attestation arrives
    X->>L: read deposits(depositId)
    alt it is pending
        Note over X: the order did<br/>not land. Send<br/>it again. If<br/>its deadline<br/>passed, whoever<br/>has the secret<br/>requests again
    else it is credited
        X->>A: requestCredit(the same<br/>deposit, own secret, own fees)
        A->>S: signBidirectional(another request id)
        S-->>X: signature
        X->>L: gas funds to their own credit address, then the signed order
        L->>L: already credited: returns<br/>true, changes nothing<br/>#160;
        S-->>X: attestation: executed
        X->>T: mint(this attestation)
        T->>T: nothing was minted<br/>for this deposit yet<br/>#160;
    end
```

**The recovery procedure for a lost attestation needs nothing special from Sig Network's code:** the second order is a new transaction with a new attestation. The tests cover it, with a mock Signer. A lost attestation for a **payment** has no effect.

**Cost:** 1 Midnight transaction with 3 proofs, 30,655 gas, and 21,000 gas to send the gas funds.

## Attestation impossible

```mermaid
%%{init: {"sequence": {"width": 130, "actorMargin": 24}}}%%
sequenceDiagram
    autonumber
    participant X as Anyone
    participant T as Token contract
    participant S as MPC network
    participant L as Lockbox
    X->>L: a signed order
    alt it succeeded
        L-->>S: returns true, always: one word
        S-->>X: attestation: executed. Any word can be read
    else it reverted
        S-->>X: attestation: failed
    end
    X->>T: mint, if it was a<br/>credit that succeeded
```

Sig Network gives no attestation for a transaction that succeeded and whose return data does not fit what the request declared ([ops.rs:667-687](https://github.com/sig-net/mpc/blob/bacdc5473790b499ef2ed9f7a217acfaa1e892a1/chain-signatures/node/src/stream/ops.rs#L667-L687), [integration guide](https://github.com/sig-net/midnight-integration/blob/9f7aae02a4d880b6d947bd551c96bf68fac9dbdb/README.md?plain=1#L106)). Here **this cannot happen:** the only contract ever called is the lockbox, whose code never changes, and which returns one word or reverts. No address of the bridge calls a token, so what a token returns reaches no one.

**The one remaining case protects users:** a bridge that names a lockbox address with no contract. A call there succeeds and returns nothing, so no attestation is given, and nothing is minted.

## Non-standard token behaviour

```mermaid
sequenceDiagram
    autonumber
    actor P as User
    participant T as Token contract
    participant L as Lockbox
    alt it takes a transfer fee
        P->>L: deposit 100
        L->>L: 99.8 arrived, and<br/>99.8 is recorded<br/>#160;
        T->>P: mints 99.8
    else it returns "false" and moves nothing
        P->>L: deposit 100
        L--xP: "no tokens received"
    else it moves more or less than ordered
        P->>L: refund, or a payment is ordered
        L--xP: "transfer amount mismatch"
        Note over L: the funds cannot<br/>leave while the<br/>token does that
    else its issuer lowers the lockbox's balance
        Note over L: payments go on<br/>until only pending<br/>funds are left
        L--xP: "would use pending funds"
        Note over L: no new deposits,<br/>nothing new credited
        P->>L: refund still works
    end
```

**The cost of a non-standard token falls on its own holders.** See [the whole list](contracts.md#non-standard-tokens). The lockbox needs no list of tokens to be safe, and our proposed values still let in only the named ones. An application still shows only tokens it knows, because anyone can make a token that is called USDC.

## Third-party griefing

```mermaid
%%{init: {"sequence": {"width": 130, "actorMargin": 24}}}%%
sequenceDiagram
    autonumber
    actor P as User
    participant Z as Third party
    participant A as Requester
    participant T as Token contract
    participant L as Lockbox
    P->>L: deposit
    Z->>L: refund, or credit
    L--xZ: "caller is not the depositor", "caller is not the credit address"
    Z->>A: requestCredit, with<br/>their own secret
    Note over Z,L: their order is signed, and fails: only its cost is lost, and they pay it
    P->>A: withdraw
    Z->>A: resubmitWithdrawal,<br/>with their own secret
    Note over Z,L: they pay the fee of the user's payment
    Z->>T: issueTicket, for the user's withdrawal
    T->>P: one ticket. The third party cannot use it
    Z->>L: deposits, and has own funds credited up to the limit
    Note over L: new deposits are<br/>refunded until<br/>they withdraw
```

**A third party cannot take funds.** What they can do to others:

| | |
|---|---|
| fill the [limit](invariants.md#i8-the-credited-balance-of-a-token-never-exceeds-its-limit) with their own funds | no one else's deposit can be credited until they withdraw. An order that is on its way then fails, and its fee is lost. They lose fees and the use of the funds |
| have a ticket made for an owner, and ask the owner for it | only an owner who hands it over [loses by it](states.md#ticket) |
| [flood](../shared.md#request-flooding) the requester | everybody waits while the attacker pays |

A third party can send a signed order whose deadline has passed, or whose deposit was refunded. On Ethereum it fails, costs the gas funds at its address one fee, and uses the nonce. The deposit is untouched. Beyond that, no third party can burn anyone's gas funds, use up a nonce, or get in the way of a payment. **A signed order is public,** so anyone can send it, at a moment its owner no longer wants, but not after its deadline, at most a day later.

## Interruption or lost device

```mermaid
%%{init: {"sequence": {"width": 130, "actorMargin": 24}}}%%
sequenceDiagram
    autonumber
    actor P as User, new device
    participant X as Anyone
    participant A as Requester
    participant T as Token contract
    participant L as Lockbox
    X->>L: read the events and deposits(depositId)
    alt the deposit is pending, and its secret is lost
        P->>L: refund, with the external wallet, and start again
    else it is pending, and someone has its secret
        X->>A: requestCredit
    else it is credited
        X->>A: requestCredit, with<br/>their own secret, if no<br/>attestation is known
        X->>T: mint
    else a withdrawal was under way
        X->>T: read withdrawals
        X->>L: read withdrawalPaid(id)
        X->>A: resubmitWithdrawal,<br/>if it is not paid
    end
```

**Nothing is lost but gas funds.** Before crediting, the external wallet is enough. After it, everything needed is public: the deposit is in the lockbox, for as long as Ethereum or Tron exists, and the withdrawal is in the token contract. No old events are needed, because requesting again makes new ones.

If the **external wallet** is lost as well as the secret while a deposit is pending, that deposit is lost. If the **Midnight wallet** is lost, so is everything that belongs to it.

## Destination address rejects the transfer

```mermaid
%%{init: {"sequence": {"width": 130, "actorMargin": 24}}}%%
sequenceDiagram
    autonumber
    actor P as User
    participant X as Anyone
    participant A as Requester
    participant T as Token contract
    participant L as Lockbox
    X->>L: the signed payment, to an address the token rejects
    L--xX: "token call failed". Nothing moved
    P->>T: issueTicket(id)
    T->>P: one ticket
    P->>T: changeDestination(id, another address), giving the ticket
    X->>A: resubmitWithdrawal(id,<br/>own secret)
    X->>L: the new signed payment
    L->>P: the funds, at the new address
```

**Cost:** one external fee for the payment that failed; 3 Midnight transactions with 1, 1 and 3 proofs; a new payment. The Midnight wallet is all the user needs.

**A transfer to a blocked address does not always fail:** see [shared.md](../shared.md#destination-addresses-blocked-by-an-issuer).

## Issuer freezes the bridge

```mermaid
%%{init: {"sequence": {"width": 130, "actorMargin": 24}}}%%
sequenceDiagram
    autonumber
    participant I as Issuer
    actor P as User
    participant X as Anyone
    participant L as Lockbox
    I->>L: freezes the lockbox's address
    P->>L: refund
    L--xP: "token call failed"
    X->>L: a signed payment
    L--xX: "token call failed"
    Note over P,L: both work again only after the<br/>issuer unfreezes the address
```

**That token is locked for everybody,** pending deposits included, because they are at the same address. Other tokens go on working. Withdrawals stay recorded, and `resubmitWithdrawal` pays them if the issuer ever unfreezes the address.

While the lockbox is frozen for USDT on Ethereum, `transferFrom` still works towards it ([Tether's published source](https://github.com/tethercoin/USDT/blob/master/TetherToken.sol)), so a user can still deposit into it, and then cannot take the deposit back. Applications check the lockbox's address before they offer a deposit. Tether can also destroy what it has frozen in USDT on Ethereum ([Tether's published source](https://github.com/tethercoin/USDT/blob/master/TetherToken.sol)): see [non-standard token behaviour](#non-standard-token-behaviour).

## Midnight stops accepting old circuits

```mermaid
%%{init: {"sequence": {"width": 130, "actorMargin": 24}}}%%
sequenceDiagram
    autonumber
    actor P as User
    participant A as Requester
    participant T as Token contract
    participant M as Midnight
    participant L as Lockbox
    M->>M: an upgrade stops accepting<br/>proofs of this kind<br/>#160;
    P->>L: refund, if it is not credited
    L->>P: the tokens
    P->>A: requestCredit, or withdraw
    M--xP: rejected
    P->>T: mint
    M--xP: rejected
    Note over A,T: no maintenance<br/>authority, so no one<br/>can install new keys
```

**What is not credited can be refunded. Everything credited is locked** ([Midnight docs, contract updatability](https://docs.midnight.network/guides/making-decision-on-contract-updatability)), unless the bridge was created with [inactivity recovery](contracts.md#option-inactivity-recovery). A payment signed before the change can still be sent.

**The bridge cannot move to new contracts.** The lockbox obeys addresses that come from one requester, and that cannot be changed. **If such a change is announced,** everybody has to withdraw before it takes effect. How much notice there would be is [M1](../../open-questions.md#for-midnight).

## Contract vulnerability

```mermaid
sequenceDiagram
    autonumber
    participant F as Finder
    actor P as Users
    participant L as Lockbox
    alt someone honest finds it first
        F->>P: publishes it
        P->>L: refund what is<br/>pending, withdraw the<br/>rest, while that works
        L->>P: the funds
    else an attacker finds it first
        F->>L: uses it
        L->>F: whatever the fault allows, up to everything
    end
    Note over L: no one can pause,<br/>repair or replace<br/>the contracts
```

**There is no repair,** by design: a key that could repair could also take. The protection is that the contracts are small and would have to be audited, all three of them, in two languages, and that there are [invariants to test them against](invariants.md). The limit keeps small what a fault can cost at one moment, so a bridge can start small and be followed by another with a higher limit. That is another bridge, with [another token](../../adr/0006-an-ordinary-public-token.md).

## Direct transfers to bridge addresses

```mermaid
sequenceDiagram
    autonumber
    actor P as User
    participant T as Token contract
    participant L as Lockbox
    P->>L: a plain transfer of tokens, by mistake
    Note over L: no deposit is<br/>recorded. The<br/>balance exceeds<br/>the accounting
    Note over T: nothing to mint
    Note over L: no one can claim it
```

**Lost.** An application must never show the lockbox as an address to send to. An exchange sends only plain transfers, so **a user cannot deposit directly from an exchange.** The same mistake towards a one-time address is also a loss. A plain transfer of ETH to the lockbox reverts. On Tron a plain transfer of TRX [reaches it](contracts.md#differences-between-ethereum-and-tron), and is lost.

A deposit into a real lockbox **on the wrong network** cannot happen through a wrong address alone: `deposit` has to find a lockbox there. If someone runs one at the same address, the order never comes, because it is signed for one chain id on Ethereum and against one network's blocks on Tron, and the depositor refunds.

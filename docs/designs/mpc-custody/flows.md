# mpc-custody: flows

One diagram for every deposit and withdrawal path on each network, then one for every failure in the [comparison](../../comparison.md#failure-scenarios). The checks inside each step are in [contracts.md](contracts.md), the bytes in [messages.md](messages.md).

**Deposits and withdrawals**

| | Ethereum | Tron |
|---|---|---|
| Set up the bridge | [the same on both](#deployment) | |
| Deposit | [diagram](#deposit-on-ethereum) | [diagram](#deposit-on-tron) |
| Reclaim before crediting | [diagram](#reclaiming-a-pending-deposit-on-ethereum) | [diagram](#reclaiming-a-pending-deposit-on-tron) |
| Open a payout address, once for each token | [diagram](#opening-a-payout-address-on-ethereum) | [diagram](#opening-a-payout-address-on-tron) |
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

Who takes part, what `(...)` stands for, and what a bundle and "final" are: [shared.md](../shared.md#diagram-conventions).

- **Fees on the external chain** are typical figures for USDC and USDT, not measured, except where a source is named. With the plain token that OpenZeppelin publishes, the same steps take less, measured on [a local EVM](../../../experiments/mpc-custody-contracts/README.md): a transfer 34,460 gas, or 51,560 to an address that holds none of the token; opening a payout address 46,671; a payment 37,270 or 54,370; and 21,000 to send gas funds. So a deposit takes about 107,000 in all, and a withdrawal 58,000 to 75,000.

## Deployment

```mermaid
%%{init: {"sequence": {"width": 130, "actorMargin": 24}}}%%
sequenceDiagram
    autonumber
    participant D as Deployer
    participant A as Requester
    participant T as Token contract
    participant E as Anyone
    D->>A: deploy, no<br/>maintenance authority
    D->>T: deploy with the requester's address and the values
    Note over T: the constructor<br/>derives the<br/>response key and<br/>the main address
    D->>A: pair(token contract)
    D->>E: publishes the source, these values and both nonces
    E->>E: computes both contracts'<br/>addresses from them<br/>#160;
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
    participant E as Ethereum
    P->>E: transfer tokens to the user's deposit address
    Note over E: wait until final
    X->>A: requestCredit(...)
    A->>T: requestCredit
    T-->>A: order: transfer(main<br/>address, amount)
    A->>S: signBidirectional(request id)
    Note over S: when final<br/>on Midnight
    S-->>X: signature
    X->>E: one bundle: ETH for gas, and the signed transfer
    E->>E: tokens move to<br/>the main address<br/>#160;
    Note over S,E: when final on Ethereum
    S-->>X: attestation: executed
    X->>T: mint(attestation, the same fields)
    T->>P: the bridged token, on Midnight
```

| Outcome | Final when |
|---|---|
| the deposit can no longer be reclaimed with `reclaimDeposit` | the transfer to the main address is final |
| the user has the bridged token | `mint` is final on Midnight |

| Costs | Who pays | |
|---|---|---|
| the user's transfer | the user, or the exchange | about 50,000 to 65,000 gas |
| the gas funds and the signed transfer | anyone | about 85,000 gas |
| `requestCredit` | anyone | 1 Midnight transaction, 3 proofs |
| `mint` | anyone | 1 Midnight transaction, 1 proof |

If it stops before step 8 lands, the owner can [reclaim the deposit](#reclaiming-a-pending-deposit-on-ethereum). After that, anyone can complete it at any time.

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
    participant R as Tron
    P->>R: transfer USDT to the user's deposit address
    Note over R: wait until final
    X->>R: read a recent final block, for the reference
    X->>A: requestCredit(...)
    A->>T: requestCredit
    T-->>A: order: transfer(main<br/>address, amount)
    A->>S: signBidirectional(request id)
    Note over S: when final<br/>on Midnight
    S-->>X: signature
    X->>R: TRX to the deposit address, then the signed transfer at once
    R->>R: USDT moves to the main address<br/>#160;
    Note over S,R: when final on Tron
    S-->>X: attestation: executed
    X->>T: mint(attestation, the same fields)
    T->>P: the bridged token, on Midnight
```

Unlike on Ethereum, the signed transfer expires. It must land before its expiration, which whoever makes the request chooses: an hour in our example, and 24 hours at most ([Manager.java:850-863](https://github.com/tronprotocol/java-tron/blob/d0c6f76fc811345e82d0567b61f4528156345ab5/framework/src/main/java/org/tron/core/db/Manager.java#L850-L863)). If it does not, it can never land, and someone requests the credit again.

| Costs | Who pays | |
|---|---|---|
| the user's transfer | the user, or the exchange | about 6.8 TRX, or 13.4 if the address holds no USDT yet ([Dwellir, 3 November 2026](https://www.dwellir.com/blog/tron-energy-usdt-transfers)) |
| the signed transfer | anyone, as TRX at the deposit address | the same |
| `requestCredit`, `mint` | anyone | as on Ethereum |

## Reclaiming a pending deposit on Ethereum

```mermaid
%%{init: {"sequence": {"width": 130, "actorMargin": 24}}}%%
sequenceDiagram
    autonumber
    actor P as User
    participant A as Requester
    participant T as Token contract
    participant S as MPC network
    participant E as Ethereum
    P->>T: issueTicket(user, index, destination, deadline)
    T->>P: one ticket
    P->>A: reclaimDeposit(...),<br/>giving the ticket
    A->>T: reclaimDeposit
    T->>T: takes the ticket in<br/>#160;
    T-->>A: order: transfer(destination,<br/>amount)
    A->>S: signBidirectional(request id)
    Note over S: when final<br/>on Midnight
    S-->>P: signature
    P->>E: one bundle: ETH for gas, and the signed transfer
    E->>P: the tokens, at the destination
```

Nothing on Midnight waits for an attestation, so a token that returns something unexpected does no harm here. If the transfer does not land, the user issues another ticket. The signed one stays valid until its nonce is used, and can only ever go to the destination the user chose.

| Costs | Who pays | |
|---|---|---|
| `issueTicket`, `reclaimDeposit` | the user | 2 Midnight transactions, 1 and 3 proofs |
| on Ethereum | the user | about 85,000 gas |

## Reclaiming a pending deposit on Tron

```mermaid
%%{init: {"sequence": {"width": 130, "actorMargin": 24}}}%%
sequenceDiagram
    autonumber
    actor P as User
    participant A as Requester
    participant T as Token contract
    participant S as MPC network
    participant R as Tron
    P->>T: issueTicket(user, index, destination, deadline)
    T->>P: one ticket
    P->>A: reclaimDeposit(...),<br/>giving the ticket
    A->>T: reclaimDeposit
    T-->>A: order: transfer(destination,<br/>amount)
    A->>S: signBidirectional(request id)
    Note over S: when final<br/>on Midnight
    S-->>P: signature
    P->>R: TRX to the deposit address, then the signed transfer at once
    R->>P: the tokens, at the destination
```

If it expires, it can never land, and the user issues another ticket. On Tron it costs one transfer, about 6.8 to 13.4 TRX. TRX that is left over cannot be recovered: no order of the bridge sends any, and Sig Network cannot sign a plain TRX transfer ([tx.rs:118-122](https://github.com/sig-net/mpc/blob/bacdc5473790b499ef2ed9f7a217acfaa1e892a1/chain-signatures/tron-wire/src/tx.rs#L118-L122)).

## Opening a payout address on Ethereum

Once for each payout address and token, before the first withdrawal.

```mermaid
%%{init: {"sequence": {"width": 130, "actorMargin": 24}}}%%
sequenceDiagram
    autonumber
    actor P as User
    participant A as Requester
    participant T as Token contract
    participant S as MPC network
    participant E as Ethereum
    P->>P: generate a secret, keep<br/>it, compute its commitment<br/>#160;
    P->>E: read the main address's next nonce
    P->>A: openPayoutAddress(...)
    A->>T: openPayoutAddress
    T->>T: derives the payout address<br/>#160;
    T-->>A: order: approve(payout<br/>address, no limit)
    A->>S: signBidirectional(request id)
    Note over S: when final<br/>on Midnight
    S-->>P: signature
    P->>E: one bundle: ETH to the main address, and the signed approval
    P->>E: read: the payout address may spend
```

Everybody who opens a payout address shares the main address's nonces. If someone else's approval lands first, the user requests again with the next one. No attestation is needed: the user reads the allowance. USDT on Ethereum does not allow changing an approval that is not zero to another that is not zero ([Etherscan, verified source](https://etherscan.io/token/0xdac17f958d2ee523a2206206994597c13d831ec7#code)), so a second approval costs gas and changes nothing.

Costs: 1 Midnight transaction with 3 proofs, and about 70,000 gas, both paid by whoever opens it.

## Opening a payout address on Tron

```mermaid
%%{init: {"sequence": {"width": 130, "actorMargin": 24}}}%%
sequenceDiagram
    autonumber
    actor P as User
    participant A as Requester
    participant T as Token contract
    participant S as MPC network
    participant R as Tron
    P->>P: generate a secret, keep<br/>it, compute its commitment<br/>#160;
    P->>A: openPayoutAddress(...)
    A->>T: openPayoutAddress
    T-->>A: order: approve(payout<br/>address, no limit)
    A->>S: signBidirectional(request id)
    Note over S: when final<br/>on Midnight
    S-->>P: signature
    P->>R: TRX to the main address, then the signed approval at once
    P->>R: read: the payout address may spend
```

There is no nonce queue here. But gas funds at the main address can be used up by anyone, by opening payout addresses of their own. The cost of an approval on Tron has not been estimated.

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
    participant E as Ethereum
    P->>E: read: the payout address may spend this token
    P->>A: withdraw(...), giving the bridged token
    A->>T: withdraw
    T->>T: receives the token,<br/>records the withdrawal<br/>#160;
    T-->>A: order: transferFrom(main<br/>address, destination, amount)
    A->>S: signBidirectional(request id)
    Note over S: when final<br/>on Midnight
    S-->>X: signature
    X->>E: one bundle: ETH to the payout address, and the signed payment
    E->>P: the funds, at the destination
    Note over S,E: when final on Ethereum
    S-->>X: attestation: executed
    opt clean-up
        X->>T: settleWithdrawal(attestation,<br/>first request, the same fees)
        T->>T: removes the record<br/>#160;
    end
```

If the payment has not landed because the fee is too low, anyone calls `resubmitWithdrawal` with higher fees: the same payment, the same nonce, another signature. Whichever lands first uses the nonce, and the others can never land.

| Outcome | Final when |
|---|---|
| the user has the funds | the payment is final on Ethereum |
| the token could still be minted back | never after that: the attestation can only be `executed` |

| Costs | Who pays | |
|---|---|---|
| `withdraw` | the user | 1 Midnight transaction, 3 proofs |
| the gas funds and the payment | anyone | about 90,000 gas |
| `settleWithdrawal` | anyone, if at all | 1 Midnight transaction, 1 proof |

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
    participant R as Tron
    P->>A: withdraw(...), giving the bridged token
    A->>T: withdraw
    T->>T: receives the token,<br/>records the withdrawal<br/>#160;
    T-->>A: order: transferFrom(main<br/>address, destination, amount)
    A->>S: signBidirectional(request id)
    Note over S: when final<br/>on Midnight
    S-->>X: signature
    X->>R: TRX to the payout address, then the signed payment at once
    alt it lands before it expires
        R->>P: the funds, at the destination
        S-->>X: attestation: executed
        opt clean-up
            X->>T: settleWithdrawal(attestation, first request)
        end
    else no one sent it in time
        S-->>X: attestation: unviable, once every block it could be in was read
        X->>T: settleWithdrawal(attestation, first request)
        T->>P: the token again, at the refund address
    end
```

There is one signed payment and never a second. To try again, the user waits for the token and withdraws again. If Sig Network was never notified, or lost the request, `resubmitWithdrawal` announces the same request once more, also after the expiration, but it has to be soon: see [`resubmitWithdrawal`](contracts.md#resubmitwithdrawal-tron).

Costs: as on Ethereum on the Midnight side. The payment on Tron has not been estimated; it moves the same token once, and an allowance is also read and written.

## Sig Network permanently unavailable

```mermaid
%%{init: {"sequence": {"width": 130, "actorMargin": 24}}}%%
sequenceDiagram
    autonumber
    actor P as User
    participant A as Requester
    participant S as MPC network
    participant E as External chain
    S--xS: the network stops permanently<br/>#160;
    P->>E: goes on sending tokens to the deposit address
    P->>A: requestCredit, or<br/>reclaimDeposit, or withdraw
    A->>S: signBidirectional(request id)
    Note over S: no signature and<br/>no attestation,<br/>permanently
    Note over E: everything at<br/>every address<br/>of the bridge<br/>stays there
    Note over P: the token on<br/>Midnight can still<br/>be moved, and is<br/>never paid out
```

**Lost:** everything, credited or not, and what users send until someone notices. It cannot be distinguished from a long outage, during which everything waits and nothing is lost. The same happens if Sig Network stops signing for key version 2 ([lib.rs:21-30](https://github.com/sig-net/mpc/blob/bacdc5473790b499ef2ed9f7a217acfaa1e892a1/signet-primitives/src/lib.rs#L21-L30)).

**What an application does:** it shows no deposit address when it has seen no recent attestation on that network. A recent signature is not enough: [why](../../architecture.md#7-deployment-and-verification).

## Sig Network key compromise

```mermaid
%%{init: {"sequence": {"width": 130, "actorMargin": 24}}}%%
sequenceDiagram
    autonumber
    participant K as Attacker<br/>with the key
    participant T as Token contract
    participant S as MPC network
    participant E as External chain
    par take the funds
        K->>E: signs from the main address and every deposit address
        E->>K: everything
    and mint unbacked tokens
        K->>K: signs "executed" for a<br/>transfer that never happened<br/>#160;
        K->>T: mint(false attestation)
        T->>K: tokens with nothing<br/>behind them
        K->>T: withdraw, like any user
        S->>E: pays, if anything is left
    end
```

**Lost:** all funds on the external chain. No contract of this design can see the difference, on either network. There is no pause, because whoever could pause could also hold the funds.

## Attestation late or lost

```mermaid
%%{init: {"sequence": {"width": 130, "actorMargin": 24}}}%%
sequenceDiagram
    autonumber
    participant X as Anyone
    participant A as Requester
    participant S as MPC network
    participant E as External chain
    Note over X,E: a transfer was signed and sent, and no attestation comes
    X->>E: look: did it land?
    alt it has not landed
        X->>E: send gas funds and the signed transfer again
    else it landed on Tron
        X->>A: the same request again:<br/>requestCredit with the same<br/>fields, or resubmitWithdrawal
        A->>S: signBidirectional(the same id)
        Note over S: the transaction id<br/>does not depend on<br/>the signature
        S-->>X: attestation
    else it landed on Ethereum
        X->>A: the same request<br/>again, with the fees<br/>of the one that landed
        A->>S: signBidirectional(the same id)
        S-->>X: a new signature, whose transaction can never land
        X->>S: post the original signature to the Responder
        S->>E: finds the transaction<br/>that landed
        S-->>X: attestation
    end
    X->>X: go on with mint or<br/>settleWithdrawal<br/>#160;
```

**Neither case has been run.** On Tron the transaction id is the same whoever signs, so Sig Network's code should find what landed. On Ethereum it is harder. A new signature gives a new transaction hash, and only the old one leads to what landed. Sig Network's code keeps a second signature for a waiting request and watches its transaction too ([request.rs:692-730](https://github.com/sig-net/mpc/blob/bacdc5473790b499ef2ed9f7a217acfaa1e892a1/chain-signatures/node/src/backlog/request.rs#L692-L730), [mod.rs:1046-1072](https://github.com/sig-net/mpc/blob/bacdc5473790b499ef2ed9f7a217acfaa1e892a1/chain-signatures/node/src/backlog/mod.rs#L1046-L1072)). We have read this and not run it: [N5](../../open-questions.md#for-sig-network). If it is wrong, a deposit whose attestation was lost after landing stays locked, and so does a withdrawal that failed.

**It must be exactly the request that landed.** A request with other fees gets another id, whose nonce is already used, and Sig Network waits permanently on it ([execution_watcher.rs:159-168](https://github.com/sig-net/mpc/blob/bacdc5473790b499ef2ed9f7a217acfaa1e892a1/chain-signatures/chain-ethereum/src/execution_watcher.rs#L159-L168)).

**Cost:** 1 Midnight transaction with 3 proofs, and on Ethereum one more to the Responder.

## Attestation impossible

```mermaid
%%{init: {"sequence": {"width": 130, "actorMargin": 24}}}%%
sequenceDiagram
    autonumber
    participant X as Anyone
    participant T as Token contract
    participant S as MPC network
    participant E as External chain
    E-->>S: a transfer succeeded<br/>and returned something
    alt a supported token
        Note over S: declared as one<br/>uint256, or as<br/>nothing for USDT<br/>on Ethereum
        S-->>X: attestation: executed. Any word can be read
        X->>T: mint, or settleWithdrawal
    else an unsupported token, in reclaimDeposit
        Note over S: the return does<br/>not fit "nothing"
        S--xX: no attestation, and none is needed
    end
```

Sig Network never attests a transaction that succeeded and whose return does not fit what the request declared ([ops.rs:667-687](https://github.com/sig-net/mpc/blob/bacdc5473790b499ef2ed9f7a217acfaa1e892a1/chain-signatures/node/src/stream/ops.rs#L667-L687), [integration guide](https://github.com/sig-net/midnight-integration/blob/9f7aae02a4d880b6d947bd551c96bf68fac9dbdb/README.md?plain=1#L106)). So a request declares something that always fits. **It would happen** to a supported token that changed from returning a word to returning nothing, or the other way round. Then deposits of that token that were already moved could not be minted. The bridge's token list cannot be changed ([N4](../../open-questions.md#for-sig-network)).

## Non-standard token behaviour

```mermaid
%%{init: {"sequence": {"width": 130, "actorMargin": 24}}}%%
sequenceDiagram
    autonumber
    actor P as User
    participant A as Requester
    participant T as Token contract
    participant E as External chain
    alt it is not supported
        P->>E: sends it to the deposit address
        P->>A: requestCredit
        T--xA: "unsupported token"
        P->>T: issueTicket
        P->>A: reclaimDeposit
        E->>P: the token, back
    else it is supported and begins to take a transfer fee
        P->>E: 100 arrive at the deposit address
        P->>A: requestCredit(100)
        E->>E: 99.8 arrive at<br/>the main address<br/>#160;
        T->>P: 100 minted
        Note over T,E: the bridge is short by<br/>0.2, and nothing on<br/>Midnight can see it
    else it is supported and reports failure as "false"
        P->>E: a signed transfer that moves nothing and does not revert
        T->>P: tokens minted with no backing
        Note over T: so such a token<br/>must never be<br/>supported
    end
```

**The first case** costs one reclaim. **The second** makes the last users to withdraw bear the shortfall, unless someone pays the difference to the main address. Anyone can watch for it: M >= T + U + W in [the invariants](invariants.md#funds). **The third** is prevented only by the token list: [A4](../../open-questions.md#for-anyone). **If a token's issuer pauses it for everybody,** as USDT and USDC allow, every transfer fails: nothing is minted, a withdrawn token is minted back, and users try again later.

## Third-party griefing

Third parties can cost a user fees and time. They cannot take tokens. But `requestCredit` is open to everybody, so **whenever a credited deposit is worse off than a pending one, anyone can make it credited:**

| When | What it does to a deposit that could still have been reclaimed |
|---|---|
| an issuer has frozen the main address, and a blocked address can still receive | [locked with the rest](#issuer-freezes-the-bridge) |
| Sig Network signs and does not attest | it waits at the main address until Sig Network attests |
| a supported token changed what it returns | [can never be minted](#attestation-impossible) |
| a supported token began to take a transfer fee | [minted in full, and the bridge is short](#non-standard-token-behaviour) |
| the last days before [Midnight stops accepting the circuits](#midnight-stops-accepting-old-circuits) | locked, unless it is minted and withdrawn in time |

**Why `requestCredit` is open to anyone:** so that anyone can complete a deposit for a user who has no gas funds, no device, or paid straight from an exchange. With a [ticket](README.md#deferred-options) only the owner could start it, which would close all of this table and the waste of gas funds below at deposit addresses.

```mermaid
%%{init: {"sequence": {"width": 130, "actorMargin": 24}}}%%
sequenceDiagram
    autonumber
    actor P as User
    participant Z as Third party
    participant A as Requester
    participant S as MPC network
    participant E as External chain
    Note over E: the deposit<br/>address holds 100<br/>and no gas funds
    Z->>A: requestCredit(the<br/>smallest amount, a very<br/>high priority fee)
    A->>S: signBidirectional
    S-->>Z: signature, ready to use
    P->>A: requestCredit(100)
    A->>S: signBidirectional
    S-->>P: signature
    alt the gas funds are sent alone
        P->>E: gas funds
        Z->>E: their signed transfer, first
        E->>E: the smallest amount moves,<br/>and the gas funds are used up<br/>#160;
        P->>E: the transfer of 100 now fails: 99 are left, and on Ethereum its nonce is used
        P->>A: starts again. The part that<br/>moved is minted for the user
    else gas funds and transfer go together, in one private bundle (Ethereum)
        P->>E: both at once
        E->>E: 100 move<br/>#160;
        Z--xE: their transfer has no nonce left
    end
```

| Where | What a third party can use up | What helps |
|---|---|---|
| a deposit address | all gas funds that are there | send one fee at a time, together with the transfer, and leave none |
| the main address | the same, by opening payout addresses | the same |
| a payout address, while a withdrawal waits | the same on Ethereum, by `resubmitWithdrawal` with a high priority fee. On Tron at most one fee, because there is one payment | the same |

- **On Ethereum** a private bundle should prevent it, if whoever builds the block takes both parts or neither. We have not tried it. **On Tron** nothing does fully: a third party who has transfers signed in advance can send one as soon as gas funds appear.
- **Each try costs them** a Midnight transaction for each signature, and either moves some of the deposit on its way, or moves nothing: a `requestCredit` for far more than is there simply fails, uses up the gas funds and the nonce.
- **What is left below `minAmount`** cannot be credited. If a third party credits all but a little, the owner can add to it or reclaim it, and the fee may be worth more than the rest.
- **They cannot** send a deposit anywhere but to the main address, change a destination, or use a payout address without its secret.
- **A ticket from a third party** is a separate risk: see [a ticket](states.md#ticket).

## Interruption or lost device

```mermaid
%%{init: {"sequence": {"width": 130, "actorMargin": 24}}}%%
sequenceDiagram
    autonumber
    actor P as User, new device
    participant X as Anyone
    participant A as Requester
    participant T as Token contract
    participant E as External chain
    P->>P: restores the Midnight wallet<br/>#160;
    P->>E: derives the deposit address again, index 0
    alt the funds are still at the deposit address
        X->>A: requestCredit, or the owner:<br/>issueTicket and reclaimDeposit
    else they reached the main address
        X->>A: read the request's fields,<br/>or from Midnight's history<br/>if pruned
        X->>T: mint
    else a withdrawal was in progress
        X->>T: read the withdrawal
        X->>A: resubmitWithdrawal, if<br/>no signature is known
        X->>E: send the signed payment with gas funds
        X->>T: settleWithdrawal, if it failed
    end
```

For the first case, `requestCredit`, a helper needs the user's Midnight address. For the second, `requestDetails` in the requester names whose deposit it was.

**Only the payout address's secret cannot be recovered,** and with it only the gas funds at the payout address are lost. Everything is public, so an application or a third party can complete the steps for the user. What is needed after the requester was pruned is a service that still has old Midnight transactions and events, so an application keeps the fields of its requests and mints soon.

If the user used an `index` other than 0 and forgot it, they try 1, 2, 3 and so on. If the **Midnight wallet** is lost, so is everything that belongs to it.

## Destination address rejects the transfer

```mermaid
%%{init: {"sequence": {"width": 130, "actorMargin": 24}}}%%
sequenceDiagram
    autonumber
    actor P as User
    participant X as Anyone
    participant T as Token contract
    participant S as MPC network
    participant E as External chain
    X->>E: the signed payment, to an address the token rejects
    E->>E: it fails. On Ethereum<br/>its nonce is used<br/>#160;
    S-->>X: attestation: failed
    X->>T: settleWithdrawal(...)
    T->>P: the token again, at the refund address
    P->>P: withdraws again,<br/>to another address<br/>#160;
```

**Cost:** one gas fee on the external chain and 1 Midnight transaction, then a new withdrawal.

**A blocked address is not always rejected:** [shared.md](../shared.md#destination-addresses-blocked-by-an-issuer). Where it is not, the attestation is `executed`. Where it is, the token is minted back.

## Issuer freezes the bridge

```mermaid
%%{init: {"sequence": {"width": 130, "actorMargin": 24}}}%%
sequenceDiagram
    autonumber
    participant I as Issuer
    actor P as User
    participant T as Token contract
    participant S as MPC network
    participant E as External chain
    I->>E: freezes the main address
    P->>T: withdraw, through<br/>the requester
    S-->>P: signature
    P->>E: the signed payment
    E->>E: it fails<br/>#160;
    S-->>P: attestation: failed
    P->>T: settleWithdrawal
    T->>P: the token again
    Note over P: it can be tried<br/>again, and works<br/>only after the<br/>issuer unfreezes<br/>the address
```

**That token is locked, for every user.** Other tokens go on. A deposit that is pending can still leave by `reclaimDeposit`, because its address is not the frozen one.

**But anyone can move it into the frozen address first.** `requestCredit` is open to everybody, and USDT on Ethereum rejects only a blocked sender, not a blocked receiver ([Tether's published source](https://github.com/tethercoin/USDT/blob/master/TetherToken.sol)). So a third party, or an application that requests credit for every user without looking, can turn a deposit that could still leave into one that is locked, and an issuer can also destroy what it has frozen. Applications look at the main address before they request credit, and stop when it is frozen; owners reclaim at once. Only [`requestCredit` with a ticket](README.md#deferred-options) would close it, at the price named there.

If only a deposit address or a payout address is frozen, at most that user is affected.

## Midnight stops accepting old circuits

```mermaid
%%{init: {"sequence": {"width": 130, "actorMargin": 24}}}%%
sequenceDiagram
    autonumber
    actor P as User
    participant A as Requester
    participant T as Token contract
    participant M as Midnight
    M->>M: an upgrade stops accepting<br/>proofs of this kind<br/>#160;
    P->>A: requestCredit, or withdraw
    M--xP: rejected
    P->>T: mint, or settleWithdrawal
    M--xP: rejected
    Note over A,T: no maintenance<br/>authority, so no one<br/>can install new keys
    Note over P: the funds on the<br/>external chain<br/>stay there. The<br/>token on Midnight<br/>still exists
```

**All funds on the external chain are locked,** credited or not ([Midnight docs, contract updatability](https://docs.midnight.network/guides/making-decision-on-contract-updatability)). A signature obtained before the change can still be used on the external chain.

**The bridge cannot move to new contracts.** Every external address comes from the requester's address, so a new requester has other addresses and no way to the old funds. **On the day it is announced,** everybody has to withdraw the bridged funds, and reclaim what is not credited, before the last day. Applications have to stop showing deposit addresses at once. Whoever does not hear of it in time loses what they hold. How much notice there would be is [M1](../../open-questions.md#for-midnight).

## Contract vulnerability

```mermaid
%%{init: {"sequence": {"width": 130, "actorMargin": 24}}}%%
sequenceDiagram
    autonumber
    participant F as Finder
    actor P as Users
    participant T as Token contract
    participant E as External chain
    alt someone honest finds it first
        F->>P: publishes it
        P->>T: withdraw, while that works
        E->>P: the funds
    else an attacker finds it first
        F->>T: uses it
        E->>F: whatever the fault allows, up to everything
    end
    Note over T: no one can pause,<br/>repair or replace<br/>the contracts
```

**There is no repair,** by design: a key that could repair could also take. The protections are that there are only two small contracts, in one language, that they would have to be audited, and that there are [rules to test them against](invariants.md). A bridge can be started small only by users sending little, because no limit is enforced.

## Direct transfers to bridge addresses

```mermaid
sequenceDiagram
    autonumber
    actor P as User
    participant T as Token contract
    participant E as External chain
    P->>E: tokens to the main address, by mistake
    Note over T: no request, so no<br/>attestation, so<br/>nothing to mint
    Note over E: no one can<br/>order them out
```

**Lost.** An application must never show the main address or a payout address as a place to send to. The same mistake on **another network** is also a loss: the contracts order transactions for one chain id only, and no one can change it.

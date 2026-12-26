# mpc-custody: flows

One diagram for every way in and out on each network, then one for every failure in the [comparison](../../comparison.md#the-same-failures). The checks inside each step are in [contracts.md](contracts.md), the bytes in [messages.md](messages.md).

**In and out**

| | Ethereum | Tron |
|---|---|---|
| Set up the bridge | [the same on both](#setting-up) | |
| Come in | [diagram](#coming-in-on-ethereum) | [diagram](#coming-in-on-tron) |
| Go back before counting | [diagram](#going-back-before-counting-on-ethereum) | [diagram](#going-back-before-counting-on-tron) |
| Open a lane, once for each token | [diagram](#opening-a-lane-on-ethereum) | [diagram](#opening-a-lane-on-tron) |
| Go out | [diagram](#going-out-on-ethereum) | [diagram](#going-out-on-tron) |

**When something goes wrong**

1. [The messenger disappears](#the-messenger-disappears)
2. [The messenger's key is stolen](#the-messengers-key-is-stolen)
3. [An answer is late or lost](#an-answer-is-late-or-lost)
4. [An answer cannot be given](#an-answer-cannot-be-given)
5. [A token behaves oddly](#a-token-behaves-oddly)
6. [A stranger interferes](#a-stranger-interferes)
7. [A stranger floods the bridge](#a-stranger-floods-the-bridge)
8. [The page closes, the device is lost](#the-page-closes-the-device-is-lost)
9. [The outside address refuses the money](#the-outside-address-refuses-the-money)
10. [An issuer freezes the bridge's money](#an-issuer-freezes-the-bridges-money)
11. [Midnight stops accepting old circuits](#midnight-stops-accepting-old-circuits)
12. [A fault in the contracts](#a-fault-in-the-contracts)
13. [Money sent to the bridge's own address](#money-sent-to-the-bridges-own-address)

## How to read the diagrams

| Name | Who |
|---|---|
| Person | whoever the money belongs to, with a Midnight wallet and an outside wallet or an exchange account |
| Anyone | the person, an application, or a stranger who helps. It needs a Midnight wallet for calls to the contracts, and coin of the outside network to send fee money |
| Asker, Token contract | the two contracts on Midnight |
| Signers | Sig Network's group. Notices reach it through its Signer contract, and its signatures and answers come back through its Responder contract, as public events |
| Ethereum, Tron | the outside network, with the bridge's addresses on it |

- **What goes into each call,** written `(...)` here, is in [contracts.md](contracts.md#interface). Whoever makes it also chooses the outside transaction's fields: on Ethereum the nonce and the fees, read from the address on Ethereum; on Tron the reference block, the expiry and the fee limit.
- A **call into the asker** also calls the token contract and the Signer. It is one Midnight transaction with three proofs, and all of it happens or none.
- **A bundle** hands several Ethereum transactions together to those who build blocks, to be included all or none ([glossary](../../glossary.md)). None has been tried. Without one, send the fee money and the signed transaction right after each other.
- **"When final"** is a wait for the network named: the signers act on nothing else ([Midnight](https://github.com/sig-net/mpc/blob/bacdc5473790b499ef2ed9f7a217acfaa1e892a1/chain-signatures/chain-midnight/src/indexer.rs#L787), [Ethereum](https://github.com/sig-net/mpc/blob/bacdc5473790b499ef2ed9f7a217acfaa1e892a1/chain-signatures/chain-ethereum/src/finalized_head.rs#L224-L228), [Tron](https://github.com/sig-net/mpc/blob/bacdc5473790b499ef2ed9f7a217acfaa1e892a1/chain-signatures/chain-tron/src/client.rs#L98-L113)).
- **Fees on Midnight** are not known yet. The tables count transactions and proofs instead.
- **Fees outside** are typical figures for USDC and USDT, not measured, except where a source is named.

## Setting up

```mermaid
sequenceDiagram
    autonumber
    participant D as Whoever deploys
    participant A as Asker
    participant T as Token contract
    participant E as Everybody
    D->>A: deploy, no maintenance authority
    D->>T: deploy with the asker's address and the values
    Note over T: the constructor works out the<br/>answer key and the main address
    D->>A: pair(token contract)
    D->>E: publishes the source, these values and both nonces
    E->>E: works out both contracts' addresses from them
    E->>A: read: which token contract
    Note over E: Use it only if all of it fits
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
    participant E as Ethereum
    P->>E: transfer tokens to the person's deposit address
    Note over E: wait until final
    X->>A: count(...)
    A->>T: count
    T-->>A: order: transfer(main address, amount)
    A->>S: signBidirectional(request id)
    Note over S: when final on Midnight
    S-->>X: signature
    X->>E: one bundle: ETH for the fee, and the signed transfer
    E->>E: tokens move to the main address
    Note over S,E: when final on Ethereum
    S-->>X: answer: executed
    X->>T: mint(answer, the same fields)
    T->>P: the token, on Midnight
```

| Final when | |
|---|---|
| the person's money can no longer be sent back by `sendOut` | the transfer to the main address is final |
| the person has the token | `mint` is final on Midnight |

| Costs | Who pays | |
|---|---|---|
| the person's transfer | the person, or the exchange | about 50,000 to 65,000 gas |
| the fee money and the signed transfer | anyone | about 85,000 gas |
| `count` | anyone | 1 Midnight transaction, 3 proofs |
| `mint` | anyone | 1 Midnight transaction, 1 proof |

If it stops before step 8 lands, the owner can [go back](#going-back-before-counting-on-ethereum). After that, anyone can finish it at any time.

## Coming in on Tron

```mermaid
sequenceDiagram
    autonumber
    actor P as Person
    participant X as Anyone
    participant A as Asker
    participant T as Token contract
    participant S as Signers
    participant R as Tron
    P->>R: transfer USDT to the person's deposit address
    Note over R: wait until final
    X->>R: read a recent final block, for the reference
    X->>A: count(...)
    A->>T: count
    T-->>A: order: transfer(main address, amount)
    A->>S: signBidirectional(request id)
    Note over S: when final on Midnight
    S-->>X: signature
    X->>R: TRX to the deposit address, then the signed transfer at once
    R->>R: USDT moves to the main address
    Note over S,R: when final on Tron
    S-->>X: answer: executed
    X->>T: mint(answer, the same fields)
    T->>P: the token, on Midnight
```

The difference is time. The signed transfer must land before its expiry, which whoever asks chooses: an hour in our example, and 24 hours at most ([Manager.java:850-863](https://github.com/tronprotocol/java-tron/blob/d0c6f76fc811345e82d0567b61f4528156345ab5/framework/src/main/java/org/tron/core/db/Manager.java#L850-L863)). If it does not, it is dead, and somebody counts again.

| Costs | Who pays | |
|---|---|---|
| the person's transfer | the person, or the exchange | about 6.8 TRX, or 13.4 if the address holds no USDT yet ([Dwellir, 3 November 2026](https://www.dwellir.com/blog/tron-energy-usdt-transfers)) |
| the signed transfer | anyone, as TRX at the deposit address | the same |
| `count`, `mint` | anyone | as on Ethereum |

## Going back before counting on Ethereum

```mermaid
sequenceDiagram
    autonumber
    actor P as Person
    participant A as Asker
    participant T as Token contract
    participant S as Signers
    participant E as Ethereum
    P->>T: ticket(person, index, destination, end time)
    T->>P: one ticket
    P->>A: sendOut(...), giving the ticket
    A->>T: sendOut
    T->>T: takes the ticket in
    T-->>A: order: transfer(destination, amount)
    A->>S: signBidirectional(request id)
    Note over S: when final on Midnight
    S-->>P: signature
    P->>E: one bundle: ETH for the fee, and the signed transfer
    E->>P: the tokens, at the destination
```

Nothing on Midnight waits for an answer, so a token that returns something unexpected does no harm here. If the transfer does not land, the person makes another ticket. The signed one stays valid until its nonce is used, and can only ever go to the destination the person chose.

| Costs | Who pays | |
|---|---|---|
| `ticket`, `sendOut` | the person | 2 Midnight transactions, 1 and 3 proofs |
| outside | the person | about 85,000 gas |

## Going back before counting on Tron

```mermaid
sequenceDiagram
    autonumber
    actor P as Person
    participant A as Asker
    participant T as Token contract
    participant S as Signers
    participant R as Tron
    P->>T: ticket(person, index, destination, end time)
    T->>P: one ticket
    P->>A: sendOut(...), giving the ticket
    A->>T: sendOut
    T-->>A: order: transfer(destination, amount)
    A->>S: signBidirectional(request id)
    Note over S: when final on Midnight
    S-->>P: signature
    P->>R: TRX to the deposit address, then the signed transfer at once
    R->>P: the tokens, at the destination
```

If it expires, it is dead, and the person makes another ticket. Outside it costs one transfer, about 6.8 to 13.4 TRX. TRX that is left over cannot be sent back: no order of ours sends any, and the signers cannot sign a plain TRX transfer ([tx.rs:118-122](https://github.com/sig-net/mpc/blob/bacdc5473790b499ef2ed9f7a217acfaa1e892a1/chain-signatures/tron-wire/src/tx.rs#L118-L122)).

## Opening a lane on Ethereum

Once for each lane and token, before the first withdrawal.

```mermaid
sequenceDiagram
    autonumber
    actor P as Person
    participant A as Asker
    participant T as Token contract
    participant S as Signers
    participant E as Ethereum
    P->>P: make a secret, keep it, work out its commitment
    P->>E: read the main address's next nonce
    P->>A: openLane(...)
    A->>T: openLane
    T->>T: works out the lane's address
    T-->>A: order: approve(lane, no limit)
    A->>S: signBidirectional(request id)
    Note over S: when final on Midnight
    S-->>P: signature
    P->>E: one bundle: ETH to the main address, and the signed approval
    P->>E: read: the lane may spend
```

Everybody who opens a lane shares the main address's nonces. If somebody else's approval lands first, the person asks again with the next one. No answer is needed: the person looks at the allowance. USDT on Ethereum refuses to change an approval that is not zero to another that is not zero ([Etherscan, verified source](https://etherscan.io/token/0xdac17f958d2ee523a2206206994597c13d831ec7#code)), so a second approval costs a fee and changes nothing.

Costs: 1 Midnight transaction with 3 proofs, and about 70,000 gas, both paid by whoever opens it.

## Opening a lane on Tron

```mermaid
sequenceDiagram
    autonumber
    actor P as Person
    participant A as Asker
    participant T as Token contract
    participant S as Signers
    participant R as Tron
    P->>P: make a secret, keep it, work out its commitment
    P->>A: openLane(...)
    A->>T: openLane
    T-->>A: order: approve(lane, no limit)
    A->>S: signBidirectional(request id)
    Note over S: when final on Midnight
    S-->>P: signature
    P->>R: TRX to the main address, then the signed approval at once
    P->>R: read: the lane may spend
```

There is no queue here. But fee money that stands at the main address can be burned by anybody, by opening lanes of their own. The cost of an approval on Tron has not been estimated.

## Going out on Ethereum

```mermaid
sequenceDiagram
    autonumber
    actor P as Person
    participant X as Anyone
    participant A as Asker
    participant T as Token contract
    participant S as Signers
    participant E as Ethereum
    P->>E: read: the lane may spend this token
    P->>A: withdraw(...), giving the token
    A->>T: withdraw
    T->>T: takes the token, records the withdrawal
    T-->>A: order: transferFrom(main address, destination, amount)
    A->>S: signBidirectional(request id)
    Note over S: when final on Midnight
    S-->>X: signature
    X->>E: one bundle: ETH to the lane, and the signed payment
    E->>P: the dollars, at the destination
    Note over S,E: when final on Ethereum
    S-->>X: answer: executed
    opt tidy up
        X->>T: finish(answer, first request, the same fees)
        T->>T: removes the record
    end
```

If the payment has not landed because the fee is too low, anyone calls `sendAgain` with higher fees: the same payment, the same nonce, another signature. Whichever lands first uses it, and the others can never land.

| Final when | |
|---|---|
| the person has the dollars | the payment is final on Ethereum |
| the token could still come back | never after that: the answer can only be `executed` |

| Costs | Who pays | |
|---|---|---|
| `withdraw` | the person | 1 Midnight transaction, 3 proofs |
| the fee money and the payment | anyone | about 90,000 gas |
| `finish` | anyone, if at all | 1 Midnight transaction, 1 proof |

## Going out on Tron

```mermaid
sequenceDiagram
    autonumber
    actor P as Person
    participant X as Anyone
    participant A as Asker
    participant T as Token contract
    participant S as Signers
    participant R as Tron
    P->>A: withdraw(...), giving the token
    A->>T: withdraw
    T->>T: takes the token, records the withdrawal
    T-->>A: order: transferFrom(main address, destination, amount)
    A->>S: signBidirectional(request id)
    Note over S: when final on Midnight
    S-->>X: signature
    X->>R: TRX to the lane, then the signed payment at once
    alt it lands before it expires
        R->>P: the dollars, at the destination
        S-->>X: answer: executed
        opt tidy up
            X->>T: finish(answer, first request)
        end
    else nobody sent it in time
        S-->>X: answer: unviable, once every block it could be in was read
        X->>T: finish(answer, first request)
        T->>P: the token again, at the return address
    end
```

There is one signed payment and never a second. To try again, the person waits for the token and withdraws again. If the signers were never told, or forgot, `remind` announces the same request once more, also after the expiry.

Costs: as on Ethereum on the Midnight side. The payment on Tron has not been estimated; it moves the same token once, and an allowance is read and written besides.

## The messenger disappears

```mermaid
sequenceDiagram
    autonumber
    actor P as Person
    participant A as Asker
    participant S as Signers
    participant E as Outside network
    S--xS: the signers stop for good
    P->>E: goes on sending tokens to the deposit address
    P->>A: count, or sendOut, or withdraw
    A->>S: signBidirectional(request id)
    Note over S: no signature, no answer, ever
    Note over E: everything at every address<br/>of the bridge stays there
    Note over P: the token on Midnight<br/>can still be moved,<br/>and never paid out
```

**Lost:** everything, counted or not, and what people send until somebody notices. It cannot be told from a long silence, during which everything waits and nothing is lost. The same happens if the signers stop signing for key version 2 ([lib.rs:21-30](https://github.com/sig-net/mpc/blob/bacdc5473790b499ef2ed9f7a217acfaa1e892a1/signet-primitives/src/lib.rs#L21-L30)).

**What an application does:** it shows no deposit address when it has seen no recent answer on that network. A node with no Tron connection signs, and does not answer until it has one ([mod.rs:922-928](https://github.com/sig-net/mpc/blob/bacdc5473790b499ef2ed9f7a217acfaa1e892a1/chain-signatures/node/src/cli/mod.rs#L922-L928)), so a recent signature is not enough.

## The messenger's key is stolen

```mermaid
sequenceDiagram
    autonumber
    participant K as Thief with the key
    participant T as Token contract
    participant S as Real signers
    participant E as Outside network
    par take the money
        K->>E: signs from the main address and every deposit address
        E->>K: everything
    and make false tokens
        K->>K: signs "executed" for a transfer that never happened
        K->>T: mint(false answer)
        T->>K: tokens with nothing behind them
        K->>S: withdraws them like anybody else
        S->>E: pays, if anything is left
    end
```

**Lost:** everything outside. No contract of this design can see the difference, on either network. There is no pause, because whoever could pause could also hold the money.

## An answer is late or lost

```mermaid
sequenceDiagram
    autonumber
    participant X as Anyone
    participant A as Asker
    participant S as Signers
    participant E as Outside network
    Note over X,E: a transfer was signed and sent, and no answer comes
    X->>E: look: did it land?
    alt it has not landed
        X->>E: send fee money and the signed transfer again
    else it landed on Tron
        X->>A: the same request again: count with the same fields, or remind
        A->>S: signBidirectional(the same id)
        Note over S: the transaction id does not depend on the signature
        S-->>X: answer
    else it landed on Ethereum
        X->>A: the same request again, with the fees of the one that landed
        A->>S: signBidirectional(the same id)
        S-->>X: a new signature, whose transaction can never land
        X->>S: post the original signature to the Responder
        S->>E: finds the transaction that landed
        S-->>X: answer
    end
    X->>X: go on with mint or finish
```

**Neither has been run.** On Tron the transaction id is the same whoever signs, so their code should find what landed. On Ethereum it is harder. A new signature gives a new transaction hash, and only the old one leads to what landed. The signers' code keeps a second signature for a waiting request and watches its transaction too ([request.rs:692-730](https://github.com/sig-net/mpc/blob/bacdc5473790b499ef2ed9f7a217acfaa1e892a1/chain-signatures/node/src/backlog/request.rs#L692-L730), [mod.rs:1046-1072](https://github.com/sig-net/mpc/blob/bacdc5473790b499ef2ed9f7a217acfaa1e892a1/chain-signatures/node/src/backlog/mod.rs#L1046-L1072)). We have read this and not run it: [N5](../../open-questions.md#for-sig-network). If it is wrong, a deposit whose answer was lost after landing is stuck, and so is a withdrawal that failed.

**It must be exactly the request that landed.** Asking with other fees gives another id, whose nonce is already used, and the signers wait for ever on it ([execution_watcher.rs:159-168](https://github.com/sig-net/mpc/blob/bacdc5473790b499ef2ed9f7a217acfaa1e892a1/chain-signatures/chain-ethereum/src/execution_watcher.rs#L159-L168)).

**Cost:** 1 Midnight transaction with 3 proofs, and on Ethereum one more to the Responder.

## An answer cannot be given

```mermaid
sequenceDiagram
    autonumber
    participant X as Anyone
    participant T as Token contract
    participant S as Signers
    participant E as Outside network
    E-->>S: a transfer worked and returned something
    alt a listed token
        Note over S: declared as one uint256,<br/>or as nothing for USDT on Ethereum
        S-->>X: answer: executed. Any word can be read
        X->>T: mint, or finish
    else a token that is not listed, in sendOut
        Note over S: the return does not fit "nothing"
        S--xX: no answer, and none is needed
    end
```

The signers never answer for a transaction that worked and whose return does not fit what the request declared ([ops.rs:667-687](https://github.com/sig-net/mpc/blob/bacdc5473790b499ef2ed9f7a217acfaa1e892a1/chain-signatures/node/src/stream/ops.rs#L667-L687), [integration guide](https://github.com/sig-net/midnight-integration/blob/9f7aae02a4d880b6d947bd551c96bf68fac9dbdb/README.md?plain=1#L106)). So a request declares something that always fits. **It would happen** to a listed token that changed from returning a word to returning nothing, or the other way round. Then deposits of that token that were already moved could not be created. The bridge's token list cannot be changed ([N4](../../open-questions.md#for-sig-network)).

## A token behaves oddly

```mermaid
sequenceDiagram
    autonumber
    actor P as Person
    participant A as Asker
    participant T as Token contract
    participant E as Outside network
    alt it is not listed
        P->>E: sends it to the deposit address
        P->>A: count
        T--xA: "token not listed"
        P->>T: ticket
        P->>A: sendOut
        E->>P: the token, back
    else it is listed and begins to take a cut
        P->>E: 100 arrive at the deposit address
        P->>A: count(100)
        E->>E: 99.8 arrive at the main address
        T->>P: mint creates 100
        Note over T,E: the bridge is short by 0.2, and nothing<br/>on Midnight can see it
    else it is listed and reports failure as "false"
        A->>E: a transfer that moves nothing and does not fail
        T->>P: mint creates tokens from nothing
        Note over T: so such a token<br/>must never be listed
    end
```

**The first case** costs one trip back. **The second** makes the last people out bear the shortfall, unless somebody pays the difference to the main address. Anyone can watch for it: M >= T + U + W in [the invariants](invariants.md#money). **The third** is prevented only by the list: [A4](../../open-questions.md#for-anyone). **If a token's issuer pauses it for everybody,** as USDT and USDC allow, every transfer fails: nothing is created, a withdrawn token comes back, and people try again later.

## A stranger interferes

They can cost a person fees and time. They cannot take tokens. But `count` is open to everybody, so **whenever counted money is worse off than uncounted money, anybody can make a deposit counted:**

| When | What it does to a deposit that could still have been sent back |
|---|---|
| an issuer has frozen the main address, and a blocked address can still receive | [stuck with the rest](#an-issuer-freezes-the-bridges-money) |
| the signers sign and do not answer | waits at the main address until they do |
| a listed token changed what it returns | [can never be created](#an-answer-cannot-be-given) |
| a listed token began to take a cut | [created in full, and the bridge is short](#a-token-behaves-oddly) |
| the last days before [Midnight stops accepting the circuits](#midnight-stops-accepting-old-circuits) | stuck, unless it is minted and withdrawn in time |

**Why it is open all the same:** so that anybody can finish for a person who has no fee money, no device, or paid straight from an exchange. With a [ticket](README.md#options-left-open) only the owner could start it, which would close all of this table and the fee burning below at deposit addresses.

```mermaid
sequenceDiagram
    autonumber
    actor P as Person
    participant Z as Stranger
    participant A as Asker
    participant S as Signers
    participant E as Outside network
    Note over E: the deposit address holds<br/>100 and no fee money
    Z->>A: count(the smallest amount, a very high tip)
    A->>S: signBidirectional
    S-->>Z: signature, ready to use
    P->>A: count(100)
    A->>S: signBidirectional
    S-->>P: signature
    alt the fee money is sent alone
        P->>E: fee money
        Z->>E: his signed transfer, first
        E->>E: the smallest amount moves, and the fee money burns
        P->>E: count(100) now fails: 99 are left, and on Ethereum its nonce is used
        P->>A: starts again. The part that moved is minted for the person
    else fee money and transfer go together, in one private bundle (Ethereum)
        P->>E: both at once
        E->>E: 100 move
        Z--xE: his transfer has no nonce left
    end
```

| Where | What a stranger can burn | What helps |
|---|---|---|
| a deposit address | all fee money that stands there | send one fee at a time, together with the transfer, and leave none |
| the main address | the same, by opening lanes | the same |
| a lane, while a withdrawal waits | the same on Ethereum, by `sendAgain` with a high tip. On Tron at most one fee, because there is one payment | the same |

- **On Ethereum** a private bundle should prevent it, if whoever builds the block takes both parts or neither. We have not tried it. **On Tron** nothing does fully: a stranger who has transfers signed in advance can send one as soon as fee money appears.
- **Each try costs them** a Midnight transaction for each signature, and either moves some of the deposit on its way, or moves nothing: a `count` for far more than is there simply fails, burns the fee money and uses the nonce.
- **What is left below `smallest`** cannot be counted. If a stranger counts all but a little, the owner can add to it or send it out, and the fee may be worth more than the rest.
- **They cannot** send a deposit anywhere but to the main address, change a destination, or use a lane without its secret.
- **A ticket from a stranger** is the other trick: see [a ticket](states.md#a-ticket).

## A stranger floods the bridge

```mermaid
sequenceDiagram
    autonumber
    participant Z as Stranger
    participant A as Asker
    participant S as Signers
    participant X as Anyone
    loop until the asker is full
        Z->>A: count, with made-up fees
    end
    Note over A: above 7 MiB
    X->>A: count
    A->>S: signBidirectional
    Note over S: reads the state, finds it<br/>too large, drops the request
    Note over X: one hour after each request
    X->>A: clear(four ids), again and again
    Note over A: small enough again
    X->>A: the same request again
    A->>S: signBidirectional
    S-->>X: signature
```

It takes about 15,800 requests within an hour on Ethereum and 14,200 on Tron. **Everybody waits,** for as long as the stranger goes on paying for about 4 transactions with 3 proofs every second. **Midnight itself may not have room for that.** Its ledger starts with a limit of 200,000 bytes of transactions in a block ([structure.rs:1283-1296](https://github.com/midnightntwrk/midnight-ledger/blob/80cdb4c8ef8fd392e805aacd6c8c8e1e61e907cd/ledger/src/structure.rs#L1283-L1296)), and a smaller transaction of Passport's, with three calls, had 10,285 bytes ([Passport, costs measured](https://github.com/midnightntwrk/passport/blob/49e4173acfd71750f61d322b181ccaa89b56edb2/experiments/cross-contract-calls/FINDINGS.md?plain=1#L325-L345)). That gives about 19 in a block, or 11,700 in an hour with a block every six seconds, which is fewer than a flood needs, and nobody else would get anything into those blocks. This is an estimate, and the live limits may differ ([M6](../../open-questions.md#for-midnight)). Waiting people ask again when there is room; a `sendOut` needs a new ticket. Nothing is lost: what was signed can still land, answers can still be used, and the permanent records are in the other contract. Whoever clears pays for one transaction for every four requests.

## The page closes, the device is lost

```mermaid
sequenceDiagram
    autonumber
    actor P as Person, on a new device
    participant X as Anyone
    participant A as Asker
    participant T as Token contract
    participant E as Outside network
    P->>P: restores the Midnight wallet
    P->>E: works out the deposit address again, index 0
    alt the money is still at the deposit address
        X->>A: count, or the owner: ticket and sendOut
    else it reached the main address
        X->>A: read the request's fields, or from Midnight's history if cleared
        X->>T: mint
    else a withdrawal was under way
        X->>T: read the withdrawal
        X->>A: sendAgain or remind, if no signature is known
        X->>E: send the signed payment with fee money
        X->>T: finish, if it failed
    end
```

For the first way on, `count`, a helper needs the person's Midnight address. For the second, `asked` in the asker names whose deposit it was.

**Nothing is lost but the lane's secret,** and only the lane's fee money with it. Everything is public, so an application or a stranger can finish for the person. What is needed after the asker was cleared is a service that still has old Midnight transactions and events, so an application keeps the fields of its requests and mints soon.

If the person used another `index` than 0 and forgot it, they try 1, 2, 3 and so on. If the **Midnight wallet** is lost, so is everything that belongs to it.

## The outside address refuses the money

```mermaid
sequenceDiagram
    autonumber
    actor P as Person
    participant X as Anyone
    participant T as Token contract
    participant S as Signers
    participant E as Outside network
    X->>E: the signed payment, to an address the token refuses
    E->>E: it fails. On Ethereum its nonce is used
    S-->>X: answer: failed
    X->>T: finish(answer, ...)
    T->>P: the token again, at the return address
    P->>P: withdraws again, to another address
```

**Cost:** one outside fee and 1 Midnight transaction, then a new withdrawal. 

**A blocked address is not always refused.** By [Tether's published source](https://github.com/tethercoin/USDT/blob/master/TetherToken.sol), USDT on Ethereum looks only at whether the **sender** is blocked. A payment to an address that Tether has blocked works, the answer is `executed`, and the money is out of reach there. An application asks the token `isBlackListed(destination)` before `withdraw`. We read that source and did not compare it line by line with [the deployed contract](https://etherscan.io/token/0xdac17f958d2ee523a2206206994597c13d831ec7#code); USDC and USDT on Tron we have not read ([A4](../../open-questions.md#for-anyone)). The same is true of any address that takes the money and has nobody behind it.

## An issuer freezes the bridge's money

```mermaid
sequenceDiagram
    autonumber
    participant I as Token's issuer
    actor P as Person
    participant T as Token contract
    participant S as Signers
    participant E as Outside network
    I->>E: freezes the main address
    P->>T: withdraw, through the asker
    S-->>P: signature
    P->>E: the signed payment
    E->>E: it fails
    S-->>P: answer: failed
    P->>T: finish
    T->>P: the token again
    Note over P: it can be tried again, and works<br/>only after the issuer thaws<br/>the address
```

**That token is stuck, for everybody.** Other tokens go on. A deposit that is not counted yet can still leave by `sendOut`, because its address is not the frozen one.

**But anyone can move it into the frozen address first.** `count` is open to everybody, and USDT on Ethereum refuses only a blocked sender, not a blocked receiver ([Tether's published source](https://github.com/tethercoin/USDT/blob/master/TetherToken.sol)). So a stranger, or an application that counts for everybody without looking, can turn a deposit that could still leave into one that is stuck, and an issuer can also destroy what it has frozen. Applications look at the main address before they count, and stop when it is frozen; owners send out at once. Only [`count` with a ticket](README.md#options-left-open) would close it, at the price named there.

If only a deposit address or a lane is frozen, at most that person is affected.

## Midnight stops accepting old circuits

```mermaid
sequenceDiagram
    autonumber
    actor P as Person
    participant A as Asker
    participant T as Token contract
    participant M as Midnight
    M->>M: an upgrade stops accepting proofs of this kind
    P->>A: count, or withdraw
    M--xP: refused
    P->>T: mint, or finish
    M--xP: refused
    Note over A,T: no maintenance authority,<br/>so nobody can install new keys
    Note over P: what is outside stays there.<br/>The token on Midnight still exists
```

**Everything outside is stuck,** counted or not ([Midnight docs, contract updatability](https://docs.midnight.network/guides/making-decision-on-contract-updatability)). A signature obtained before the change can still be used outside.

**The bridge cannot move to new contracts.** Every outside address comes from the asker's address, so a new asker has other addresses and no way to the old money. **On the day it is announced,** everybody has to withdraw what is across, and send back what is not counted, before the last day. Applications have to stop showing deposit addresses at once. Whoever does not hear of it in time loses what they hold. How much notice there would be is [M1](../../open-questions.md#for-midnight).

## A fault in the contracts

```mermaid
sequenceDiagram
    autonumber
    participant F as Whoever finds it
    actor P as People
    participant T as Token contract
    participant E as Outside network
    alt somebody honest finds it first
        F->>P: publishes it
        P->>T: withdraw, while that works
        E->>P: the dollars
    else a thief finds it first
        F->>T: uses it
        E->>F: whatever the fault allows, up to everything
    end
    Note over T: nobody can pause, repair<br/>or replace the contracts
```

**There is no repair,** by design: a key that could repair could also take. What stands in the way is that the contracts are two and small, in one language, and would have to be audited, and that there are [rules to test them against](invariants.md). A bridge can be started small only by people sending little, because no limit is enforced.

## Money sent to the bridge's own address

```mermaid
sequenceDiagram
    autonumber
    actor P as Person
    participant T as Token contract
    participant E as Outside network
    P->>E: tokens to the main address, by mistake
    Note over T: no request, so no answer,<br/>so nothing to mint
    Note over E: nobody can ask for it
```

**Lost.** An application must never show the main address or a lane as a place to send to. The same mistake on **another network** is also a loss: the contracts order transactions for one chain id only, and nobody can change it.

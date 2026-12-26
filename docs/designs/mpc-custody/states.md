# mpc-custody: states

What each thing can become, and who can make it so. The steps themselves are in [flows.md](flows.md), the checks in [contracts.md](contracts.md).

**Final** means in a block that its network will not undo. The signers act on nothing earlier.

## A deposit

One amount of one token at one deposit address.

```mermaid
stateDiagram-v2
    direction TB
    [*] --> AtAddress: sent to the deposit address
    AtAddress --> Signed: count
    Signed --> AtAddress: it failed
    AtAddress --> Leaving: sendOut
    Leaving --> AtAddress: it failed
    Leaving --> SentOut: it landed
    Signed --> AtMain: it landed
    AtMain --> Answered: executed
    Answered --> AtMain: lost
    Answered --> Created: mint
    SentOut --> [*]
    Created --> [*]
```

*It failed* covers a transfer that failed and one that never landed. *Executed* is the signers' answer, and *lost* is what can happen to it.

| State | Where the money is | Known on Midnight as | Who can move it on |
|---|---|---|---|
| AtAddress | the deposit address | nothing: a contract cannot see outside | anyone, by `count`, if it is at least the token's `smallest`; its owner, by `ticket` and `sendOut` |
| Signed | the same | a request | anyone, by sending the signed transfer with fee money |
| Leaving | the same | a request | the same |
| AtMain | the main address | nothing yet | the signers, by answering; anyone, by [asking again](flows.md#an-answer-is-late-or-lost) |
| Answered | the main address | a signed answer | anyone, by `mint`, with no time limit |
| Created | the main address | the id in `created`, for ever | nobody. It is a withdrawal's money now |
| SentOut | wherever its owner said | nothing | nobody |

- **Signed and Leaving are not separate worlds.** Several requests can be signed for one deposit at once. They compete for the same balance, and on Ethereum for the same nonce, so at most one of them moves the same money.
- **A signature outlives the wish behind it.** On Ethereum a signed transfer that never landed stays valid until its nonce is used by another. It can still land months later, and then goes where it says: to the main address, where anyone can `mint` it for the owner, or to the address the owner's ticket named. On Tron it dies at its expiry.

## A withdrawal

```mermaid
stateDiagram-v2
    direction TB
    [*] --> Recorded: withdraw
    Recorded --> Recorded: sendAgain (Ethereum), remind (Tron)
    Recorded --> Paid: a payment landed and worked
    Recorded --> Refused: a payment landed and failed
    Recorded --> Expired: Tron only, no payment landed in time
    Paid --> Closed: finish, on executed
    Refused --> Returned: finish, on failed
    Expired --> Returned: finish, on unviable
    Closed --> [*]
    Returned --> [*]
```

| State | The token | The dollars | Who can move it on |
|---|---|---|---|
| Recorded | in the contract, out of use | at the main address | anyone, by sending the signed payment with fee money. If it was never asked for, `sendAgain` or `remind` comes first |
| Paid | in the contract | with the person | anyone, by `finish`, which only removes the record. Nothing waits for it |
| Refused | in the contract | at the main address | anyone, by `finish` |
| Expired | in the contract | at the main address | the same |
| Closed | in the contract for good | with the person | nobody |
| Returned | created again, for `back` | at the main address | its new holder, by a new withdrawal |

**There is no way from Recorded to Returned on Ethereum without a payment landing.** A payment nobody sends stays valid, so returning the token would risk paying twice. Whoever wants the token back sends the payment on and lets it fail or succeed.

**`unviable` on Ethereum moves nothing.** It means another attempt took the nonce, and that attempt is the one whose answer counts.

## A request

An entry in the asker.

```mermaid
stateDiagram-v2
    direction LR
    [*] --> Waiting: any asking circuit
    Waiting --> Waiting: asked again
    Waiting --> [*]: clear, after an hour
```

What the signers make of it is their affair and leaves no trace in the asker:

| What the signers do | When |
|---|---|
| nothing, ever | the asker's state is above 7 MiB in that block; the request is for another Ethereum network; its fields cannot be encoded |
| sign, and post the signature | once the announcement is final |
| answer `executed` or `failed` | the transaction is in a final block |
| answer `unviable` | Ethereum: another request of the same address took the nonce. Tron: the expiry passed, and every final block in which it could have landed was read without finding it ([expiry.rs:370-461](https://github.com/sig-net/mpc/blob/bacdc5473790b499ef2ed9f7a217acfaa1e892a1/chain-signatures/chain-tron/src/expiry.rs#L370-L461)) |
| keep it, unanswered | the transaction landed and its return could not be read; or a transaction they do not know took the nonce |

**Clearing does not cancel anything.** A signature that exists stays good, and an answer still counts.

## A lane

```mermaid
stateDiagram-v2
    direction LR
    [*] --> Unused: a secret is made
    Unused --> Opening: openLane for a token
    Unused --> Unused: withdraw, which fails outside
    Opening --> Open: the approval landed
    Opening --> Unused: it failed or never landed
    Open --> Open: withdraw
    Open --> Abandoned: the secret is lost
    Abandoned --> [*]
```

- **Open is for each token.** A lane that can spend USDC cannot spend USDT until that is approved as well.
- **Midnight does not know whether a lane is open.** An application looks on the outside network before it offers `withdraw`.
- **On Ethereum the payments of one lane go in order.** One that nobody pays the fee for holds up those behind it, until anybody sends it.
- **Abandoned costs only the fee money on it.** Withdrawals already recorded need no secret to finish.

## A ticket

```mermaid
stateDiagram-v2
    direction LR
    [*] --> Held: ticket, by anyone
    Held --> Used: sendOut, before it ends
    Held --> Dead: it ends
    Used --> [*]
    Dead --> [*]
```

A ticket is an ordinary token on Midnight. It goes to the owner of the deposit address it is about, and says one destination and one end time. **Whoever holds it before it ends can send that deposit address's money to that destination.** Its owner who keeps it, or ignores it, risks nothing. Passing on a ticket nobody asked for can give a stranger's destination one signed transfer, and on Ethereum that transfer has no end date, so it can also take money that arrives later.

So an application makes a ticket and uses it in one sitting, never offers to send one on, and shows one it does not know for what it is: until it ends, `tickets` in the token contract says which destination and until when. There is never more than one of the same ticket, so an entry is always about the one that exists.

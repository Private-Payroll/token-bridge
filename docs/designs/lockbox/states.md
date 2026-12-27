# lockbox: states

What each thing can become, and who can make it so. The steps themselves are in [flows.md](flows.md), the checks in [contracts.md](contracts.md).

**Final** means in a block that its network will not undo. The signers act on nothing earlier.

## A deposit

```mermaid
stateDiagram-v2
    direction TB
    [*] --> Waiting: deposit
    Waiting --> Refunded: refund, by its depositor
    Waiting --> Ordered: ask
    Ordered --> Waiting: the order failed or ended
    Ordered --> Refunded: refund, before the order lands
    Ordered --> Counted: take
    Counted --> Answered: executed
    Answered --> Counted: lost
    Answered --> Created: mint
    Refunded --> [*]
    Created --> [*]
```

| State | In the lockbox | On Midnight | Who can move it on |
|---|---|---|---|
| Waiting | `waiting` | nothing: a contract cannot see outside | its depositor, by `refund`; whoever has its secret, by `ask` |
| Ordered | the same | a request | anyone, by sending the signed order; its depositor, still by `refund` |
| Refunded | removed | nothing | nobody |
| Counted | `counted` | nothing yet | the signers, by answering; anyone, by [asking again](flows.md#an-answer-is-late-or-lost) |
| Answered | `counted` | a signed answer | anyone, by `mint`, with no time limit |
| Created | `counted`. It is a withdrawal's money now | the number in `created`, for ever | nobody |

- **`refund` and `take` exclude each other** inside one contract. Whichever lands first decides, and the other is refused.
- **A signed order outlives the wish behind it,** for as long as its `until` says, at most a day. Anyone can send it in that time. So a depositor who changed his mind does not wait: he refunds, and the order can then never work.
- **Above the limit, or while money is missing,** the order fails, and the deposit is waiting as before.
- **Taking a counted deposit again** answers "true" and leaves everything as it is. Anyone can have it done.

## A withdrawal

```mermaid
stateDiagram-v2
    direction LR
    [*] --> Recorded: withdraw
    Recorded --> Sent: anyone sends a signed payment
    Sent --> Recorded: it failed or expired
    Sent --> Paid: it worked
    Paid --> [*]
```

| State | The token | The dollars | Who can move it on |
|---|---|---|---|
| Recorded | in the contract, out of use | in the lockbox | anyone, by sending a signed payment with fee money, or by `sendAgain` first; its owner, by `ticket` and `changeAddress`, if the address does not work |
| Sent | the same | the same | nobody has to. Others may send further payments at the same time |
| Paid | in the contract for good | with the person | nobody. The lockbox remembers the id |

**The record on Midnight does not say whether it was paid.** The lockbox does: `paid(id)`. There is nothing to tidy up, and no answer is needed.

**It has one end only.** [Decision 11](../../adr/0011-a-withdrawal-is-paid-never-returned.md) says why it can never become a token again.

## A request

The same in both designs: [shared.md](../shared.md#what-becomes-of-a-request). Here a request that is never answered holds up nobody.

## A one-time address

```mermaid
stateDiagram-v2
    direction LR
    [*] --> Known: a secret is made
    Known --> Funded: fee money arrives
    Funded --> Left: nobody uses it again
    Left --> [*]
```

It holds fee money and never tokens. What an order leaves over stays for the next one of the same secret. On Ethereum its orders go in the order of their nonces, and only its own: nobody else waits behind it. On Tron it can send only after fee money made it an account.

## A ticket

```mermaid
stateDiagram-v2
    direction LR
    [*] --> Held: ticket, by anyone
    Held --> Used: changeAddress
    Used --> [*]
```

A ticket is an ordinary token on Midnight. It goes to the owner of the withdrawal it is about. **Whoever holds it can send that withdrawal's money to any address, until it is paid.** It has no end time. After the payment it is worth nothing, and stays in the wallet.

So an application makes a ticket and uses it in one sitting, and never offers to send one on. A wallet that finds an unknown token of the bridge's contract can recognise it: its kind follows from the ids in `withdrawals`. **A stranger can have one made for an owner, and then ask him for it.** An owner who keeps it, or ignores it, risks nothing.

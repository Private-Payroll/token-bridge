# lockbox: states

What each thing can become, and who can make it so. The steps themselves are in [flows.md](flows.md), the checks in [contracts.md](contracts.md).

**Final** means in a block that its chain will not undo. Sig Network acts on nothing earlier.

## Deposit

```mermaid
stateDiagram-v2
    direction TB
    [*] --> Pending: deposit
    Pending --> Refunded: refund, by its depositor
    Pending --> Requested: requestCredit
    Requested --> Pending: the order failed or expired
    Requested --> Refunded: refund, before the order lands
    Requested --> Credited: credit
    Credited --> Attested: attestation: executed
    Attested --> Credited: attestation lost
    Attested --> Minted: mint
    Refunded --> [*]
    Minted --> [*]
```

| State | In the lockbox | On Midnight | Who can move it on |
|---|---|---|---|
| Pending | `totalPending` | nothing: a contract cannot see another chain | its depositor, by `refund`; whoever has its secret, by `requestCredit` |
| Requested | the same | a request | anyone, by sending the signed order; its depositor, still by `refund` |
| Refunded | removed | nothing | no one |
| Credited | `totalCredited` | nothing yet | Sig Network, by attesting; anyone, by [requesting again](flows.md#attestation-late-or-lost) |
| Attested | `totalCredited` | a signed attestation | anyone, by `mint`, with no time limit |
| Minted | `totalCredited`. These funds now back bridged tokens that can be withdrawn | the deposit id in `minted`, permanently | no one |

- **`refund` and `credit` exclude each other** inside one contract. Whichever lands first decides, and the other reverts.
- **A signed order stays usable until its `deadline`,** at most a day, even if the depositor no longer wants the credit. Anyone can send it in that time. So a depositor who changed their mind does not wait: they refund, and the order can then never work.
- **Above the limit, or while funds are missing,** the order fails, and the deposit is pending as before.
- **A second `credit` of a credited deposit** returns true and changes nothing. Anyone can have it done.

## Withdrawal

```mermaid
stateDiagram-v2
    direction LR
    [*] --> Recorded: withdraw
    Recorded --> Submitted: anyone sends a signed payment
    Submitted --> Recorded: it failed or expired
    Submitted --> Paid: it succeeded
    Paid --> [*]
```

| State | The bridged token | The funds | Who can move it on |
|---|---|---|---|
| Recorded | in the contract, out of circulation | in the lockbox | anyone, by sending a signed payment with gas funds, or by `resubmitWithdrawal` first; its owner, by `issueTicket` and `changeDestination`, if the address does not work |
| Submitted | the same | the same | no one has to. Others may send further payments at the same time |
| Paid | in the contract permanently | with the user | no one. The lockbox remembers the id |

**The record on Midnight does not say whether it was paid.** The lockbox does: `withdrawalPaid(id)`. There is nothing to clean up, and no attestation is needed.

**It has only one end state.** [Decision 11](../../adr/0011-a-withdrawal-is-paid-never-returned.md) says why it can never become a token again.

## Request

The same in both designs: [shared.md](../shared.md#request-states). Here a request that never gets an attestation holds up no one.

## One-time address

```mermaid
stateDiagram-v2
    direction LR
    [*] --> Derived: a secret is generated
    Derived --> Funded: gas funds arrive
    Funded --> Retired: no one uses it again
    Retired --> [*]
```

It holds gas funds and never tokens. What an order leaves over stays for the next one of the same secret. On Ethereum its orders go in the order of their nonces, and only its own: no one else waits behind it. On Tron it can send only after receiving gas funds has made it an account.

## Ticket

```mermaid
stateDiagram-v2
    direction LR
    [*] --> Held: issueTicket, by anyone
    Held --> Used: changeDestination
    Used --> [*]
```

A ticket is an ordinary token on Midnight. It goes to the owner of the withdrawal it is about. **Whoever holds it can send that withdrawal's funds to any address, until it is paid.** It has no deadline. After the payment it is worth nothing, and stays in the wallet.

So an application issues a ticket and uses it in one sitting, and never offers to send one on. A wallet that finds an unknown token of the bridge's contract can recognise it: its token type follows from the ids in `withdrawals`. **A third party can have one issued to an owner, and then ask the owner for it.** An owner who keeps it, or ignores it, risks nothing.

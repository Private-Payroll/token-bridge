# mpc-custody: states

What each thing can become, and who can move it on. The steps themselves are in [flows.md](flows.md), the checks in [contracts.md](contracts.md).

**Final** means in a block that its network will not undo. Sig Network acts on nothing earlier.

## Deposit

One amount of one token at one deposit address.

```mermaid
stateDiagram-v2
    direction TB
    [*] --> AtDepositAddress: sent to the deposit address
    AtDepositAddress --> Requested: requestCredit
    Requested --> AtDepositAddress: it failed
    AtDepositAddress --> Reclaiming: reclaimDeposit
    Reclaiming --> AtDepositAddress: it failed
    Reclaiming --> Reclaimed: it landed
    Requested --> AtMainAddress: it landed
    AtMainAddress --> Attested: executed
    Attested --> AtMainAddress: lost
    Attested --> Minted: mint
    Reclaimed --> [*]
    Minted --> [*]
```

*It failed* covers a transfer that failed and one that never landed. *Executed* is the outcome Sig Network attests, and *lost* is what can happen to that attestation.

| State | Where the funds are | Known on Midnight as | Who can move it on |
|---|---|---|---|
| AtDepositAddress | the deposit address | nothing: a contract cannot see the external chain | anyone, by `requestCredit`, if it is at least the token's `minAmount`; its owner, by `issueTicket` and `reclaimDeposit` |
| Requested | the same | a request | anyone, by sending the signed transfer with gas funds |
| Reclaiming | the same | a request | the same |
| AtMainAddress | the main address | nothing yet | Sig Network, by attesting; anyone, by [requesting again](flows.md#attestation-late-or-lost) |
| Attested | the main address | a signed attestation | anyone, by `mint`, with no time limit |
| Minted | the main address | the id in `minted`, permanently | no one. The funds now back withdrawals |
| Reclaimed | wherever its owner said | nothing | no one |

- **Requested and Reclaiming can hold at the same time.** Several requests can be signed for one deposit at once. They compete for the same balance, and on Ethereum for the same nonce, so at most one of them moves the same funds.
- **A signature stays usable after the request is no longer wanted.** On Ethereum a signed transfer that never landed stays valid until its nonce is used by another. It can still land months later, and then goes where it says: to the main address, where anyone can `mint` it for the owner, or to the address the owner's ticket named. On Tron it can no longer land after its expiration.

## Withdrawal

```mermaid
stateDiagram-v2
    direction TB
    [*] --> Recorded: withdraw
    Recorded --> Recorded: resubmitWithdrawal
    Recorded --> Paid: a payment landed and worked
    Recorded --> Rejected: a payment landed and failed
    Recorded --> Expired: Tron only, no payment landed in time
    Paid --> Settled: settleWithdrawal, on executed
    Rejected --> MintedBack: settleWithdrawal, on failed
    Expired --> MintedBack: settleWithdrawal, on unviable
    Settled --> [*]
    MintedBack --> [*]
```

| State | The bridged token | The funds | Who can move it on |
|---|---|---|---|
| Recorded | in the contract, out of use | at the main address | anyone, by sending the signed payment with gas funds. If it was never requested, `resubmitWithdrawal` comes first |
| Paid | in the contract | with the user | anyone, by `settleWithdrawal`, which only removes the record. Nothing waits for it |
| Rejected | in the contract | at the main address | anyone, by `settleWithdrawal` |
| Expired | in the contract | at the main address | the same |
| Settled | in the contract permanently | with the user | no one |
| MintedBack | minted again, for `refundTo` | at the main address | its new holder, by a new withdrawal |

**On Ethereum, Recorded cannot become MintedBack without a payment landing.** A payment no one sends stays valid, so minting the token back would risk paying twice. Whoever wants the token back sends the payment on and lets it fail or succeed.

**`unviable` on Ethereum moves nothing.** It means another attempt took the nonce, and that attempt is the one whose attestation matters.

## Request

The same in both designs: [shared.md](../shared.md#request-states).

## Payout address

```mermaid
stateDiagram-v2
    direction LR
    [*] --> Unused: a secret is generated
    Unused --> Opening: openPayoutAddress
    Unused --> Unused: withdraw, which fails
    Opening --> Open: the approval landed
    Opening --> Unused: it failed<br/>or never landed
    Open --> Open: withdraw
    Open --> Abandoned: the secret is lost
    Abandoned --> [*]
```

- **Open is for each token.** A payout address that can spend USDC cannot spend USDT until that is approved as well.
- **Midnight does not know whether a payout address is open.** An application looks on the external chain before it offers `withdraw`.
- **On Ethereum the payments of one payout address go in order.** One whose gas no one pays holds up those behind it, until someone sends it.
- **Abandoning a payout address loses only the gas funds on it.** Withdrawals already recorded need no secret to complete.

## Ticket

```mermaid
stateDiagram-v2
    direction LR
    [*] --> Held: issueTicket, by anyone
    Held --> Used: reclaimDeposit, before the deadline
    Held --> Expired: the deadline passes
    Used --> [*]
    Expired --> [*]
```

A ticket is an ordinary token on Midnight. It goes to the owner of the deposit address it is about, and names one destination and one deadline. **Whoever holds it before the deadline can send that deposit address's funds to that destination.** An owner who keeps it, or ignores it, risks nothing. Passing on an unsolicited ticket can give a third party's destination one signed transfer, and on Ethereum that transfer has no expiration, so it can also take funds that arrive later.

So an application issues a ticket and uses it in one sitting, never offers to send one on, and tells the user what an unknown ticket does: until the deadline, `tickets` in the token contract says which destination and until when. There is never more than one of the same ticket, so an entry is always about the one that exists.

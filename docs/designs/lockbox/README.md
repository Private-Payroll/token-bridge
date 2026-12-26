# Design: lockbox

A contract on the outside network holds the money. Status: **proposal, not built, not
chosen.** The other design is [mpc-custody](../mpc-custody/README.md), and
[the comparison](../../comparison.md) sets them side by side. Words are in the
[glossary](../../glossary.md).

**This design has only this page yet.** Its contracts, messages, flows, states and
invariants are being written to the same depth as those of
[mpc-custody](../mpc-custody/README.md#the-specification).

## In short

Dollars go into a **lockbox**, a small contract on Ethereum or Tron that nobody owns.
Until the messenger's signed order counts a deposit, the person who made it can take it
back at once, needing nobody. Once it is counted, the token can be created on Midnight.
Going out, the lockbox pays each withdrawal once.

## Where the money is

| Money | Held by | Who can move it |
|---|---|---|
| a deposit not counted yet | the lockbox, kept apart | the depositor, back to any address they name; or the bridge's order, which counts it |
| counted money | the lockbox | only an order of the bridge, signed by the messenger |
| fee money | a one-time address for each request | only that request |

## The parts

One pair for each outside network, made from the same source.

**The lockbox** (Solidity; no owner, no upgrade, no pause):

| Function | Who may call it | What it does |
|---|---|---|
| `deposit` | the person | takes the tokens, numbers the deposit, records the amount that **arrived**, and passes a little of the network's own coin to the one-time address as fee money |
| `refund` | the depositor | pays back a deposit that is not counted |
| `take` | first the one-time address named in that deposit, afterwards anyone | counts the deposit, and answers "true". Called again, it answers "true" and changes nothing |
| `pay` | any paying address of the bridge | pays a withdrawal, once for each id, and answers "true" |

**The bridge** is two contracts on Midnight (Compact; no maintenance authority).

**The asker** is the contract people call when something must be signed. It keeps the
messenger's requests, and nothing else. It exists because the messenger's nodes read the
whole state of the contract that asks, and ignore it above 7 MiB
([transport.rs:18-22](https://github.com/sig-net/mpc/blob/bacdc5473790b499ef2ed9f7a217acfaa1e892a1/chain-signatures/chain-midnight/src/rpc/transport.rs#L18-L22)): anything it kept for ever would one day stop it, and a
stranger could make that day come soon.

| Circuit | Who may call it | What it does |
|---|---|---|
| `pair` | anyone, once, before the bridge is published | records its one token contract |
| `ask`, `withdraw`, `sendAgain` | as in the next table | calls the circuit of the same name on the token contract, stores the order it returns as a request, and has the messenger sign it |
| `clear` | anyone, after an hour | removes old requests, four at a time |

The asker calls the token contract, and not the other way round, because a contract knows
whom it calls, so nothing needs to be proved between them
([decision 2](../../adr/0002-the-asker-calls-the-token-contract.md)). Somebody who calls the token contract directly harms only
himself: a withdrawal is then recorded and not yet asked for, and anyone can ask for it.

**Someone has to clear.** Applications should do it with every request they send. A bridge
that nobody clears stops once it is full, until somebody does.

**The token contract** creates the token and keeps every permanent record. Its constructor works
out the key that answers are signed with, from the asker's address:

| Circuit | Who may call it | What it does |
|---|---|---|
| `ask` | whoever holds the deposit's secret; if it is lost, the depositor refunds | has the messenger sign `take` |
| `mint` | anyone, at any time | on an "executed" answer, creates the token for the Midnight address in the deposit, once |
| `withdraw` | the holder of the token | takes the token out of use and has the messenger sign `pay` |
| `sendAgain` | anyone | has the same payment signed again, from another one-time address |
| `changeAddress` | whoever holds the withdrawal's secret | changes where an unpaid withdrawal goes |

**How the lockbox knows an address is the bridge's.** Every one-time address comes from
the messenger's root key, the asking contract's address and a path ([kdf.rs:122-155](https://github.com/sig-net/mpc/blob/bacdc5473790b499ef2ed9f7a217acfaa1e892a1/signet-crypto/src/kdf.rs#L122-L155)), and
only the bridge can have anything signed for it ([indexer.rs:391-409](https://github.com/sig-net/mpc/blob/bacdc5473790b499ef2ed9f7a217acfaa1e892a1/chain-signatures/chain-midnight/src/indexer.rs#L391-L409)). The lockbox
repeats that calculation itself with the network's own `ecrecover`, so there is no list
and no registration.

**No setup key.** The lockbox's address is worked out before it exists, the bridge is
deployed with that address, then the lockbox is created and reads the asker's address.
Until it exists nothing can be created on Midnight, because a call to an address with no
contract returns nothing, not "true", and so gets no answer ([lib.rs:106-138](https://github.com/sig-net/mpc/blob/bacdc5473790b499ef2ed9f7a217acfaa1e892a1/chain-signatures/midnight-respond-codec/src/lib.rs#L106-L138)).

**What to check before using a bridge:** [one list for both designs](../../architecture.md#checking-a-bridge-before-using-it).

## Coming in

| Step | Who | What | If it stops here |
|---|---|---|---|
| 1 | the person's outside wallet | approve, then `deposit` with fee money | refund at once |
| 2 | nobody | wait for a final block | refund at once |
| 3 | any Midnight wallet, with the deposit's secret | `ask` | refund at once |
| 4 | anyone | send the signed `take` | refund, until it lands |
| 5 | the messenger | answers that it landed | ask again |
| 6 | anyone's Midnight wallet | `mint` | try again, no time limit |

## Going out

`withdraw`; fee money goes to the one-time address; the signed `pay` is sent; the
dollars arrive. If a payment did not land, anyone calls `sendAgain`. Several signed
payments for one withdrawal may exist at once: the lockbox pays the first and refuses
the rest.

## When something goes wrong

| What goes wrong | What happens |
|---|---|
| An answer is late or lost | ask again. Before counting that takes the deposit's secret; for a deposit already counted, anyone can, from an address of their own |
| An answer cannot be given | cannot happen: the messenger only ever calls the lockbox, whose functions answer "true" or fail |
| The token behaves oddly | the lockbox compares its balance before and after, both ways. A token that lies about balances hurts only its own holders |
| A stranger interferes | they can send, mint and pay for others, which helps. They cannot refund, redirect or block |
| The page closes, or the device is lost | before counting, the depositor's outside wallet refunds; without the deposit's secret nobody can finish it instead. After counting, everything needed is public |
| The fee money runs out | send more, or ask again from another address |
| The outside address refuses the money | the holder of the withdrawal's secret changes the address. **If that secret is lost as well, the withdrawal is stuck.** This is the one known gap in Q3 |
| The token is sent straight to the lockbox's address, not through `deposit` | lost. An application must never show that address as a place to send to |
| The messenger disappears | not counted: refunded. Counted: see [below](#what-it-does-not-protect-against) |

## Why nothing is created or paid twice

- **One deposit, one token.** The bridge keeps each deposit's number for ever.
- **Token or refund, never both.** `mint` needs `take` to have landed, and `take` and
  `refund` exclude each other inside one contract.
- **One withdrawal, one payment.** The lockbox keeps each paid id for ever. It does not
  depend on any answer, so a wrong one cannot make it pay twice.

## What a person does and pays

| | Coming in | Going out |
|---|---|---|
| Outside | two actions: approve, deposit (one with a wallet that batches) | one: send fee money |
| On Midnight | `ask` and `mint`, or none if an application that holds the deposit's secret does them | `withdraw` |
| Straight from an exchange | no: an exchange sends a plain transfer and cannot call `deposit` | the payment can go to an exchange's address |
| Outside fee, Ethereum | about 350,000 gas, measured in a local machine and rounded up ([the lockbox](#the-lockbox-in-a-local-machine)) | about 180,000 gas |
| Outside fee, Tron | about 20 to 30 TRX, estimated from the cost of one transfer ([Dwellir, 3 November 2026](https://www.dwellir.com/blog/tron-energy-usdt-transfers)) | not estimated |

## Ethereum and Tron

One source for both. On Ethereum a one-time address uses its own nonces, so a
stuck request blocks nobody else. On Tron there are none, and a signed payment dies when
it expires ([Tron docs](https://developers.tron.network/docs/tron-protocol-transaction), [Manager.java:850-863](https://github.com/tronprotocol/java-tron/blob/d0c6f76fc811345e82d0567b61f4528156345ab5/framework/src/main/java/org/tron/core/db/Manager.java#L850-L863)). The person's fee money to a new Tron address also
activates it. USDT on Tron returning "false" ([Sig Network's Tron example](https://github.com/sig-net/midnight-examples/blob/fe064a6d59a191c7265af1ca4aab357e2d0a4bc8/examples/tron-vault/docs/deposit.md?plain=1#L54-L61)) does not matter,
because balances are compared. Circle no longer issues USDC on Tron ([Circle](https://www.circle.com/blog/circle-is-discontinuing-support-for-usdc-on-the-tron-blockchain)).

## What it does not protect against

1. **The messenger disappears, or stops signing for this key version**
   ([kdf.rs:79-89](https://github.com/sig-net/mpc/blob/bacdc5473790b499ef2ed9f7a217acfaa1e892a1/signet-crypto/src/kdf.rs#L79-L89)). Every counted deposit is lost, and with it all the money
   behind the token.
2. **Somebody steals the messenger's key.** They can empty the lockbox, waiting deposits
   included if they count them first, and create tokens with nothing behind them.
3. **The token's issuer freezes the lockbox.** That token is stuck.
4. **Midnight stops accepting circuits of this age** ([Midnight docs, contract updatability](https://docs.midnight.network/guides/making-decision-on-contract-updatability)). With no
   maintenance authority the bridge cannot follow, and what is across is stuck.
5. **A fault in any of the contracts.** None can be fixed. There are three, in two
   languages, and all need an audit.
6. **A flood of requests.** Anybody can fill the asker for as long as they keep paying for
   it. In mpc-custody that takes [thousands within one hour](../mpc-custody/flows.md#a-stranger-floods-the-bridge); this design's requests
   are longer, so fewer. Requests are then
   ignored until old ones are cleared. Nothing is lost, and everybody waits.

A **limit** on counted money for each token bounds what sits in the lockbox at one
moment. It does not bound what a thief can take over time.

## Options left open

**A shorter wait before clearing.** With ten minutes and not an hour, a flood costs
six times as much for each hour ([N9](../../open-questions.md#for-sig-network)).

**Proving ownership with a ticket.** The mpc-custody design proves who owns a Midnight address
without any secret. Used for `changeAddress`, it should close the one known gap in Q3
above. Not sketched.

**A rescue that sleeps.** A committee named when the lockbox is created could pay people
out, but only after 180 days with no order from the bridge, a public notice, and 30 more
quiet days. Any order in that time puts it back to sleep. It covers the messenger
disappearing, and nothing else. Its dangers: a bridge nobody uses looks the same as a dead
one, and the committee must then be trusted to follow the public list. It cannot be added
later. A committee that can act while things work was rejected: the lockbox cannot see
Midnight, so whoever can stop a theft can also hold or take honest money.

## What has been checked

**Not checked:** the split into two contracts on Midnight, which was compiled and run only for
mpc-custody; a real proof, a real messenger, a real token, any public network, Tron.

The code behind the numbers below is not here yet. It comes, with a way to run it, together
with the rest of this specification.

### Circuit sizes

Measured with both roles in **one** contract on Midnight. As two contracts it has not been compiled. Compact
0.37.0, Sig Network's `Signet.compact` 0.27.0. Rows, and `k`, the power of two a proof needs. `initialise` is work that the constructor would do.

| Circuit | Ethereum | Tron |
|---|---|---|
| `initialise` | 32,254 (k 15) | 32,254 (k 15) |
| `ask` | 60,873 (k 16) | 66,487 (k 17) |
| `mint` | 75,479 (k 17) | 75,476 (k 17) |
| `withdraw` | 69,567 (k 17) | 75,187 (k 17) |
| `sendAgain` | 61,316 (k 16) | 66,950 (k 17) |
| `changeAddress` | 2,081 (k 13) | 2,081 (k 13) |

Its permanent records take 64 bytes for a used deposit and 159 for a withdrawal.

### Addresses and keys

The address check that the lockbox makes with `ecrecover` equals the calculation of an
independent library, on made-up inputs. The derivation itself is
[the same as in mpc-custody](../mpc-custody/messages.md#addresses-and-keys).

### The lockbox in a local machine

A Solidity 0.8.30 sketch: 122 lines, 3,943 bytes. Run in a local Ethereum machine with a
made-up messenger key and a test token, 30 checks pass, among them that a deposit is refunded
or counted and never both, and that a withdrawal is paid once. Gas there: `deposit` 148,423,
`take` 83,689, `pay` 109,174, before each transaction's own 21,000 and the real token's extra
work. The 30 checks include the rescue described [above](#options-left-open).

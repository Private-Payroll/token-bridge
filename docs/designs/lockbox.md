# Design: lockbox

A contract on the outside network holds the money. Status: **proposal, not built, not
chosen.** The other design is [direct](direct.md); both follow the same headings, and
[comparison.md](../comparison.md) sets them side by side. Words are defined in the
[requirements](../requirements.md#words-used-here).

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
([E18](../evidence.md#e18)): anything it kept for ever would one day stop it, and a
stranger could make that day come soon.

| Circuit | Who may call it | What it does |
|---|---|---|
| `pair` | anyone, once, before the bridge is published | records its one token contract |
| `ask`, `withdraw`, `sendAgain` | as in the next table | calls the circuit of the same name on the token contract, stores the order it returns as a request, and has the messenger sign it |
| `clear` | anyone, after an hour | removes old requests, four at a time |

The asker calls the token contract, and not the other way round, because a contract knows
whom it calls but cannot see who calls it. So nothing needs to be proved between them
([E23](../evidence.md#e23)). Somebody who calls the token contract directly harms only
himself: a withdrawal is then recorded and not yet asked for, and anyone can ask for it.

**Someone has to clear.** Applications should do it with every request they send. A bridge
that nobody clears stops at about 23,000 requests, until somebody does.

**The token contract** creates the token and keeps every permanent record:

| Circuit | Who may call it | What it does |
|---|---|---|
| `initialise` | anyone, once | works out its own answer key from its own address |
| `ask` | whoever holds the deposit's secret; if it is lost, the depositor refunds | has the messenger sign `take` |
| `mint` | anyone, at any time | on an "executed" answer, creates the token for the Midnight address in the deposit, once |
| `withdraw` | the holder of the token | takes the token out of use and has the messenger sign `pay` |
| `sendAgain` | anyone | has the same payment signed again, from another one-time address |
| `changeAddress` | whoever holds the withdrawal's secret | changes where an unpaid withdrawal goes |

**How the lockbox knows an address is the bridge's.** Every one-time address comes from
the messenger's root key, the asking contract's address and a path ([E1](../evidence.md#e1)), and
only the bridge can have anything signed for it ([E3](../evidence.md#e3)). The lockbox
repeats that calculation itself with the network's own `ecrecover`, so there is no list
and no registration.

**No setup key.** The lockbox's address is worked out before it exists, the bridge is
deployed with that address, then the lockbox is created and reads the asker's address.
Until it exists nothing can be created on Midnight, because a call to an address with no
contract returns nothing, not "true", and so gets no answer ([E7](../evidence.md#e7)).

**What to check before using a bridge.** The asker names this token contract, **and** the
token contract names this asker. Both have the published circuits and no maintenance
authority. The root key, the network and the lockbox's address are right. A wrong pair cannot
have anything signed. But a second token contract that names a real bridge's asker could
create look-alike tokens, with nothing behind them, so both directions matter.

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
| Outside fee, Ethereum | about 350,000 gas, measured in a local machine and rounded up ([S4](../evidence.md#s4)) | about 180,000 gas |
| Outside fee, Tron | about 20 to 30 TRX, estimated from the cost of one transfer ([E31](../evidence.md#e31)) | not estimated |

## Ethereum and Tron

One source for both. On Ethereum a one-time address uses its own account numbers, so a
stuck request blocks nobody else. On Tron there are none, and a signed payment dies when
it expires ([E32](../evidence.md#e32)). The person's fee money to a new Tron address also
activates it. USDT on Tron returning "false" ([E17](../evidence.md#e17)) does not matter,
because balances are compared. Circle no longer issues USDC on Tron ([E33](../evidence.md#e33)).

## What it does not protect against

1. **The messenger disappears, or stops signing for this key version**
   ([E2](../evidence.md#e2)). Every counted deposit is lost, and with it all the money
   behind the token.
2. **Somebody steals the messenger's key.** They can empty the lockbox, waiting deposits
   included if they count them first, and create tokens with nothing behind them.
3. **The token's issuer freezes the lockbox.** That token is stuck.
4. **Midnight stops accepting circuits of this age** ([E21](../evidence.md#e21)). With no
   maintenance authority the bridge cannot follow, and what is across is stuck.
5. **A fault in any of the contracts.** None can be fixed. There are three, in two
   languages, and all need an audit.
6. **A flood of requests.** Anybody can fill the asker for as long as they keep paying for
   it: about 23,000 requests within one hour ([S6](../evidence.md#s6)). Requests are then
   ignored until old ones are cleared. Nothing is lost, and everybody waits.

A **limit** on counted money for each token bounds what sits in the lockbox at one
moment. It does not bound what a thief can take over time.

## Options left open

**A shorter wait before clearing.** With ten minutes and not an hour, a flood needs about
38 requests a second ([N9](../open-questions.md#for-sig-network)).

**Proving ownership with a ticket.** The direct design proves who owns a Midnight address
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

Circuit sizes, of an earlier sketch with one contract on Midnight
([S1](../evidence.md#s1)), the derivations ([S3](../evidence.md#s3)), and
the lockbox's own rules in a local Ethereum machine ([S4](../evidence.md#s4)).
**Not checked:** the split into two contracts on Midnight, which was compiled only for
the direct design; a real proof, a real messenger, a real token, any public network, Tron.

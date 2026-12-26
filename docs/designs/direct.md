# Design: direct

No contract on the outside network. Status: **proposal, not built, not chosen.** The
other design is [lockbox](lockbox.md); both follow the same headings, and
[comparison.md](../comparison.md) sets them side by side. Words are defined in the
[requirements](../requirements.md#words-used-here).

## In short

Dollars go to plain addresses that belong to the bridge and that only the messenger can
sign for. Each person has a deposit address of their own, worked out from their Midnight
address, so there is no secret to lose. This design **accepts that the messenger must
keep working**: if it disappears, everything outside is lost. While it works, no single
lost answer, odd token or stranger should be able to strand the money.

## Where the money is

Every address below is worked out from the messenger's root key, the address of the
bridge's asking contract and a path ([E1](../evidence.md#e1)), and only the bridge can have anything signed for it
([E3](../evidence.md#e3)).

| Address | Holds | What the bridge will ever ask to have signed for it |
|---|---|---|
| a person's **deposit address** | what they send in, and a little fee money | a transfer to the main address, asked by anyone; or a transfer anywhere, asked only by the owner of the Midnight address |
| the **main address** | all counted money | permission for a lane to spend (an unlimited `approve`). Never a payment |
| a **lane**, one for each person or company that pays out | only fee money | a payment out of the main address (`transferFrom`), for a withdrawal the bridge has on record |

## The parts

The bridge is two contracts on Midnight (Compact; no maintenance authority), one pair for
each outside network.

**The asker** is the contract people call when something must be signed. It keeps the
messenger's requests, and nothing else. It exists because the messenger's nodes read the
whole state of the contract that asks, and ignore it above 7 MiB
([E18](../evidence.md#e18)): anything it kept for ever would one day stop it, and a
stranger could make that day come soon.

| Circuit | Who may call it | What it does |
|---|---|---|
| `pair` | anyone, once, before the bridge is published | records its one token contract |
| `count`, `openLane`, `withdraw`, `sendOut`, `sendAgain` or `remind` | as in the next table | calls the circuit of the same name on the token contract, stores the order it returns as a request, and has the messenger sign it |
| `clear` | anyone, after an hour | removes old requests, four at a time |

The asker calls the token contract, and not the other way round, because a contract knows
whom it calls but cannot see who calls it. So nothing needs to be proved between them
([E23](../evidence.md#e23)). Somebody who calls the token contract directly harms only
himself: a withdrawal is then recorded and not yet asked for, and anyone can ask for it.

**Someone has to clear.** Applications should do it with every request they send. A bridge
that nobody clears stops at about 23,000 requests, until somebody does.

**The token contract** creates the token and keeps every permanent record. It is created
with a fixed list of tokens: for each, what its transfer returns and the smallest amount
that can be counted. A token may be listed only if a transfer that does not move the full
amount **fails**, and does not just return "false"; otherwise anybody could create tokens
from nothing.

| Circuit | Who may call it | What it does |
|---|---|---|
| `initialise` | anyone, once | works out the bridge's answer key and main address |
| `count` | anyone | has a deposit address send an amount of a listed token, not below its smallest, to the main address |
| `mint` | anyone, at any time | on an "executed" answer, creates the token for the Midnight address that deposit address belongs to, once |
| `ticket`, then `sendOut` | the owner of the Midnight address | sends **any** token from their deposit address to an outside address they name. This is the way back before counting |
| `openLane` | anyone | has the main address allow a lane to spend one token |
| `withdraw` | the holder of the token, with their lane's secret | takes the token out of use, records the payment and a Midnight address to return to, and has the lane pay |
| `sendAgain` (Ethereum) | anyone | the same payment again, at the same account number, with higher fees |
| `remind` (Tron) | anyone | announces the same payment request again |
| `finish` | anyone | closes a withdrawal that was paid; if it failed, creates the token again for the return address |

**How the bridge knows who owns a Midnight address.** `ticket` sends one unit of a
special token to that address, tied to one outside destination and an end time. `sendOut`
takes it back. Only the owner can spend it, so no secret is needed. **Anyone can make a
ticket, also one that names their own destination, so a ticket nobody asked for must never
be passed on:** until it ends, whoever holds it can send that deposit address's money to
the destination it names. An application makes and uses one in a single sitting.

**Why lanes.** If the main address paid out directly, every payment on Ethereum would
wait in one queue of account numbers, and a stranger could stand in front with payments
nobody funds. On Tron there is no queue, but strangers could burn a shared store of fee
money. With lanes, a person waits only for their own payments. Opening the first lane is
the exception: there people do compete at the main address, and a stranger can burn fee
money standing there; on Tron nothing fully prevents that. Losing a lane's secret
costs the fee money on it; the next withdrawal uses a new lane.

**One deposit address for each Midnight address.** It also takes a number, 0 unless the
person asks for another, so that it can always be worked out again.

**No setup key.** The addresses are worked out by the bridge itself, in the circuit
([E22](../evidence.md#e22)).

**What to check before using a bridge.** The asker names this token contract, **and** the
token contract names this asker. Both have the published circuits and no maintenance
authority. The root key, the network and the token list are right. A wrong pair cannot
have anything signed. But a second token contract that names a real bridge's asker could
create look-alike tokens, with nothing behind them, so both directions matter.

## Coming in

| Step | Who | What | If it stops here |
|---|---|---|---|
| 1 | the person | sends the tokens to their deposit address: one plain transfer | the owner sends them back with `sendOut` |
| 2 | nobody | wait for a final block | the same |
| 3 | anyone's Midnight wallet | `count` | the same |
| 4 | anyone | send fee money and the signed transfer, together | the same, until it lands |
| 5 | the messenger | answers that it landed | ask again |
| 6 | anyone's Midnight wallet | `mint` | try again, no time limit |

## Going out

The first time, a lane is opened for each token: `openLane`, a little fee money to the
main address, and a wait for it to land. After that: `withdraw`, fee money to the lane,
the signed payment is sent, the dollars arrive. An application asks for `withdraw` only
after it has seen that the lane is open.

## When something goes wrong

| What goes wrong | What happens |
|---|---|
| An answer is late or lost | anyone asks again. If an Ethereum transaction had **already landed**, exactly that request must be asked again, with its own fees, and its original signature posted to the messenger's Responder. The code supports this ([E24](../evidence.md#e24)); we have not run it ([N5](../open-questions.md#for-sig-network)) |
| An answer cannot be given | cannot happen for a listed token that keeps returning what it returns today. One 32-byte word is declared as `uint256`, which accepts any value; nothing is declared for a token that returns nothing ([E7](../evidence.md#e7)). The bridge checks only the signed outcome ([E13](../evidence.md#e13)), never the value |
| The token behaves oddly | a token that is not listed cannot be counted, and `sendOut` returns it. A listed token that starts to take a cut leaves the main address short: see [below](#what-it-does-not-protect-against) |
| A stranger interferes | they can burn the fee money that stands at an address, all of it, and delay a person by getting in first, for example by counting part of a deposit so that a request for the whole fails. They cannot move the money anywhere but where it was going. Repeating it costs them a Midnight transaction each time. So: send the fee money and the transaction together, and leave none standing. On Ethereum one private bundle prevents it; on Tron nothing does fully |
| The page closes, or the device is lost | everything needed is public except the lane's secret, and that is not needed to finish. `mint` and `finish` need the exact fields of the request. After `clear` these are only in Midnight's history, so an application should keep them, and mint soon |
| The fee money runs out | on Ethereum anyone sends more, or sends again with higher fees. On Tron the payment expires, `finish` returns the token, and the person withdraws again |
| The outside address refuses the money | the payment fails, and `finish` returns the token |
| The token is sent to the main address directly | lost. An application must never show that address |
| The token is sent on another network | stuck: the messenger's nodes serve one Ethereum network each ([E9](../evidence.md#e9)) |
| The messenger disappears | everything outside is lost, counted or not, and so is whatever people go on sending until it is noticed. An application should show no deposit address when it has seen no recent answer |

## Why nothing is created or paid twice

- **One deposit, one token.** An answer names one exact transaction
  ([E14](../evidence.md#e14)), and the bridge keeps each one it has used for ever.
- **Token or `sendOut`, never both.** Both take the money from the same address, and the
  outside network allows it once.
- **One withdrawal, one payment, on Ethereum.** A withdrawal owns one account number of
  its lane. Every attempt uses that number, and Ethereum accepts a number once. The messenger's
  nodes follow the same rule ([E8](../evidence.md#e8)).
- **One withdrawal, one payment, on Tron.** There is one signed payment, never a second.
  It lands before it expires, or never.
- **The token returns only if the payment cannot land:** it failed, or on Tron it
  expired without landing ([E11](../evidence.md#e11)).
- **An answer fits one withdrawal only.** Two equal withdrawals from one lane differ in
  their account number, or on Tron in their expiry, and `finish` compares it.

## What a person does and pays

| | Coming in | Going out |
|---|---|---|
| Outside | one plain transfer, and fee money, which can come from anybody | send fee money |
| On Midnight | nothing, if an application calls `count` and `mint` | `withdraw` |
| Straight from an exchange | yes, by design. The person first needs a Midnight address, and the deposit address shown for the right network. Somebody must send a little ETH or TRX to that address as well. Not tried with any exchange | the payment can go to an exchange's address |
| Outside fee, Ethereum | about 150,000 gas: two token transfers and one of ETH. From typical figures, not measured | about 90,000 gas, and about 70,000 once for each token to open a lane. The same |
| Outside fee, Tron | about 15 to 25 TRX, estimated from the cost of one transfer ([E31](../evidence.md#e31)) | not estimated |

## Ethereum and Tron

| | Ethereum | Tron |
|---|---|---|
| a payment that does not land | stays valid; sent again at the same number | expires within 24 hours ([E32](../evidence.md#e32)), then the token returns |
| sending again | anyone, with higher fees | withdraw again |
| USDT's answer | returns nothing ([E30](../evidence.md#e30)) | returns "false" when it worked ([E17](../evidence.md#e17)); accepted, because the value is not read |
| leftover fee money | should not be left: anyone can burn it | the same; TRX cannot be sent back, because plain TRX transfers cannot be signed ([E10](../evidence.md#e10)) |

The two need different circuits for paying again and finishing. The rest is one source.

## What it does not protect against

1. **The messenger disappears, or stops signing for this key version**
   ([E2](../evidence.md#e2)). Everything outside is lost, deposits not yet counted
   included. This design accepts that.
2. **Somebody steals the messenger's key.** They can take everything at every address,
   and create tokens with nothing behind them.
3. **The token's issuer freezes the main address.** That token is stuck. A frozen lane
   or deposit address affects only its owner.
4. **Midnight stops accepting circuits of this age** ([E21](../evidence.md#e21)). With no
   maintenance authority the bridge cannot follow, and what is across is stuck.
5. **A fault in the contracts.** They cannot be fixed. Both are on Midnight, in one
   language, and need an audit.
6. **A listed token starts taking a cut.** USDT on Ethereum has that switch, below 0.20%
   and 50 USDT for each transfer ([E30](../evidence.md#e30)). The bridge cannot see what
   arrived, so each deposit after that leaves it short by the cut, and the last people out
   bear it unless somebody pays the difference in.
7. **A wrong "never landed" answer on Tron.** The bridge would return the token although
   the payment was made. Each node judges from the one Tron endpoint it is set up with
   ([N2](../open-questions.md#for-sig-network)).
8. **A flood of requests.** Anybody can fill the asker for as long as they keep paying for
   it: about 23,000 requests within one hour ([S6](../evidence.md#s6)). Requests are then
   ignored until old ones are cleared. Nothing is lost, and everybody waits.

There is **no limit on the total** that the contract can enforce. One was sketched and
removed: a running total makes everybody who uses the same token collide, and it could
only be checked before the money moved, not after.

## Options left open

**A shorter wait before clearing.** With ten minutes and not an hour, a flood needs about
38 requests a second ([N9](../open-questions.md#for-sig-network)).

**No way back before counting.** `ticket` and `sendOut` could go: a person would count and
then withdraw. Two circuits fewer. The cost: a token that is not listed, or too small an
amount, would be lost at a deposit address.

**`count` only with a ticket.** Strangers could then waste nobody's fees, but nobody else
could finish a deposit for a person either.

## What has been checked

Circuit sizes ([S2](../evidence.md#s2)), the derivations ([S3](../evidence.md#s3)), the
rules for creating, paying and returning in a small model with strangers, failures and
lost answers ([S5](../evidence.md#s5)), and the storage each record takes
([S6](../evidence.md#s6)). **Not checked:** a real proof, a real messenger, a real token,
any public network, the two contracts running together, `ticket`, `openLane` and fee money
in the model, a signature posted again after a lost answer, and what each token does when
a transfer fails.

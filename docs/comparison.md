# The two designs side by side

The same questions and the same failures, for the [lockbox](designs/lockbox.md) and the
[direct](designs/direct.md) design. Requirements Q1 to Q8 are
[here](requirements.md#what-must-hold).

## The difference in one paragraph

Both designs give the messenger, Sig Network, the power to move all the money that stands
behind the token. The lockbox adds a small contract on the outside network, so that a
deposit can come back without the messenger until it is counted, and so that a rescue and
a limit are possible. The direct design leaves that contract out. It is written in one
language with nothing outside Midnight, costs less to use, and can be paid straight from an exchange. In return it relies on
the messenger for every step.

## Why not use an existing vault

Sig Network publishes example vaults that work without an outside contract. They are the
starting point for the direct design. They are labelled as examples, and some of their
actions are reserved to whoever deployed them ([E16](evidence.md#e16)), which Q5 rules
out. Anybody may ask Sig Network from a contract of their own ([E15](evidence.md#e15)).

## The same failures

| What goes wrong | Lockbox | Direct |
|---|---|---|
| **The messenger disappears** | not counted: refunded. Counted: lost, unless the sleeping rescue was chosen and its members act honestly | everything lost |
| **The messenger's key is stolen** | everything can be taken, and false tokens created | the same |
| **One answer is late or lost** | ask again | ask again; if an Ethereum transaction had already landed, one more step, not confirmed yet |
| **One answer cannot be given** | cannot happen | cannot happen for a listed token that keeps its form |
| **A token behaves oddly** | any token works; what arrived is what counts | only listed tokens; others go back. A new cut on a listed token leaves the bridge short |
| **A stranger interferes** | cannot cost anybody anything known | can burn fee money that stands at an address, and delay a person by getting in first, again and again |
| **A stranger floods the bridge with requests** | everybody waits while the flood is paid for | the same |
| **The page closes, the device is lost** | not counted: refund, and nobody else can finish it if the deposit's secret is lost. Counted: anyone can finish | anyone can finish |
| **A withdrawal's address refuses the money** | change the address, with a secret. Secret lost too: stuck | the token returns by itself |
| **An issuer freezes the bridge's money** | that token is stuck | the same |
| **Midnight stops accepting old circuits** | what is across is stuck; not counted: refunded | everything stuck |
| **A fault in the contracts** | three contracts that cannot be fixed, in two languages | two contracts that cannot be fixed, in one language |
| **Money sent to the bridge's own address by mistake** | lost | lost |

## The requirements

| | Lockbox | Direct |
|---|---|---|
| Q1 backed | yes | yes, if every listed token fails when it does not move the full amount, and until one starts taking a cut |
| Q2 paid once | yes, checked by the bridge and again by the lockbox | yes, by the bridge and the outside network's own rules |
| Q3 never stuck while the messenger is healthy | yes, with one known gap: the address refuses the money **and** the secret is lost | yes, if the step for a lost answer is confirmed. A stranger who keeps getting in first can keep delaying a deposit, on Tron above all |
| Q4 disappearance stated | uncounted deposits return | everything is lost |
| Q5 no keys | yes. The rescue, if chosen, is a stated exception | yes |
| Q6 no service needed | yes | yes |
| Q7 strangers | waste their own money | can burn the fee money standing at an address, about $0.02 to $2 if only one fee is sent at a time, and all of it if more is left |
| Q8 checkable | yes | yes, except that a cut taken by a token has to be watched for |

## Using it

| | Lockbox | Direct |
|---|---|---|
| Straight from an exchange | no | yes, by design; not tried |
| Outside actions, paying in | approve and deposit, from a wallet that can call a contract | one plain transfer, plus fee money that anybody can send |
| Outside fee in, Ethereum | about 350,000 gas (measured locally) | about 150,000 gas (typical figures) |
| Outside fee out, Ethereum | about 180,000 gas (measured locally) | about 90,000 gas, and 70,000 once for each token (typical figures) |
| Outside fee in, Tron | about 20 to 30 TRX (estimate) | about 15 to 25 TRX (estimate) |
| The first withdrawal | the same as any other | waits for a lane to open first |
| Tokens | any | a list fixed when the bridge is created |
| A limit on the total | enforced by the lockbox, at one moment | none |

## Building it

| | Lockbox | Direct |
|---|---|---|
| Contracts to write and audit | three: two in Compact, and about 122 lines of Solidity | two, in Compact |
| Circuits | about 11, the largest k 17 | 16, the largest k 17 |
| Devices of its own | the outside contract, a secret for each deposit and withdrawal | lanes, tickets, a fixed token list |
| Life of one bridge | no end known from the messenger's limit, as long as somebody clears old requests | the same |
| Rests on something nobody has confirmed | little | the step for a lost answer; how each listed token fails; the token list keeping its form |

## Where the lockbox is really safer

1. **Money on its way in when the messenger disappears.** It returns. How much is that?
   What was not counted yet, and everything people go on sending until they notice. For a
   bridge that holds $1 million and takes in $50,000 a day, that is about $500 if the
   silence is noticed at once, and $50,000 if it takes a day. The $1 million is lost in
   both designs. In a long outage that ends, a lockbox deposit can leave at once; a direct
   one waits.
2. **It makes a rescue possible.** Only a contract on the outside network can wait out a
   long silence and then let a named committee pay people. This, not the refund, is what
   could save the $1 million.
3. **Odd tokens and lost answers.** It compares balances, and it can be asked again.
4. **It can enforce a limit,** so a bridge can start small.
5. **Fee money.** A secret guards each address, so a stranger cannot burn it.
6. **A wrong "never landed" answer on Tron.** The lockbox keeps its own list of what it
   paid. The direct design has to believe the answer, and would return a token for a
   payment that was made.

## Where it only looks safer

1. **A stolen messenger key.** The lockbox obeys the same signature. It falls in the same
   minutes.
2. **"Our own contract holds the money."** Nobody can pause or repair it. It is one more
   place for a fault, not a second lock.
3. **Paying twice, with true answers.** Both designs prevent it. The lockbox checks it a
   second time, which helps only if the bridge has a fault or an answer is wrong.
4. **The refund as a protection for everybody.** It protects deposits in their first
   minutes, and nobody after that.

## Recommendation

**Direct, if the messenger is accepted as reliable. Lockbox with the rescue, if it is
not.** A lockbox without the rescue sits between the two: it costs one more contract, in
another language, and when the messenger disappears it saves what was on its way, not
what the bridge holds.

Two things stand under this recommendation. The direct design needs Sig Network to confirm
the cure for a lost answer ([N5](open-questions.md#for-sig-network)). And both designs now
rest on two contracts on Midnight working together, which we have compiled and never run.

What would change this:

| If | Then |
|---|---|
| independent members agree to run the sleeping rescue | lockbox, because only it can hold one |
| Sig Network says the cure for a lost answer does not work ([N5](open-questions.md#for-sig-network)) | lockbox, until there is another cure |
| the bridge must be able to start under an enforced limit | lockbox, unless a limit that does not make people collide is found ([M5](open-questions.md#for-midnight)) |
| tokens beyond a short fixed list are needed | lockbox |
| USDT switches on its fee | lockbox for USDT |
| Sig Network offers an answer for unreadable returns ([N4](open-questions.md#for-sig-network)) | direct, more strongly |
| a second, independent messenger exists ([A1](open-questions.md#for-anyone)) | neither as drawn: start again with two |

This is a recommendation for discussion. **No choice has been made.**

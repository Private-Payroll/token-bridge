# The two designs side by side

The same questions and the same failures, for the [lockbox](designs/lockbox/README.md) and the
[mpc-custody](designs/mpc-custody/README.md) design. Requirements Q1 to Q8 are
[here](requirements.md#what-must-hold).

![Side by side. Lockbox: a deposit waits in a contract on the outside network, from which its owner can take it back until it is counted. mpc-custody: a deposit waits at an address that only Sig Network's signers can sign for. On Midnight both have the same two contracts.](designs/side-by-side.svg)

## The difference in one paragraph

Both designs give the messenger, Sig Network, the power to move all the money that stands
behind the token. The lockbox adds a small contract on the outside network, so that a
deposit can come back without the messenger until it is counted, and so that a rescue and
a limit are possible. The mpc-custody design leaves that contract out. It is written in one
language with nothing outside Midnight, costs less to use, and can be paid straight from an exchange. In return it relies on
the messenger for every step.

## Why not use an existing vault

Sig Network publishes example vaults that work without an outside contract. They are the
starting point for the mpc-custody design. They are labelled as examples, and some of their
actions are reserved to whoever deployed them ([README](https://github.com/sig-net/midnight-examples/blob/fe064a6d59a191c7265af1ca4aab357e2d0a4bc8/README.md?plain=1#L40-L41), [erc20-vault.compact:195-213](https://github.com/sig-net/midnight-examples/blob/fe064a6d59a191c7265af1ca4aab357e2d0a4bc8/examples/erc20-vault/contract/src/erc20-vault.compact#L195-L213), [:539-541](https://github.com/sig-net/midnight-examples/blob/fe064a6d59a191c7265af1ca4aab357e2d0a4bc8/examples/erc20-vault/contract/src/erc20-vault.compact#L539-L541), [:634-635](https://github.com/sig-net/midnight-examples/blob/fe064a6d59a191c7265af1ca4aab357e2d0a4bc8/examples/erc20-vault/contract/src/erc20-vault.compact#L634-L635)). None of that is hidden, and it suits an example. Q5 rules it
out here. Anybody may ask Sig Network from a contract of their own ([signet-signer.compact:30-43](https://github.com/sig-net/midnight-integration/blob/9f7aae02a4d880b6d947bd551c96bf68fac9dbdb/packages/signet-signer/src/signet-signer.compact#L30-L43)).

| | Their example | mpc-custody |
|---|---|---|
| The Signer, the form of a request, the check of an answer | theirs | the same, unchanged |
| Paying out | from the vault's one address. The contract hands out its nonces without collisions ([the erc20-vault's two counters](https://github.com/sig-net/midnight-examples/blob/fe064a6d59a191c7265af1ca4aab357e2d0a4bc8/examples/erc20-vault/docs/contention-handling.md?plain=1#L26-L50)). One that cannot land holds up the rest until the deployer replaces it ([nonce replacement](https://github.com/sig-net/midnight-examples/blob/fe064a6d59a191c7265af1ca4aab357e2d0a4bc8/examples/erc20-vault/docs/contention-handling.md?plain=1#L318-L349)) | from [a lane for each person](adr/0010-a-lane-for-each-person.md). No common queue and no deployer, for one approval more |
| An old answer used again | refused by the height of the outside block, and everything is forgotten when a request closes ([the erc20-vault's two counters](https://github.com/sig-net/midnight-examples/blob/fe064a6d59a191c7265af1ca4aab357e2d0a4bc8/examples/erc20-vault/docs/contention-handling.md?plain=1#L26-L50)) | every used deposit is [remembered](adr/0008-remember-every-used-deposit.md) |
| Permanent records in the contract that asks | none | none there: [two contracts](adr/0001-two-contracts-on-midnight.md) |
| Who may finish | whoever holds the request's secret ([contention-handling.md:80-86](https://github.com/sig-net/midnight-examples/blob/fe064a6d59a191c7265af1ca4aab357e2d0a4bc8/examples/erc20-vault/docs/contention-handling.md?plain=1#L80-L86)) | anybody |
| Compiler | [0.38.0-rc.1](https://github.com/sig-net/midnight-examples/blob/fe064a6d59a191c7265af1ca4aab357e2d0a4bc8/README.md?plain=1#L221), not final | 0.37.0 |

## The same failures

Each has a diagram in the mpc-custody design: [flows](designs/mpc-custody/flows.md). The lockbox's are being written.

| What goes wrong | Lockbox | mpc-custody |
|---|---|---|
| **The messenger disappears** | not counted: refunded. Counted: lost, unless the sleeping rescue was chosen and its members act honestly | everything lost |
| **The messenger's key is stolen** | everything can be taken, and false tokens created | the same |
| **One answer is late or lost** | ask again | ask again; if an Ethereum transaction had already landed, one more step, not confirmed yet |
| **One answer cannot be given** | cannot happen | cannot happen for a listed token that keeps its form |
| **A token behaves oddly** | any token works; what arrived is what counts | only listed tokens; others go back. A new cut on a listed token leaves the bridge short |
| **A stranger interferes** | cannot cost anybody anything known | can burn fee money that stands at an address, and delay a person by getting in first, again and again |
| **A stranger floods the bridge with requests** | everybody waits while the flood is paid for | the same |
| **The page closes, the device is lost** | not counted: refund, and nobody else can finish it if the deposit's secret is lost. Counted: anyone can finish | anyone can finish |
| **A withdrawal's address refuses the money** | change the address, with a secret. Secret lost too: stuck | the token returns by itself. **But USDT on Ethereum does not refuse an address its issuer has blocked:** the money goes there and is out of reach, in both designs |
| **An issuer freezes the bridge's money** | that token is stuck | the same, and strangers can [move uncounted USDT into the frozen address](designs/mpc-custody/flows.md#an-issuer-freezes-the-bridges-money) |
| **Midnight stops accepting old circuits** | what is across is stuck; not counted: refunded | everything stuck |
| **A fault in the contracts** | three contracts that cannot be fixed, in two languages | two contracts that cannot be fixed, in one language |
| **Money sent to the bridge's own address by mistake** | lost | lost |

## The requirements

| | Lockbox | mpc-custody |
|---|---|---|
| Q1 backed | yes | yes, if every listed token fails when it does not move the full amount, and until one starts taking a cut |
| Q2 paid once | yes, checked by the bridge and again by the lockbox | yes, by the bridge and the outside network's own rules |
| Q3 never stuck while the messenger is healthy | yes, with one known gap: the address refuses the money **and** the secret is lost | yes, if the step for a lost answer is confirmed. A stranger who keeps getting in first can keep delaying a deposit, on Tron above all |
| Q4 disappearance stated | uncounted deposits return | everything is lost |
| Q5 no keys | yes. The rescue, if chosen, is a stated exception | yes |
| Q6 no service needed | yes | yes |
| Q7 strangers | waste their own money | can burn the fee money standing at an address, roughly $0.02 to $2 by our estimate if only one fee is sent at a time, and all of it if more is left |
| Q8 checkable | yes | yes, except that a cut taken by a token has to be watched for |

## Using it

| | Lockbox | mpc-custody |
|---|---|---|
| Straight from an exchange | no | yes, by design; not tried |
| Outside actions, paying in | approve and deposit, from a wallet that can call a contract | one plain transfer, plus fee money that anybody can send |
| Outside fee in, Ethereum | about 350,000 gas (measured locally, code not here yet) | about 150,000 gas (typical figures) |
| Outside fee out, Ethereum | about 180,000 gas (the same) | about 90,000 gas, and 70,000 once for each token (typical figures) |
| Outside fee in, Tron | about 20 to 30 TRX (estimate from [Dwellir, 3 November 2026](https://www.dwellir.com/blog/tron-energy-usdt-transfers)) | about 15 to 25 TRX (the same) |
| The first withdrawal | the same as any other | waits for a lane to open first |
| Tokens | any | a list fixed when the bridge is created |
| A limit on the total | enforced by the lockbox, at one moment | none. [A soft one](designs/mpc-custody/README.md#options-left-open) is possible |

## Building it

| | Lockbox | mpc-custody |
|---|---|---|
| Contracts to write and audit | three: two in Compact, and about 122 lines of Solidity (not here yet) | two, in Compact |
| Circuits | about 11, the largest k 17 (code not here yet) | 16, the largest k 17 ([sizes](designs/mpc-custody/contracts.md#sizes)) |
| Devices of its own | the outside contract, a secret for each deposit and withdrawal | lanes, tickets, a fixed token list |
| Life of one bridge | no end known from the messenger's limit, as long as somebody clears old requests | the same |
| Rests on something nobody has confirmed | little | the step for a lost answer; how each listed token fails; the token list keeping its form |

## Where the lockbox is really safer

1. **Money on its way in when the messenger disappears.** It returns. How much is that?
   What was not counted yet, and everything people go on sending until they notice. For a
   bridge that holds $1 million and takes in $50,000 a day, that is about $500 if the
   silence is noticed at once, and $50,000 if it takes a day. The $1 million is lost in
   both designs. In a long outage that ends, a lockbox deposit can leave at once; an
   mpc-custody one waits.
2. **It makes a rescue possible.** Only a contract on the outside network can wait out a
   long silence and then let a named committee pay people. This, not the refund, is what
   could save the $1 million.
3. **Odd tokens and lost answers.** It compares balances, and it can be asked again.
4. **It can enforce an exact limit,** so a bridge can start small.
5. **Fee money.** A secret guards each address, so a stranger cannot burn it.
6. **A wrong "never landed" answer on Tron.** The lockbox keeps its own list of what it
   paid. The mpc-custody design has to believe the answer, and would return a token for a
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

**mpc-custody, if the messenger is accepted as reliable. Lockbox with the rescue, if it is
not.** A lockbox without the rescue sits between the two: it costs one more contract, in
another language, and when the messenger disappears it saves what was on its way, not
what the bridge holds.

Two things stand under this recommendation. The mpc-custody design needs the cure for a lost
answer to be run against Sig Network's own code, and confirmed ([N5](open-questions.md#for-sig-network)).
Nobody has done that yet. And both designs rest on two contracts on Midnight working together. We have run that for mpc-custody in a
[local machine](../experiments/mpc-custody-contracts/README.md), and never on a network.

What would change this:

| If | Then |
|---|---|
| independent members agree to run the sleeping rescue | lockbox, because only it can hold one |
| Sig Network says the cure for a lost answer does not work ([N5](open-questions.md#for-sig-network)) | lockbox, until there is another cure |
| the bridge must be able to start under an exact limit | lockbox. A [soft limit](designs/mpc-custody/README.md#options-left-open) is possible in mpc-custody |
| tokens beyond a short fixed list are needed | lockbox |
| USDT switches on its fee | lockbox for USDT |
| Sig Network offers an answer for unreadable returns ([N4](open-questions.md#for-sig-network)) | mpc-custody, more strongly |
| a second, independent messenger exists ([A1](open-questions.md#for-anyone)) | neither as drawn: start again with two |

This is a recommendation for discussion. **No choice has been made.**

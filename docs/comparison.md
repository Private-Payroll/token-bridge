# The two designs side by side

The same questions and the same failures, for the [lockbox](designs/lockbox/README.md) and the
[mpc-custody](designs/mpc-custody/README.md) design. Requirements Q1 to Q8 are
[here](requirements.md#what-must-hold).

![Side by side. Lockbox: a deposit waits in a contract on the outside network, from which its owner can take it back until it is counted. mpc-custody: a deposit waits at an address that only Sig Network's signers can sign for. On Midnight both have the same two contracts.](designs/side-by-side.svg)

## The difference in one paragraph

Both designs give the messenger, Sig Network, the power to move all the money that stands
behind the token. The lockbox adds a small contract on the outside network, so that a
deposit can come back without the messenger until it is counted, so that no payment rests on
an answer, and so that a limit and a rescue are possible. The mpc-custody design leaves that contract out. It is written in one
language with nothing outside Midnight, costs a third to a half as much to use, and can be paid straight from an exchange. In return it relies on
the messenger for every step, and on true answers and well-behaved tokens for its books.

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

Each has a diagram in each design: [lockbox](designs/lockbox/flows.md), [mpc-custody](designs/mpc-custody/flows.md).

| What goes wrong | Lockbox | mpc-custody |
|---|---|---|
| **The messenger disappears** | not counted: [refunded](designs/lockbox/flows.md#the-messenger-disappears). Counted: lost, unless the sleeping rescue was built in and its members act honestly | [everything lost](designs/mpc-custody/flows.md#the-messenger-disappears) |
| **The messenger's key is stolen** | everything can be taken, and false tokens created | the same |
| **One answer is late or lost** | [ask again](designs/lockbox/flows.md#an-answer-is-late-or-lost). An answer about a payment is never needed | [ask again](designs/mpc-custody/flows.md#an-answer-is-late-or-lost); if an Ethereum transaction had already landed, one more step, not confirmed yet. Needed for a payment that failed, too |
| **One answer cannot be given** | cannot happen | cannot happen for a listed token that keeps its form |
| **A token behaves oddly** | [each token has books of its own](designs/lockbox/contracts.md#what-an-odd-token-does-to-it); what arrived is what counts. If an issuer destroys money, nobody new pays for it | [only listed tokens](designs/mpc-custody/flows.md#a-token-behaves-oddly); others go back. A new cut on a listed token, or an issuer who destroys money, leaves the bridge short, and people who come later share the loss |
| **A stranger interferes** | can fill the limit with money of his own, so that new deposits wait or go back, and an order on its way costs its fee for nothing. [Nothing else](designs/lockbox/flows.md#a-stranger-interferes) that we know | can burn fee money that stands at an address, and [delay a person](designs/mpc-custody/flows.md#a-stranger-interferes) by getting in first, again and again |
| **A stranger floods the bridge with requests** | [everybody waits](designs/shared.md#a-stranger-floods-the-bridge) while the flood is paid for | the same |
| **The page closes, the device is lost** | not counted: refund with the outside wallet, and nobody else can finish it if the deposit's secret is lost. Counted: anyone can finish | anyone can finish, from the start |
| **A withdrawal's address refuses the money** | [the owner names another](designs/lockbox/flows.md#the-outside-address-refuses-the-money) with the Midnight wallet | [the token returns](designs/mpc-custody/flows.md#the-outside-address-refuses-the-money) on the answer. **In both, USDT on Ethereum does not refuse an address its issuer has blocked:** the money goes there and is out of reach |
| **An issuer freezes the bridge's money** | that token is stuck, [deposits that wait included](designs/lockbox/flows.md#an-issuer-freezes-the-bridges-money) | that token is stuck. A deposit that is not counted stands at an address of its own and can leave, unless a stranger first [moves it into the frozen address](designs/mpc-custody/flows.md#an-issuer-freezes-the-bridges-money) |
| **Midnight stops accepting old circuits** | what is counted is stuck; not counted: refunded | everything stuck |
| **A fault in the contracts** | three contracts that cannot be fixed, in two languages. The limit bounds what one moment can cost | two contracts that cannot be fixed, in one language, and no exact limit |
| **Money sent to the bridge's own address by mistake** | lost | lost |

## The requirements

| | Lockbox | mpc-custody |
|---|---|---|
| Q1 backed | yes, for any token whose issuer leaves the lockbox's balance alone | yes, if every listed token fails when it does not move the full amount, and until one starts taking a cut |
| Q2 paid once | yes, by the lockbox alone. It rests on no answer | yes, by the bridge and the outside network's own rules. On Tron it rests on a true answer that the payment never landed |
| Q3 never stuck while the messenger is healthy | yes, as far as we can see, except what an issuer freezes | yes, if the step for a lost answer is confirmed. A stranger who keeps getting in first can keep delaying a deposit, on Tron above all |
| Q4 disappearance stated | uncounted deposits return | everything is lost |
| Q5 no keys | yes. The rescue, if built in, is a stated exception | yes |
| Q6 no service needed | yes | yes |
| Q7 strangers | waste their own money, tie it up to fill the limit, or cost somebody one fee by sending an order that has ended | can burn the fee money standing at an address, roughly $0.02 to $2 by our estimate if only one fee is sent at a time, and all of it if more is left |
| Q8 checkable | yes, with [one check more](architecture.md#checking-the-lockbox): the transaction that created the lockbox | yes, except that a cut taken by a token has to be watched for |

## Using it

| | Lockbox | mpc-custody |
|---|---|---|
| Straight from an exchange | no | yes, by design; not tried |
| Outside actions, paying in | approve and deposit, from a wallet that can call a contract | one plain transfer, plus fee money that anybody can send |
| Outside fee in, Ethereum, measured with a plain token | [311,000 to 379,000 gas](designs/lockbox/contracts.md#what-each-step-costs-outside) | [about 107,000 gas](designs/mpc-custody/flows.md#how-to-read-the-diagrams) |
| Outside fee out, Ethereum, the same | 123,000 to 140,000 gas | 58,000 to 75,000 gas, and 68,000 once for each token |
| Outside fee in, Tron | not measured. The approval and the deposit about 20 to 30 TRX (estimate from [Dwellir, 3 November 2026](https://www.dwellir.com/blog/tron-energy-usdt-transfers)), and the signed order on top | about 15 to 25 TRX for both transfers (the same) |
| On Midnight, in and out | 2 transactions in, 1 out | the same, and 1 more once for each token |
| The first withdrawal | the same as any other | waits for a lane to open first |
| A payment on Tron that expired | sent again at once, by anyone | the token returns once the signers have answered, and the person withdraws again |
| Changing one's mind on the way in | one outside transaction, at once | a ticket, a request, a signature, an outside transaction |
| Tokens | any, if the bridge is created with a common limit above 0. With the values we propose, only the named ones can be counted | a list fixed when the bridge is created |
| A limit on the total | exact, enforced by the lockbox, at one moment | none. [A soft one](designs/mpc-custody/README.md#options-left-open) is possible |

The gas figures of both designs come from the same machine with the same plain token ([lockbox](../experiments/lockbox-contracts/README.md), [mpc-custody](../experiments/mpc-custody-contracts/README.md)). USDC and USDT take more, in both.

## Building it

| | Lockbox | mpc-custody |
|---|---|---|
| Contracts to write and audit | three: two in Compact, and 140 lines of Solidity | two, in Compact |
| Circuits | 11, one at k 17 and the rest at most k 16 ([sizes](designs/lockbox/contracts.md#sizes)) | 16, three at k 17 ([sizes](designs/mpc-custody/contracts.md#sizes)) |
| Kept for ever on Midnight | 63 bytes for a deposit, 102 for a withdrawal | 96 bytes for a deposit, and a number for each lane |
| Differs between Ethereum and Tron | the form of the outside transaction | that, and how a payment is tried again and closed |
| Parts of its own | the outside contract, a secret for each deposit and withdrawal, a ticket | lanes, two kinds of ticket and token, a fixed token list |
| To check before using a bridge | two addresses on Midnight, and one transaction outside | two addresses on Midnight |
| Life of one bridge | no end known from the messenger's limit, as long as somebody clears old requests | the same |
| Rests on something nobody has confirmed | that the lockbox runs on Tron as it does on Ethereum | the step for a lost answer; how each listed token fails; the token list keeping its form; that 100,000 gas is always enough |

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
3. **It needs fewer answers.** One for each deposit, and that one can be asked for again without
   anything special from the signers. None for a withdrawal. In mpc-custody a payment that
   failed is closed by its answer.
4. **Odd tokens.** It measures its own balance, and counts nothing new while any is missing.
5. **An exact limit,** so a bridge can start small.
6. **Fee money.** A secret guards each address. A stranger can cost somebody one fee, by filling the limit
   first or by sending an order that has ended.
7. **A wrong "never landed" answer on Tron.** The lockbox keeps its own list of what it
   paid. The mpc-custody design has to believe the answer, and would return a token for a
   payment that was made.

## Where mpc-custody is really better

1. **Paying in.** One plain transfer, also from an exchange or by somebody who cannot call a
   contract. The lockbox cannot offer that.
2. **Cost.** About a third of the gas in, and about half out.
3. **One language, one network.** No contract outside, no second language, one thing less to check.
   It is not less code: 16 circuits against 11.
4. **A frozen bridge.** An issuer who freezes the main address does not freeze what is still at
   people's own deposit addresses. A stranger can still move it there with `count`, where the token lets
   a frozen address receive, as USDT on Ethereum does.
5. **Finishing for somebody else.** Anyone can start and finish a deposit from public facts. In
   the lockbox design the first step needs the deposit's secret.

## Where the lockbox only looks safer

1. **A stolen messenger key.** The lockbox obeys the same signature. It is emptied in the
   same minutes.
2. **"Our own contract holds the money."** Nobody can pause or repair it. It is one more
   place for a fault, not a second lock.
3. **Paying twice, with true answers.** Both designs prevent it. What the lockbox adds helps
   only if the bridge has a fault or an answer is wrong.
4. **The refund as a protection for everybody.** It protects deposits in their first
   minutes, and nobody after that.

## Recommendation

**It depends on two facts that nobody has confirmed yet, and on how far the messenger is trusted.**
Both designs first need Sig Network to want this use ([N10](open-questions.md#for-sig-network)): in both, its signature
alone moves the money.

| If | Then |
|---|---|
| the two facts below are not confirmed, as today | **lockbox.** The reason is not the refund. Its books rest on less |
| both are confirmed, and the messenger is trusted to go on for years | **mpc-custody** |
| the messenger is not trusted to go on for years | **lockbox with the rescue,** if independent people agree to be its committee. Nobody has been asked, and it is an exception to Q5 |
| the messenger is not trusted to keep its key safe | neither |

**The two facts.** The cure for a lost answer has to be run against Sig Network's own code, and confirmed
([N5](open-questions.md#for-sig-network)). And each listed token has to be shown to fail whenever it cannot move
the full amount ([A4](open-questions.md#for-anyone)). Without the first, a deposit in mpc-custody can get stuck while
everything is healthy. Without the second, tokens could be created there from nothing.

**What the lockbox's books rest on:** its own balance, its own list of what it paid, and one answer that can always be
asked for again. **Its price** is one more contract in another language, on Ethereum about three times the gas coming in
and twice going out, and no payment straight from an exchange. When the messenger disappears, it saves what was on its
way, not what the bridge holds.

Both designs rest on two contracts on Midnight working together. We have run that for both in a
local machine, and never on a network.

What else would change this:

| If | Then |
|---|---|
| Sig Network says the cure for a lost answer does not work ([N5](open-questions.md#for-sig-network)) | lockbox, until there is another cure |
| the bridge must be able to start under an exact limit | lockbox. A [soft limit](designs/mpc-custody/README.md#options-left-open) is possible in mpc-custody |
| tokens beyond a short fixed list are needed | lockbox, created with a common limit above 0 |
| USDT switches on its fee | lockbox for USDT |
| people must be able to pay in straight from an exchange | mpc-custody |
| the lockbox turns out not to run on Tron as written ([A6](open-questions.md#for-anyone)) | mpc-custody on Tron, until it does |
| Sig Network offers an answer for unreadable returns ([N4](open-questions.md#for-sig-network)) | mpc-custody, more strongly |
| a second, independent messenger exists ([A1](open-questions.md#for-anyone)) | neither as drawn: start again with two |

This is a recommendation for discussion. **No choice has been made.**

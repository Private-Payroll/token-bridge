# Threat model

Who could take, block or lose the money, and what each design does about it. The failures
are compared in [comparison.md](comparison.md#the-same-failures); this page is organised
by who causes them. What must hold against them, and why it does, is in each design's
invariants: [mpc-custody](designs/mpc-custody/invariants.md).

## What is protected

1. The outside tokens that stand behind the token on Midnight.
2. Deposits and withdrawals on their way.
3. The promise that one token stands for one outside token.
4. The small amounts of fee money at one-time addresses.

## Who is trusted, and with what

| Party | Trusted with | If that trust is broken |
|---|---|---|
| **Sig Network**, meaning enough of its nodes together | signing only what the bridge asked for; reporting truthfully; going on doing so | all the money, in both designs. See T1 and T2 |
| **Midnight** | running the contracts as written, and going on accepting their circuits | what is across is stuck |
| **Ethereum, Tron** | not rewriting a final block | a token could be created for a deposit that no longer exists |
| **The token's issuer** | not freezing the bridge, not changing what a transfer does | that token is stuck, or the bridge is short |
| **The application a person uses** | showing the right address, amount and destination | that person's money. The contracts cannot see what a page shows |
| **Whoever deployed the contracts** | nothing afterwards: they keep no key. Beforehand: the right token list and root key, and a first state made by the published constructor, which anyone can check before use | the bridge should not be used |
| **Us** | nothing | - |

## Threats

| Id | Threat | Lockbox | mpc-custody |
|---|---|---|---|
| T1 | The messenger's key is stolen or misused | not prevented | not prevented |
| T2 | The messenger stops for good, or for this key version | uncounted deposits return; an optional rescue for the rest | not prevented |
| T3 | A false deposit: a token created with nothing behind it | the bridge acts only on an answer to its own exact request | the same |
| T4 | An old answer used again | used deposits are remembered for ever | the same |
| T5 | A payment sent twice | the lockbox remembers paid ids | one nonce for each withdrawal on Ethereum; one signed payment on Tron |
| T6 | A contract that is not there yet: a call to an empty address succeeds and returns nothing | the bridge expects "true", so no answer comes | listed tokens must exist when the bridge is created; anyone can check |
| T7 | A stranger floods the bridge with requests, to push it over the messenger's size limit | the asker keeps nothing permanent, and anyone can clear requests after an hour. A flood blocks it for as long as somebody pays for it, if Midnight has room for one. The lockbox's requests are longer, so it takes fewer | the same: [flow](designs/mpc-custody/flows.md#a-stranger-floods-the-bridge) |
| T8 | A stranger fills the bridge's permanent records with tiny deposits or unpaid withdrawals | they are in the token contract, which the messenger never reads | the same, and tickets that nobody uses. A ticket ends within a day, and then anyone can remove it |
| T9 | A stranger burns somebody's fee money or uses up a nonce | not possible: a secret guards each address | possible for all fee money standing at an address. Send it together with the transaction and leave none; a private bundle prevents it on Ethereum, nothing fully on Tron: [flow](designs/mpc-custody/flows.md#a-stranger-interferes) |
| T10 | A stranger stands in front of everybody's payments | not possible: no shared queue | not possible for payments. Opening a lane uses the main address's queue, where anyone may compete for the next number |
| T11 | Someone else starts the deposit back | only the depositor's wallet can refund | only the owner of the Midnight address can |
| T12 | A token calls back into the lockbox during a transfer | a guard; to be tested | does not apply |
| T13 | A false page or a false copy of the bridge | not prevented by contracts. Published addresses that anyone can recompute | the same |
| T14 | The bridge's own contract has a fault | not repairable. Audit; start small under a limit | not repairable. Audit; at most a soft limit |
| T15 | A stranger gives somebody a ticket that names the stranger's own address | does not apply | harmless unless it is passed on before it ends. Then it gives one signed transfer, which on Ethereum has no end date: [the ticket](designs/mpc-custody/states.md#a-ticket) |
| T16 | A token that reports a failed transfer as "false" and does not fail | the lockbox compares balances | such a token must never be listed: it would create tokens from nothing |
| T17 | Somebody else gives the asker an order | it takes orders only from the one token contract it calls itself | the same |
| T18 | A look-alike bridge: a second token contract that names a real bridge's asker | its tokens are another kind, with nothing behind them. Check the pair in both directions | the same |
| T19 | Somebody learns the secret of a one-time address or a lane | they can count that deposit, which its owner wanted, or redirect that unpaid withdrawal | they can spend that lane's fee money on withdrawals of their own, and redirect nothing |
| T20 | A bridge whose first state was planted: right circuits, right names, and a hidden answer key or withdrawal | [the check of its address](architecture.md#checking-a-bridge-before-using-it) | the same |
| T21 | A stranger makes a deposit counted when that is bad for it, for example while an issuer has frozen the bridge | does not apply: only the deposit's secret counts it | possible: [when](designs/mpc-custody/flows.md#a-stranger-interferes) |

## Not covered

Privacy, tax and legal questions, attacks on a person's own wallet, and the security of Sig
Network, Midnight, Ethereum or Tron themselves.

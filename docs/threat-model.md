# Threat model

Who could take, block or lose the funds, and what each design does about it. The failures
are compared in [comparison.md](comparison.md#failure-scenarios); this page is organised
by who causes them. What must hold against them, and why it does, is in each design's
invariants: [lockbox](designs/lockbox/invariants.md), [mpc-custody](designs/mpc-custody/invariants.md).

## Assets

1. The external tokens that back the bridged token on Midnight.
2. Deposits and withdrawals in progress.
3. The guarantee that one bridged token is backed by one external token.
4. The small amounts of gas funds at one-time addresses.

## Trust assumptions

| Party | Trusted with | If that trust is broken |
|---|---|---|
| **Sig Network**, meaning enough of its nodes together | signing only what the bridge requested; attesting truthfully; continuing to do so | all the funds, in both designs. See T1 and T2 |
| **Midnight** | running the contracts as written, and continuing to accept their circuits | bridged funds are locked |
| **Ethereum, Tron** | not rewriting a final block | the bridged token could be minted for a deposit that no longer exists |
| **The token's issuer** | not freezing the bridge, not changing what a transfer does | that token is locked, or the bridge is short |
| **The application a user uses** | showing the right address, amount and destination | that user's funds. The contracts cannot see what a page shows |
| **The deployer of the contracts** | nothing afterwards: they keep no key. Beforehand: the right values and root key, and an initial state made by the published constructor, on Midnight and in the lockbox. Anyone can [check](architecture.md#verifying-a-bridge-before-use) all of it before use | the bridge should not be used |
| **The authors** | nothing | - |

## Threats

| Id | Threat | Lockbox | mpc-custody |
|---|---|---|---|
| T1 | Sig Network's key is stolen or misused | not prevented | not prevented |
| T2 | Sig Network stops permanently, or for this key version | pending deposits can be refunded. For the rest, only [the optional inactivity recovery](designs/lockbox/contracts.md#option-inactivity-recovery) | not prevented |
| T3 | A false deposit: the bridged token minted with no backing | the bridge acts only on an attestation of its own exact request | the same |
| T4 | An old attestation used again | minted deposits are recorded permanently, by deposit id | the same, by request id |
| T5 | A payment sent twice | the lockbox records paid ids | one nonce for each withdrawal on Ethereum; one signed payment on Tron |
| T6 | A contract that does not exist yet: a call to an address with no code succeeds and returns nothing | the bridge declares a returned word, so no attestation is given. The lockbox is created before the token contract | supported tokens must exist when the bridge is created; anyone can check |
| T7 | A third party floods the bridge with requests, to push it over Sig Network's size limit | the requester keeps nothing permanent, and anyone can prune requests after an hour. A flood blocks the bridge for as long as someone pays for it, if Midnight has capacity for one. [Flow and numbers](designs/shared.md#request-flooding) | the same |
| T8 | A third party fills the bridge's permanent records with tiny deposits or unpaid withdrawals | they are in the token contract, which Sig Network never reads | the same, and tickets that no one uses. A ticket's deadline is at most a day ahead, and after it anyone can prune the ticket |
| T9 | A third party uses up someone's gas funds or uses up a nonce | a secret guards each address. Two ways are left, and each costs one fee: T22, just before someone's transaction lands; and, on Ethereum, sending a signed transaction whose deadline has passed or whose deposit was refunded | possible for all gas funds at an address. Send it together with the transaction and leave none; a private bundle prevents it on Ethereum, on Tron nothing prevents it fully: [flow](designs/mpc-custody/flows.md#third-party-griefing) |
| T10 | A third party blocks all users' payments | not possible: no shared queue | not possible for payments. Opening a payout address uses the main address's queue, where anyone may compete for the next nonce |
| T11 | Someone else initiates a refund or a reclaim | only the depositor's wallet can refund | only the owner of the Midnight address can |
| T12 | A token calls back into the lockbox during a transfer | reverts: `reentrant call`. Tested for each of the four functions | does not apply |
| T13 | A false web page or a false copy of the bridge | not prevented by the contracts. Users can compare the published addresses, which anyone can recompute | the same |
| T14 | The bridge's own contract has a fault | not repairable. Audit; start with low exact limits | not repairable. Audit; at most a soft limit |
| T15 | A third party has a ticket minted for a user, and then asks the user for it | harmless unless it is passed on before the payment. Then its holder can change that withdrawal's destination: [the ticket](designs/lockbox/states.md#ticket) | the ticket can name the third party's own address. Harmless unless it is passed on before its deadline. Then it gives one signed transfer, which on Ethereum has no expiration: [the ticket](designs/mpc-custody/states.md#ticket) |
| T16 | A token that returns false on a failed transfer and does not revert | the lockbox compares balances | such a token must never be supported: the bridge would mint without backing |
| T17 | Someone else gives the requester an order | it takes orders only from the one token contract it calls itself | the same |
| T18 | A look-alike bridge: a second token contract that names a real bridge's requester | its tokens are a different token type, with no backing. Check the pair in both directions | the same |
| T19 | Someone learns the secret of a one-time address or a payout address | they can have that deposit credited, which its owner wanted, and spend the gas funds there. They can redirect nothing | they can spend that payout address's gas funds on withdrawals of their own, and redirect nothing |
| T20 | A bridge whose initial state was tampered with: right code, right published values, and a hidden response key, withdrawal or deposit | [the check of its addresses](architecture.md#verifying-a-bridge-before-use), and of [the transaction that created the lockbox](architecture.md#verifying-the-lockbox) | the check of its addresses |
| T21 | A third party has a deposit credited when that harms its depositor, for example while an issuer has frozen the bridge | only the holder of the deposit's secret can have the transaction signed. Once it is signed anyone can send it until its deadline, at most a day later. After that no one can act ahead of the depositor's `refund` | possible: [see when](designs/mpc-custody/flows.md#third-party-griefing) |
| T22 | Someone fills the limit with their own funds | possible, for as long as they leave the funds there. New deposits stay pending or are refunded | there is no limit |
| T23 | The deployer of the external contract keeps a right to it | on Tron, [three settings](designs/lockbox/contracts.md#differences-between-ethereum-and-tron) that touch no funds | does not apply |
| T24 | An issuer destroys part of the bridge's funds, and later users pay for it | they do not: no deposit is accepted or credited while funds are missing | not prevented. The contracts on Midnight cannot see the balance |

## Out of scope

Privacy, tax and legal questions, attacks on a user's own wallet, and the security of Sig
Network, Midnight, Ethereum or Tron themselves.

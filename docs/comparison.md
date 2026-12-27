# Design comparison

The same questions and the same failures, for the [lockbox](designs/lockbox/README.md) and the
[mpc-custody](designs/mpc-custody/README.md) design. Requirements Q1 to Q8 are
[here](requirements.md#requirements-for-every-design).

![The two designs compared. Lockbox: a deposit is pending in a contract on the external chain, and its depositor can refund it until it is credited. mpc-custody: a deposit is pending at an address that only Sig Network can sign for. On Midnight both have the same two contracts.](designs/side-by-side.svg)

## Summary

Both designs give Sig Network the power to move all the funds that back
the bridged token. The lockbox adds a small contract on the external chain. With it, a
deposit can be refunded without Sig Network until it is credited, no payment depends on
an attestation, and a limit and inactivity recovery are possible. The mpc-custody design leaves that contract out. It is written in one
language with no contract outside Midnight, costs a third to a half as much to use, and accepts deposits directly from an exchange. In return it relies on
Sig Network for every step, and on correct attestations and standard tokens for its accounting.

## Why not use an existing vault

Sig Network publishes example vaults that work without an external contract. They are the
starting point for the mpc-custody design. They are labelled as examples, and some of their
actions are reserved to whoever deployed them ([README](https://github.com/sig-net/midnight-examples/blob/fe064a6d59a191c7265af1ca4aab357e2d0a4bc8/README.md?plain=1#L40-L41), [erc20-vault.compact:195-213](https://github.com/sig-net/midnight-examples/blob/fe064a6d59a191c7265af1ca4aab357e2d0a4bc8/examples/erc20-vault/contract/src/erc20-vault.compact#L195-L213), [:539-541](https://github.com/sig-net/midnight-examples/blob/fe064a6d59a191c7265af1ca4aab357e2d0a4bc8/examples/erc20-vault/contract/src/erc20-vault.compact#L539-L541), [:634-635](https://github.com/sig-net/midnight-examples/blob/fe064a6d59a191c7265af1ca4aab357e2d0a4bc8/examples/erc20-vault/contract/src/erc20-vault.compact#L634-L635)). None of that is hidden, and it suits an example. Q5 rules it
out here. Anyone may request signatures from Sig Network through a contract of their own ([signet-signer.compact:30-43](https://github.com/sig-net/midnight-integration/blob/9f7aae02a4d880b6d947bd551c96bf68fac9dbdb/packages/signet-signer/src/signet-signer.compact#L30-L43)).

| | Sig Network's example | mpc-custody |
|---|---|---|
| The Signer, the form of a request, the check of an attestation | theirs | the same, unchanged |
| Paying out | from the vault's one address. The contract hands out its nonces without collisions ([the erc20-vault's two counters](https://github.com/sig-net/midnight-examples/blob/fe064a6d59a191c7265af1ca4aab357e2d0a4bc8/examples/erc20-vault/docs/contention-handling.md?plain=1#L26-L50)). One that cannot land holds up the rest until the deployer replaces it ([nonce replacement](https://github.com/sig-net/midnight-examples/blob/fe064a6d59a191c7265af1ca4aab357e2d0a4bc8/examples/erc20-vault/docs/contention-handling.md?plain=1#L318-L349)) | from [a payout address for each user](adr/0010-a-payout-address-for-each-user.md). No common queue and no deployer, for one approval more |
| An old attestation used again | rejected based on the height of the external block, and everything is forgotten when a request closes ([the erc20-vault's two counters](https://github.com/sig-net/midnight-examples/blob/fe064a6d59a191c7265af1ca4aab357e2d0a4bc8/examples/erc20-vault/docs/contention-handling.md?plain=1#L26-L50)) | every minted deposit is [recorded](adr/0008-record-every-minted-deposit.md) |
| Permanent records in the requester contract | none | none there: [two contracts](adr/0001-two-contracts-on-midnight.md) |
| Who may complete a step | whoever holds the request's secret ([contention-handling.md:80-86](https://github.com/sig-net/midnight-examples/blob/fe064a6d59a191c7265af1ca4aab357e2d0a4bc8/examples/erc20-vault/docs/contention-handling.md?plain=1#L80-L86)) | anyone |
| Compiler | [0.38.0-rc.1](https://github.com/sig-net/midnight-examples/blob/fe064a6d59a191c7265af1ca4aab357e2d0a4bc8/README.md?plain=1#L221), not final | 0.37.0 |

## Failure scenarios

Each has a diagram in each design: [lockbox](designs/lockbox/flows.md), [mpc-custody](designs/mpc-custody/flows.md).

| What goes wrong | Lockbox | mpc-custody |
|---|---|---|
| **Sig Network disappears** | pending: [refunded](designs/lockbox/flows.md#sig-network-permanently-unavailable). Credited: lost, unless inactivity recovery was built in and its committee acts honestly | [everything lost](designs/mpc-custody/flows.md#sig-network-permanently-unavailable) |
| **Sig Network's key is stolen** | everything can be taken, and unbacked tokens minted | the same |
| **An attestation is late or lost** | [request again](designs/lockbox/flows.md#attestation-late-or-lost). An attestation about a payment is never needed | [request again](designs/mpc-custody/flows.md#attestation-late-or-lost); if an Ethereum transaction had already landed, one more step is needed, which is not confirmed yet. An attestation is also needed for a payment that failed |
| **An attestation cannot be given** | cannot happen | cannot happen for a supported token that keeps its behaviour |
| **A token is non-standard** | [each token has its own accounting](designs/lockbox/contracts.md#non-standard-tokens); only what arrived is recorded. If an issuer destroys funds, users who deposit later do not pay for it | [only supported tokens](designs/mpc-custody/flows.md#non-standard-token-behaviour); others are reclaimed. A new transfer fee on a supported token, or an issuer that destroys funds, leaves the bridge short, and later users share the loss |
| **A third party interferes** | can fill the limit with their own funds, so that new deposits stay pending or are refunded, and the fee of a transaction already on its way is wasted. [Nothing else](designs/lockbox/flows.md#third-party-griefing) that we know | can use up gas funds that are at an address, and [delay a user](designs/mpc-custody/flows.md#third-party-griefing) by repeatedly acting first |
| **A third party floods the bridge with requests** | [all users wait](designs/shared.md#request-flooding) while the attacker keeps paying for the flood | the same |
| **The page closes, the device is lost** | pending: refund with the external wallet; no one else can complete it if the deposit's secret is lost. Credited: anyone can complete it | anyone can complete it, from the start |
| **A destination address rejects the funds** | [the owner names another address](designs/lockbox/flows.md#destination-address-rejects-the-transfer) with the Midnight wallet | [the bridged token is minted back](designs/mpc-custody/flows.md#destination-address-rejects-the-transfer) on the attestation. **In both, USDT on Ethereum does not reject an address that its issuer has blocked:** the funds go there and are out of reach |
| **An issuer freezes the bridge's funds** | that token is locked, [pending deposits included](designs/lockbox/flows.md#issuer-freezes-the-bridge) | that token is locked. A deposit that is not credited is at an address of its own and can still be reclaimed, unless a third party first [moves it into the frozen address](designs/mpc-custody/flows.md#issuer-freezes-the-bridge) |
| **Midnight stops accepting old circuits** | credited funds are locked; pending deposits can be refunded | all funds are locked |
| **A fault in the contracts** | three contracts that cannot be fixed, in two languages. The limit bounds what can be lost at one time | two contracts that cannot be fixed, in one language, and no exact limit |
| **Funds sent to the bridge's own address by mistake** | lost | lost |

## Requirements

| | Lockbox | mpc-custody |
|---|---|---|
| Q1 backed | yes, for any token whose issuer leaves the lockbox's balance alone | yes, if every supported token fails when it does not move the full amount, and until one starts taking a transfer fee |
| Q2 paid once | yes, by the lockbox alone. It depends on no attestation | yes, by the bridge and the external chain's own rules. On Tron it depends on a correct attestation that the payment never landed |
| Q3 never locked while Sig Network is available | yes, as far as we can see, except what an issuer freezes | yes, if the step for a lost attestation is confirmed. A third party who keeps acting first can keep delaying a deposit, on Tron above all |
| Q4 disappearance stated | pending deposits can be refunded | everything is lost |
| Q5 no keys | yes. Inactivity recovery, if built in, is a stated exception | yes |
| Q6 no service needed | yes | yes |
| Q7 third parties | can only spend their own funds, lock those funds up to fill the limit, or cost someone one fee by sending a transaction whose deadline has passed | can use up the gas funds at an address, roughly $0.02 to $2 by our estimate if only one fee is sent at a time, and all of it if more is left |
| Q8 verifiable | yes, with [one check more](architecture.md#verifying-the-lockbox): the transaction that created the lockbox | yes, except that a transfer fee introduced by a token has to be watched for |

## User experience and cost

| | Lockbox | mpc-custody |
|---|---|---|
| Deposit directly from an exchange | no | yes, by design; not tried |
| External actions for a deposit | approve and deposit, from a wallet that can call a contract | one plain transfer, plus gas funds that anyone can send |
| Deposit fee on Ethereum, measured with a plain token | [311,000 to 379,000 gas](designs/lockbox/contracts.md#gas-costs) | [about 107,000 gas](designs/mpc-custody/flows.md#how-to-read-the-diagrams) |
| Withdrawal fee on Ethereum, the same | 123,000 to 140,000 gas | 58,000 to 75,000 gas, and 68,000 once for each token |
| Deposit fee on Tron | not measured. The approval and the deposit about 20 to 30 TRX (estimate from [Dwellir, 3 November 2026](https://www.dwellir.com/blog/tron-energy-usdt-transfers)), plus the fee of the bridge's signed transaction | about 15 to 25 TRX for both transfers (the same) |
| Midnight transactions | 2 for a deposit, 1 for a withdrawal | the same, and 1 more once for each token |
| The first withdrawal | the same as any other | waits for a payout address to open first |
| A payment on Tron that expired | sent again at once, by anyone | the bridged token is minted back once Sig Network has attested, and the user withdraws again |
| Cancelling a pending deposit | one external transaction, immediately | a ticket, a request, a signature, an external transaction |
| Tokens | any, if the bridge is created with a default limit above 0. With the values we propose, only the named tokens can be credited | a list fixed when the bridge is created |
| A limit on the total | exact, enforced by the lockbox, at any one time | none. [A soft one](designs/mpc-custody/README.md#deferred-options) is possible |

The gas figures of both designs come from the same machine with the same plain token ([lockbox](../experiments/lockbox-contracts/README.md), [mpc-custody](../experiments/mpc-custody-contracts/README.md)). USDC and USDT take more, in both.

## Implementation and audit

| | Lockbox | mpc-custody |
|---|---|---|
| Contracts to write and audit | three: two in Compact, and 140 lines of Solidity | two, in Compact |
| Circuits | 11, one at k 17 and the rest at most k 16 ([sizes](designs/lockbox/contracts.md#circuit-sizes)) | 16, three at k 17 ([sizes](designs/mpc-custody/contracts.md#circuit-sizes)) |
| Kept permanently on Midnight | 63 bytes for a deposit, 102 for a withdrawal | 96 or 97 bytes for a deposit, and a number for each payout address |
| Differs between Ethereum and Tron | the form of the external transaction | that, and how a payment is retried and settled |
| Parts of its own | the external contract, a secret for each deposit and withdrawal, a ticket | payout addresses, two kinds of ticket and token, a fixed list of supported tokens |
| To check before using a bridge | two addresses on Midnight, and one transaction on the external chain | two addresses on Midnight |
| Life of one bridge | not limited by Sig Network's 7 MiB, as long as someone prunes old requests | the same |
| Rests on something no one has confirmed | that the lockbox runs on Tron as it does on Ethereum | the recovery procedure for a lost attestation; how each supported token fails; that the supported tokens keep their behaviour; that 100,000 gas is always enough |

## Security advantages of lockbox

1. **Pending deposits when Sig Network disappears.** They can be refunded. The amount
   is what was pending, and everything that users continue to send until they notice. For a
   bridge that holds $1 million and takes in $50,000 a day, that is about $500 if the
   outage is noticed at once, and $50,000 if it takes a day. The $1 million is lost in
   both designs. In a long outage that ends, a lockbox deposit can leave at once; an
   mpc-custody one waits.
2. **It makes inactivity recovery possible.** Only a contract on the external chain can wait through a
   long inactivity period and then let a named committee pay users. This, not the refund, is what
   protects the credited funds.
3. **It needs fewer attestations.** One for each deposit, and that one can be requested again without
   anything special from Sig Network. None for a withdrawal. In mpc-custody a payment that
   failed is settled by its attestation.
4. **Non-standard tokens.** It measures its own balance, and credits nothing new while any of it is missing.
5. **An exact limit,** so a bridge can start with a low limit.
6. **Gas funds.** A secret guards each address. A third party can cost someone one fee, by filling the limit
   first or by sending a transaction whose deadline has passed.
7. **A wrong "never landed" attestation on Tron.** The lockbox keeps its own list of what it
   paid. The mpc-custody design has to accept the attestation, and would mint the bridged token back for a
   payment that was made.

## Advantages of mpc-custody

1. **Deposits.** One plain transfer, also from an exchange or by someone who cannot call a
   contract. The lockbox cannot offer that.
2. **Cost.** About a third of the gas for a deposit, and about half for a withdrawal.
3. **One language, one network.** No contract on the external chain, no second language, one thing less to check.
   It is not less code: 16 circuits against 11.
4. **A frozen bridge.** An issuer who freezes the main address does not freeze what is still at
   users' own deposit addresses. A third party can still move it there with `requestCredit`, where the token lets
   a frozen address receive, as USDT on Ethereum does.
5. **Completing a deposit for someone else.** Anyone can start and complete a deposit from public facts. In
   the lockbox design the first step needs the deposit's secret.

## Differences that do not improve security

1. **A stolen Sig Network key.** The lockbox obeys the same signature. It is emptied in the
   same minutes.
2. **"Our own contract holds the funds."** No one can pause or repair it. It is one more
   place for a fault, not a second lock.
3. **Paying twice, with correct attestations.** Both designs prevent it. What the lockbox adds helps
   only if the bridge has a fault or an attestation is wrong.
4. **The refund as a protection for all users.** It protects deposits in their first
   minutes, and no one after that.

## Recommendation

**It depends on two facts that no one has confirmed yet, and on how far Sig Network is trusted.**
Both designs first need Sig Network to want this use ([N10](open-questions.md#for-sig-network)): in both, its signature
alone moves the funds.

| If | Then |
|---|---|
| the two facts below are not confirmed, as today | **lockbox.** The reason is not the refund. Its accounting depends on less |
| both are confirmed, and Sig Network is trusted to go on for years | **mpc-custody** |
| Sig Network is not trusted to go on for years | **lockbox with inactivity recovery,** if independent people agree to be its committee. No one has been asked, and it is an exception to Q5 |
| Sig Network is not trusted to keep its key safe | neither |

**The two facts.** The recovery procedure for a lost attestation has to be run against Sig Network's own code, and confirmed
([N5](open-questions.md#for-sig-network)). And each supported token has to be shown to fail whenever it cannot move
the full amount ([A4](open-questions.md#for-anyone)). Without the first, a deposit in mpc-custody can stay locked while
everything is available. Without the second, tokens could be created there from nothing.

**What the lockbox's accounting depends on:** its own balance, its own list of what it paid, and one attestation that can always be
requested again. **Its price** is one more contract in another language, on Ethereum about three times the gas for a deposit
and twice for a withdrawal, and no deposit directly from an exchange. When Sig Network disappears, it saves the pending
deposits, not the bridged funds.

Both designs rest on two contracts on Midnight working together. We have run that for both in
local tests, and never on a network.

What else would change this:

| If | Then |
|---|---|
| Sig Network says the recovery procedure for a lost attestation does not work ([N5](open-questions.md#for-sig-network)) | lockbox, until there is another procedure |
| the bridge must be able to start under an exact limit | lockbox. A [soft limit](designs/mpc-custody/README.md#deferred-options) is possible in mpc-custody |
| tokens beyond a short fixed list are needed | lockbox, created with a default limit above 0 |
| USDT switches on its fee | lockbox for USDT |
| users must be able to deposit directly from an exchange | mpc-custody |
| the lockbox turns out not to run on Tron as written ([A6](open-questions.md#for-anyone)) | mpc-custody on Tron, until it does |
| Sig Network offers an attestation for unreadable returns ([N4](open-questions.md#for-sig-network)) | mpc-custody, more strongly |
| a second, independent signing network exists ([A1](open-questions.md#for-anyone)) | neither as drawn: start again with two |

This is a recommendation for discussion. **No choice has been made.**

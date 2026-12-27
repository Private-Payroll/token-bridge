# mpc-custody: invariants

Each rule, why it holds, and the evidence for it. **Evidence** is one of three things, and none of them is a proof:

- **test**: a check in [the local tests of the contracts](../../../experiments/mpc-custody-contracts/), named by what it prints. Twenty mutants of the contracts were made, one change in each, and the tests detected every one. Real circuits' logic, no proof, no network, a mock Signer.
- **model**: a rule in [the model](../../../experiments/mpc-custody-model/), named as `--break-each` names it. When that rule is taken out, the model fails.
- **argument**: only the reasoning here. These are the places to attack first.

**All of it is about a bridge that passed [the checks](../../architecture.md#verifying-a-bridge-before-use).** One deployed with a tampered initial state keeps none of these rules.

For each token, write **M** for what is at the main address, **T** for bridged tokens in users' hands, **U** for deposits that reached the main address and are not minted yet, and **W** for recorded withdrawals not yet paid.

## Funds

### I1. Every minted token is fully backed: M >= T + U + W

T rises only in `mint`, by an amount that an attestation says has moved to the main address, and in `settleWithdrawal`, by an amount whose payment is shown not to have happened. M falls only when a payout address pays a recorded withdrawal, whose bridged tokens were taken in first. M can be higher, because anyone may send tokens to the main address by mistake.

**It assumes** true attestations, a supported token that moves the full amount or fails, and an issuer who neither seizes nor destroys funds. USDT on Ethereum has a function that destroys what a blocked address holds.
**Evidence:** model, after every step, as an equality; `executed-only` and `attestation-first` break it. Test: the token type, the amount and the receiver of every mint, and the token type and amount of everything taken in.

### I2. A credited deposit is minted at most once

An attestation names one request; a request's id covers the requester, the path and every field of the external transaction; `minted` keeps each used id permanently. Two requests that differ in anything are two transactions, and each needs its own funds to move.
**Evidence:** test, `already minted`, also after `prune`; model, `mint-once`.

### I3. A deposit is credited or reclaimed, never both

Both are transfers from the same address, and the external chain lets the balance leave once. `mint` accepts only a transfer to the main address, and `reclaimDeposit` rejects the main address as a destination, so an attestation for one can never serve as the other.
**Evidence:** test, `invalid destination` and `request id mismatch`; model, where both compete for one balance.

### I4. A withdrawal is paid at most once

*Ethereum:* a withdrawal owns one nonce of its payout address. `withdraw` gives each nonce once and `resubmitWithdrawal` accepts only that one. Ethereum accepts a nonce once.
*Tron:* there is one transaction for each withdrawal. `resubmitWithdrawal` rejects anything else, and Tron refuses the same transaction twice ([Manager.java:865-870](https://github.com/tronprotocol/java-tron/blob/d0c6f76fc811345e82d0567b61f4528156345ab5/framework/src/main/java/org/tron/core/db/Manager.java#L865-L870)).
**Evidence:** test, `unexpected nonce`, `nonce mismatch`, `request mismatch`; model, `one-nonce` (without it, a deposit or withdrawal cannot progress).

### I5. A withdrawal is paid or minted back, never both

`settleWithdrawal` mints the token back only on `failed`, where the nonce is used up, or on Tron also on `unviable`, where the expiration has passed. After either, no signed payment for this withdrawal can land.
**On Tron it assumes** that Sig Network's endpoints served every block: see [the README, item 7](README.md#known-limitations).
**Evidence:** test, `attempt may have been replaced`; model, `no-unviable`.

### I6. An attestation settles only its own withdrawal

*Ethereum:* `settleWithdrawal` rebuilds the payment from the record and compares both the id and the nonce. *Tron:* it compares the id itself, and two withdrawals of one payout address never share an expiration (`expiration not after the previous one`).
**Evidence:** test, `nonce mismatch` and `request id mismatch` for two equal withdrawals; model, `match-nonce`.

### I7. Funds leave the main address only for a recorded withdrawal

From the main path the contracts order only `approve`, for payout addresses. From a payout address's path they order only `transferFrom` for a recorded withdrawal. The first byte of a path keeps the three kinds of address apart.
**Evidence:** argument, from the code: [`tokenOrder` is called in four places](../../../experiments/mpc-custody-contracts/common/token.compact), one for each kind of order, and nothing else builds one. The tests compare each order, word by word, with what it should be.

## Access control

### I8. Only the owner of a Midnight address can reclaim its deposit

`reclaimDeposit` takes in one unit of a token that was minted for that address, for that destination and that deadline, and only its holder can spend it. **What this does not say:** anyone can still move the deposit to the main address, also when that address is frozen: [flow](flows.md#issuer-freezes-the-bridge). The owner can hand this right to someone else by passing the ticket on.
**Evidence:** test, for the unit and the token type taken in; argument, for Midnight's rejection of a transaction that does not balance.

### I9. The destination of a withdrawal cannot be changed

Its destination and refund address are written once, and no circuit changes them. `resubmitWithdrawal` reads them from the record.
**Evidence:** argument, from the one place in each network's code that writes a withdrawal; test, for the payment ordered again by `resubmitWithdrawal` and for who receives a token that is minted back.

### I10. No account has special privileges

No circuit compares its caller with a stored account. The constructor's values are sealed. `pair` works once and is safe in anyone's hands ([how the pair is made](contracts.md#deployment)). Neither contract has a maintenance authority.
**Evidence:** test, `already paired`; argument for the rest.

### I11. Completing a deposit or a withdrawal needs no secret

The only secret is a payout address's, and only `withdraw` asks for it. What `mint` needs beyond the request, the user's address and index, is kept beside it. What `resubmitWithdrawal` needs on Tron is in the withdrawal's record.
**Evidence:** test: `requestCredit`, `mint`, `resubmitWithdrawal`, `settleWithdrawal` and `prune` are all called without it, also for a withdrawal that was made without the requester.

## Liveness

### I12. While Sig Network is available, every deposit and withdrawal can progress

Take the [states](states.md) one by one: each has a step that anyone, or the owner, can take, and none depends on an attestation that cannot be given, because the return of a supported token can always be read.
**It assumes** that a lost attestation can be recovered ([N5](../../open-questions.md#for-sig-network)), that no issuer has frozen an address, and that third parties do not get in first every time: see [third-party griefing](flows.md#third-party-griefing).
**Evidence:** model: at the end of every run each user finishes from signed attestations alone; `request-again` and `next-nonce` break it.

Two more rules hold in both designs: [shared.md](../shared.md#common-invariants).

## Not verified

That the proofs can be made in a reasonable time; that wallets build such transactions; that Sig Network behaves as its code reads; that Ethereum and Tron accept what is signed; that no one can burn gas funds (someone can). The model does not know gas funds, payout addresses being opened, tickets, storage, or a request Sig Network ignores.

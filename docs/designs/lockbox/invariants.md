# lockbox: invariants

Each rule, why it holds, and the evidence for it. **Evidence** is one of three things, and none of them is a proof:

- **test**: a check in [the local tests of the contracts](../../../experiments/lockbox-contracts/), named by what it prints. Forty mutants of the contracts, each with one fault, were tested, and the tests detected each. Real circuits' logic and the lockbox's real bytecode, no proof, no network, a mock Signer.
- **model**: a rule in [the model](../../../experiments/lockbox-model/), named as `--break-each` names it. When that rule is taken out, the model fails.
- **argument**: only the reasoning here. These are the places to attack first.

**All of it is about a bridge that passed [the checks](../../architecture.md#verifying-a-bridge-before-use).** A bridge deployed with a tampered initial state, on either side, keeps none of these rules.

For each token, write **B** for the lockbox's balance, **P** for `totalPending`, **C** for `totalCredited`, **T** for bridged tokens held by users, **U** for credited deposits that are not minted yet, and **O** for recorded withdrawals not yet paid.

## Funds

### I1. Every minted token is fully backed: B >= P + C, and C = T + U + O

*The accounting of the lockbox.* `deposit` raises B and P by what arrived. `refund` lowers both by what left. `credit` moves an amount from P to C. `pay` lowers B and C by the same. `refund` and `pay` check what left the balance. B can be higher than P + C, because anyone may send tokens there by mistake.

*The two sides.* C rises only with a deposit that then counts towards U, and `mint` moves it from U to T. `withdraw` moves an amount from T to O, and `pay` takes it from O and from C.

`deposit` and the first `credit` check B >= P + C before they do anything: `insufficient backing`.

**It assumes** true attestations, and an issuer who does not lower the lockbox's balance. USDT on Ethereum has a function that destroys what a blocked address holds ([Tether's published source](https://github.com/tethercoin/USDT/blob/master/TetherToken.sol)).
**Evidence:** test, the lockbox's three numbers after every stage of the tests, and the token type, amount and receiver of every mint. Model, after every step, as two equalities; `refund-xor-credit`, `executed-only`, `bind-to-deposit` and `pay-as-recorded` break it.

### I2. A deposit is minted at most once

`minted` keeps each used deposit id permanently, and the lockbox gives each id once. It does not matter how often the credit was requested, or which attestation is used.
**Evidence:** test, `already minted`, with a second true attestation and after `prune`; model, `mint-once`.

### I3. A deposit is refunded or minted, never both

`mint` needs a final `credit`, and `credit` and `refund` exclude each other: `refund` works only while the state is pending, and removes the deposit; `credit` rejects a deposit that has been removed.
**Evidence:** test, `deposit not pending` and `unknown deposit`; model, `refund-xor-credit`.

### I4. A withdrawal is paid at most once

The lockbox keeps each paid id permanently. Any number of signed payments may exist, from any addresses. **It depends on no attestation,** so a wrong one cannot make it pay twice.
**Evidence:** test, `already paid`; model, `paid-once`.

### I5. The minted amount equals the credited amount

The call to `credit` names the token, the amount, the Midnight address and the deposit id. The lockbox compares each with the deposit, and the request id covers the whole call. `mint` computes that id again from its arguments.
**Evidence:** test, `deposit mismatch` for the token, the amount and the address, `unknown deposit` for the id, and `request id mismatch` for another amount, deposit and user; model, `bind-to-deposit`.

### I6. Funds leave the lockbox only as a refund or a recorded withdrawal

Only `refund` and `pay` send tokens. `pay` needs an address derived from the requester. The token contract orders `pay` in one place, with the token, the amount and the destination address on record.
**Evidence:** test, `caller is not the bridge`, also for the right address with another path, and every word of each order; argument, that Sig Network signs for these addresses nothing but the requester's requests ([convert.rs:34-41](https://github.com/sig-net/mpc/blob/bacdc5473790b499ef2ed9f7a217acfaa1e892a1/chain-signatures/chain-midnight/src/convert.rs#L34-L41)), and that [`paymentOrder`](../../../experiments/lockbox-contracts/common/token.compact) is the one place.

### I7. Pending funds are paid only to their depositor

`pay` refuses to leave less than `totalPending`. So what an issuer destroys is lost by the holders of the bridged token first, and by depositors only when nothing else is left. Nor does anyone who comes later pay for it: while funds are missing, `deposit` accepts nothing and `credit` credits nothing new. If pending funds were destroyed too, earlier depositors race, and whoever refunds first is paid.
**Evidence:** test, `would use pending funds` and `insufficient backing`; model, `segregate-pending`, `no-credit-when-short` and `no-deposit-when-short`, with an issuer who destroys funds in one run in five.

### I8. The credited balance of a token never exceeds its limit

`credit` reverts above it. **What this does not say:** an attacker with Sig Network's key empties what is there, and goes on taking what arrives. The limit caps the balance at any one time, not the total taken over time.
**Evidence:** test, `limit exceeded`, for a token's own limit and the default limit; model, `limit`.

## Access control

### I9. Only its depositor can refund a deposit, and only the holder of its secret can request its credit

`refund` compares the caller with the recorded depositor. The first `credit` has to come from the recorded credit address, a one-time address. The lockbox derives it itself, and the requester orders from it only for the secret behind its path. **A signed order can be sent by anyone** until its deadline, at most a day away.
**Evidence:** test, `caller is not the depositor`, `caller is not the credit address`, `order expired` and `deadline more than a day ahead`; argument, for the secret.

### I10. Only the owner of a withdrawal can change its destination

`changeDestination` takes in one unit of the withdrawal's ticket, a token type that is minted in one place, for the recorded owner. The owner can give this power away by passing the ticket on.
**Evidence:** test, for who gets a ticket and which token type is taken in; argument, that Midnight rejects a transaction that does not balance.

### I11. No account has special privileges

Only two checks compare the caller with a stored address: in `refund`, with the deposit's depositor, and in the first `credit`, with the deposit's credit address. What the constructors were given is sealed, or in the code. `pair` works once and is safe whoever calls it ([how the three contracts are made](contracts.md#deployment)). Neither contract on Midnight has a maintenance authority. The lockbox has no function that changes a limit, a key or the code. On Tron its creator keeps [three settings](contracts.md#differences-between-ethereum-and-tron) that touch no funds.
**Evidence:** test, `already paired`; argument for the rest.

### I12. After a deposit is credited, no secret is needed to complete it

Anyone can request the credit of a credited deposit again and mint it, send any payment again, and have a ticket made for an owner. Before crediting, the secret is needed, or the depositor's external wallet for the refund.
**Evidence:** test: someone who has only what is public replaces a lost attestation and mints the token; a withdrawal made without the requester is paid the same way.

## Liveness

### I13. While Sig Network is available, every deposit and withdrawal can progress

Take the [states](states.md) one by one. *Pending:* `refund`, which does not need Sig Network. *Credited:* request again; a repeated `credit` always returns true, and its return value can always be read. *Recorded:* `resubmitWithdrawal`, and if the destination address rejects the transfer, a new one.
**It assumes** a token that lets the lockbox send, a balance that no one lowered, and an owner who still has the Midnight wallet when an address has to be changed.
**Evidence:** model: at the end of every run everybody finishes; taking out `idempotent-credit`, `request-again`, `resubmit` or `change-destination` breaks it.

### I14. No third party can block a payment or a deposit

Every order goes from an address of its own, with its own nonces and its own gas funds. There is no queue that users share. **The one exception** is [a flood](../shared.md#request-flooding), and it holds up everybody only while it is paid for. An old order that someone sends can cost its owner one fee and one more request. Filling the [limit](#i8-the-credited-balance-of-a-token-never-exceeds-its-limit) with one's own funds stops new deposits from being credited; they can be refunded.
**Evidence:** argument.

### I15. A token cannot reenter the lockbox

The modifier `nonReentrant` sets `entered` before the first call to a token and clears it after the last. Every function that writes checks it first, and reverts with `reentrant call`.
**Evidence:** test, `reentrant call`, for a token that calls each of the four functions from inside a transfer.

Two more rules hold in both designs: [shared.md](../shared.md#common-invariants).

## Not verified

That the proofs can be made in a reasonable time; that wallets build such transactions; that Sig Network behaves as its code reads; that Tron runs this bytecode as Ethereum does; what the real USDC and USDT do. The model does not know gas funds, secrets, storage, or a request that Sig Network ignores.

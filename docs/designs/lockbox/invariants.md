# lockbox: what must always hold

Each rule, why it holds, and what shows it. **Shown** means one of three things, and none of them is a proof:

- **run**: a check in [the local run of the contracts](../../../experiments/lockbox-contracts/), named by what it prints. Forty faults were put into the contracts one at a time, and the run noticed each. Real circuits' logic and the lockbox's real bytecode, no proof, no network, a stand-in for the Signer.
- **model**: a rule in [the model](../../../experiments/lockbox-model/), named as `--break-each` names it. When that rule is taken out, the model fails.
- **argued**: only the reasoning here. These are the places to attack first.

**All of it is about a bridge that passed [the checks](../../architecture.md#checking-a-bridge-before-using-it).** One deployed over a planted first state, on either side, keeps none of these rules.

For each token, write **B** for the lockbox's balance, **W** for `waiting`, **C** for `counted`, **T** for tokens in people's hands, **U** for counted deposits that are not created yet, and **O** for recorded withdrawals not yet paid.

## Money

### I1. Every token has a dollar behind it: B >= W + C, and C = T + U + O

*The books of the lockbox.* `deposit` raises B and W by what arrived. `refund` lowers both by what left. `take` moves an amount from W to C. `pay` lowers B and C by the same. Each function checks what left the balance. B can be higher, because anybody may send tokens there by mistake.

*The two sides.* C rises only with a deposit that then stands in U, and `mint` moves it from U to T. `withdraw` moves an amount from T to O, and `pay` takes it from O and from C.

`deposit` and the first `take` check the first half before they do anything: `money is missing`.

**It assumes** true answers, and an issuer who does not lower the lockbox's balance. USDT on Ethereum has a function that destroys what a blocked address holds ([Tether's published source](https://github.com/tethercoin/USDT/blob/master/TetherToken.sol)).
**Shown:** run, the lockbox's three numbers after every part of the play, and the kind, amount and receiver of every creation. Model, after every step, as two equalities; `refund-or-count`, `executed-only`, `same-deposit` and `on-record` break it.

### I2. One deposit creates its token at most once

`created` keeps each used number for ever, and the lockbox gives each number once. It does not matter how often the deposit was asked for, or which answer is used.
**Shown:** run, `already created`, with a second true answer and after `clear`; model, `created-once`.

### I3. A deposit is refunded or gets its token, never both

`mint` needs a final `take`, and `take` and `refund` exclude each other: `refund` works only while the state is waiting, and removes the deposit; `take` refuses one that is gone.
**Shown:** run, `not waiting` and `no such deposit`; model, `refund-or-count`.

### I4. A withdrawal is paid at most once

The lockbox keeps each paid id for ever. Any number of signed payments may exist, from any addresses. **It depends on no answer,** so a wrong one cannot make it pay twice.
**Shown:** run, `already paid`; model, `paid-once`.

### I5. A token is created only for exactly what was counted

The call to `take` names the token, the amount, the Midnight address and the number, the lockbox compares each with the deposit, and the request's id covers the whole call. `mint` works that id out again from its arguments.
**Shown:** run, `not this deposit` for each word, and `answer to another request` for another amount, number and person; model, `same-deposit`.

### I6. Money leaves the lockbox only as a refund to its depositor, or as a recorded withdrawal

Only `refund` and `pay` send tokens. `pay` needs an address derived from the asker. The token contract orders `pay` in one place, with the asset, the amount and the address on record.
**Shown:** run, `not the bridge`, also for the right address with another path, and every word of each order; argued, that the signers sign for these addresses nothing but the asker's requests ([convert.rs:34-41](https://github.com/sig-net/mpc/blob/bacdc5473790b499ef2ed9f7a217acfaa1e892a1/chain-signatures/chain-midnight/src/convert.rs#L34-L41)), and that [`paymentOf`](../../../experiments/lockbox-contracts/common/token.compact) is the one place.

### I7. Waiting money is never used to pay anybody but its depositor

`pay` refuses to leave less than `waiting`. So what an issuer destroys is lost by the holders of the token first, and by depositors only when nothing else is left. Nor does anybody who comes later pay for it: while money is missing, `deposit` takes nothing in and `take` counts nothing new. If waiting money was destroyed too, those who had deposited before race, and whoever refunds first is paid.
**Shown:** run, `this would use waiting money` and `money is missing`; model, `keep-apart`, `nothing-missing` and `no-deposit`, with an issuer who destroys money in one game of five.

### I8. Counted money of a token never exceeds its limit

`take` refuses above it. **What this does not say:** a thief with the messenger's key empties what is there, and goes on taking what arrives. The limit bounds one moment.
**Shown:** run, `limit reached`, for a token's own limit and the common one; model, `limit`.

## Who can do what

### I9. Only its depositor can refund a deposit, and only the holder of its secret can order it counted

`refund` compares the caller with the recorded one. The first `take` has to come from the recorded one-time address, which the lockbox works out itself, and which the asker orders from only for the secret behind its path. **An order that is signed can be sent by anyone,** until it ends, within a day.
**Shown:** run, `not the depositor`, `not its one-time address`, `the order has ended` and `ends more than a day ahead`; argued, for the secret.

### I10. Only the owner of a withdrawal can change where it goes

`changeAddress` takes in one unit of a kind that is created in one place, for the recorded owner. The owner can give this away by passing the ticket on.
**Shown:** run, for who gets a ticket and which kind is taken in; argued, for Midnight's refusal of a transaction that does not balance.

### I11. Nobody has a power that others do not

No function compares its caller with a stored address but `refund`, with the deposit's depositor, and the first `take`, with the deposit's one-time address. What the constructors were given is sealed, or in the code. `pair` works once and is safe in anybody's hands ([how the three are made](contracts.md#how-the-three-are-made)). Neither contract on Midnight has a maintenance authority. The lockbox has no function that changes a limit, a key or the code. On Tron its creator keeps [three settings](contracts.md#where-ethereum-and-tron-differ) that touch no money.
**Shown:** run, `already paired`; argued for the rest.

### I12. After counting, no secret is needed to finish anything

Anyone asks again for a counted deposit and mints it, sends any payment again, and has a ticket made for an owner. Before counting, the secret is needed, or the depositor's outside wallet for the refund.
**Shown:** run: a lost answer is replaced and the token created by somebody who has only what is public; a withdrawal made without the asker is paid the same way.

## Never stuck

### I13. While the messenger is healthy, every state of a deposit and a withdrawal has a way on

Take the [states](states.md) one by one. *Waiting:* `refund`, which needs no messenger. *Counted:* ask again; the second `take` always answers, and its return can always be read. *Recorded:* `sendAgain`, and if the address refuses, a new one.
**It assumes** a token that lets the lockbox send, a balance that nobody lowered, and an owner who still has the Midnight wallet when an address has to be changed.
**Shown:** model: at the end of every game everybody finishes; `true-again`, `ask-again`, `send-again` and `new-address` break it.

### I14. No stranger can hold up a payment or a deposit

Every order goes from an address of its own, with its own nonces and its own fee money. There is no queue that people share. **The one exception** is [a flood](../shared.md#a-stranger-floods-the-bridge), and it holds up everybody only while it is paid for. An old order that somebody sends can cost its owner one fee and one more request. Filling the [limit](#i8-counted-money-of-a-token-never-exceeds-its-limit) with money of one's own closes the bridge to new deposits, which go back.
**Shown:** argued.

### I15. A token cannot make the lockbox act twice at once

`busy` is set before the first call to a token and cleared after the last. Every function that writes checks it first.
**Shown:** run, `busy`, for a token that calls each of the four functions from inside a transfer.

Two more rules hold in both designs: [shared.md](../shared.md#two-rules-that-both-keep).

## What nothing here shows

That the proofs can be made in a reasonable time; that wallets build such transactions; that the signers behave as their code reads; that Tron runs this bytecode as Ethereum does; what the real USDC and USDT do. The model does not know fee money, secrets, storage, or a request the signers ignore.

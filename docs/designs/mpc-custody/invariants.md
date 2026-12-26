# mpc-custody: what must always hold

Each rule, why it holds, and what shows it. **Shown** means one of three things, and none of them is a proof:

- **run**: a check in [the local run of the contracts](../../../experiments/mpc-custody-contracts/), named by what it prints. Twenty faults were put into the contracts one at a time, and the run noticed each. Real circuits' logic, no proof, no network, a stand-in for the Signer.
- **model**: a rule in [the model](../../../experiments/mpc-custody-model/), named as `--break-each` names it. When that rule is taken out, the model fails.
- **argued**: only the reasoning here. These are the places to attack first.

**All of it is about a bridge that passed [the checks](../../architecture.md#checking-a-bridge-before-using-it).** One deployed over a planted first state keeps none of these rules.

For each token, write **M** for what is at the main address, **T** for tokens in people's hands, **U** for deposits that reached the main address and are not created yet, and **W** for recorded withdrawals not yet paid.

## Money

### I1. Every token has a dollar behind it: M >= T + U + W

T rises only in `mint`, by an amount that an answer says has moved to the main address, and in `finish`, by an amount whose payment is shown not to have happened. M falls only when a lane pays a recorded withdrawal, whose tokens were taken in first. M can be higher, because anybody may send tokens to the main address by mistake.

**It assumes** true answers, a listed token that moves the full amount or fails, and an issuer who neither takes nor destroys. USDT on Ethereum has a function that destroys what a blocked address holds.
**Shown:** model, after every step, as an equality; `executed-only` and `answer-first` break it. Run: the kind, the amount and the receiver of every creation, and the kind and amount of everything taken in.

### I2. One counted transfer creates its token at most once

An answer names one request; a request's id covers the asker, the path and every field of the outside transaction; `created` keeps each used id for ever. Two requests that differ in anything are two transactions, and each needs its own money to move.
**Shown:** run, `already created`, also after `clear`; model, `created-once`.

### I3. A deposit is counted or sent out, never both

Both are transfers from the same address, and the outside network lets the balance leave once. `mint` accepts only a transfer to the main address, and `sendOut` refuses the main address as a destination, so an answer to one can never serve as the other.
**Shown:** run, `address not allowed` and `answer to another request`; model, where both compete for one balance.

### I4. A withdrawal is paid at most once

*Ethereum:* a withdrawal owns one nonce of its lane. `withdraw` gives each number once and `sendAgain` accepts only that one. Ethereum accepts a number once.
*Tron:* there is one transaction for each withdrawal. `remind` refuses anything else, and Tron refuses the same transaction twice ([Manager.java:865-870](https://github.com/tronprotocol/java-tron/blob/d0c6f76fc811345e82d0567b61f4528156345ab5/framework/src/main/java/org/tron/core/db/Manager.java#L865-L870)).
**Shown:** run, `not the lane's next number`, `not this withdrawal's number`, `not the same request`; model, `one-number` (without it, games end stuck).

### I5. A withdrawal is paid or its token returned, never both

`finish` returns the token only on `failed`, where the nonce is used up, or on Tron also on `unviable`, where the expiry has passed. After either, no signed payment for this withdrawal can land.
**On Tron it assumes** that the signers' endpoints served every block: see [the README, item 7](README.md#what-it-does-not-protect-against).
**Shown:** run, `another attempt may have landed`; model, `no-unviable`.

### I6. An answer closes only the withdrawal it belongs to

*Ethereum:* `finish` rebuilds the payment from the record and compares both the id and the nonce. *Tron:* it compares the id itself, and two withdrawals of one lane never share an expiry (`expiry not after the lane's last`).
**Shown:** run, `not this withdrawal's number` and `answer to another request` for two equal withdrawals; model, `same-number`.

### I7. Money leaves the main address only as a recorded withdrawal

From the main path the contracts order only `approve`, for lanes. From a lane's path they order only `transferFrom` for a recorded withdrawal. The first byte of a path keeps the three kinds of address apart.
**Shown:** argued, from the code: [`orderFor` is called in four places](../../../experiments/mpc-custody-contracts/common/token.compact), one for each kind of order, and nothing else builds one. The run compares each order, word by word, with what it should be.

## Who can do what

### I8. Only the owner of a Midnight address can send its deposit anywhere but to the main address

`sendOut` takes in one unit of a token that was created for that address, for that destination and that end time, and only its holder can spend it. **What this does not say:** anyone can still move the deposit to the main address, also when that address is frozen: [flow](flows.md#an-issuer-freezes-the-bridges-money). The owner can give this away by passing the ticket on.
**Shown:** run, for the unit and the kind taken in; argued, for Midnight's refusal of a transaction that does not balance.

### I9. Nobody can change where a withdrawal goes

Its destination and return address are written once, and no circuit changes them. `sendAgain` and `remind` read them from the record.
**Shown:** argued, from the one place in each network's code that writes a withdrawal; run, for the payment ordered again by `sendAgain` and for who gets a returned token.

### I10. Nobody has a power that others do not

No circuit compares its caller with a stored person. The constructor's values are sealed. `pair` works once and is safe in anybody's hands ([how the pair is made](contracts.md#how-the-pair-is-made)). Neither contract has a maintenance authority. 
**Shown:** run, `already paired`; argued for the rest.

### I11. No secret is needed to finish anything

The only secret is a lane's, and only `withdraw` asks for it. What `mint` needs beyond the request, the person's address and index, is kept beside it. What `remind` needs on Tron is in the withdrawal's record.
**Shown:** run: `count`, `mint`, `sendAgain`, `remind`, `finish` and `clear` are all called without it, also for a withdrawal that was made without the asker.

## Never stuck

### I12. While the signers are healthy, every state of a deposit and a withdrawal has a way on

Take the [states](states.md) one by one: each has a step that anyone, or the owner, can take, and none depends on an answer that cannot be given, because the return of a listed token can always be read.
**It assumes** that a lost answer can be brought back ([N5](../../open-questions.md#for-sig-network)), that no issuer has frozen an address, and that strangers do not get in first for ever: see [a stranger interferes](flows.md#a-stranger-interferes).
**Shown:** model: at the end of every game each person finishes from signed answers alone; `ask-again` and `next-number` break it.

### I13. The asker can always become small enough to be read

Every entry in it can be removed by anyone about an hour after it was last asked ([exactly when](contracts.md#clear)), and removing one never takes away a right, because no circuit reads a request back.
**Shown:** run, for `clear` and for `mint` after it.

### I14. A called circuit uses no witness

Compact accepts such a circuit and the runtime refuses to run it ([compact-reference.mdx:820-827](https://github.com/LFDT-Minokawa/compact/blob/60d8bf03033698ffcad47d905f861fcfae639859/doc/compact-reference.mdx?plain=1#L820-L827)). So a circuit that splits bytes with a witness compiles and can never be called; [`bytes.compact`](../../../experiments/mpc-custody-contracts/common/bytes.compact) compares instead.
**Shown:** run: all five called circuits are called by the asker, and neither contract declares a witness.

## What nothing here shows

That the proofs can be made in a reasonable time; that wallets build such transactions; that the signers behave as their code reads; that Ethereum and Tron accept what is signed; that nobody can burn fee money (somebody can). The model does not know fee money, lanes being opened, tickets, storage, or a request the signers ignore.

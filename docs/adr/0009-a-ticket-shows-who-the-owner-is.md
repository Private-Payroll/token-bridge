# 0009: A ticket shows who the owner is

Status: **proposed**, 27 December 2026. In mpc-custody for a deposit, in the lockbox design for a withdrawal.

## The situation

In mpc-custody the owner of a deposit may send it anywhere until it is counted. In the lockbox design the owner of a withdrawal may change where it goes until it is paid. Nobody else may do either. Both owners are Midnight addresses, so a contract has to know that whoever calls it controls one.

## The decision

The token contract creates one unit of a token for that address: a **ticket**. Whoever gives it back has shown that he holds it, and Midnight lets only the owner spend it. Anyone may have a ticket made, because it always goes to the owner.

## What follows

- No secret that could be lost: the Midnight wallet is enough.
- One more transaction, before `sendOut` or `changeAddress`.
- A ticket can be passed on, and then its holder can use it: the danger in [mpc-custody](../designs/mpc-custody/states.md#a-ticket) and in the [lockbox design](../designs/lockbox/states.md#a-ticket).
- **The two tickets differ.** In mpc-custody one names a destination and an end time, and the contract keeps what each does, because nothing else on Midnight says that there is a deposit. In the lockbox design one names only a withdrawal, which is on record already, and the destination is given when it is used. That takes no storage. It lasts until the payment is made.

## What was refused

| Instead | Why not |
|---|---|
| `kernel.caller()`, which is meant to name the person when all public tokens in a transaction are his | it cannot be used for that yet: outside the chain the call reads "nobody", and then fails on chain ([midnight-ledger.ss:330-341](https://github.com/LFDT-Minokawa/compact/blob/60d8bf03033698ffcad47d905f861fcfae639859/compiler/midnight-ledger.ss#L330-L341)). If that changes, tickets can go: [M4](../open-questions.md#for-midnight) |
| A signature by the owner's key, checked in the circuit | a Midnight address can be the hash of a secp256k1 key ([coin.rs:929-936](https://github.com/midnightntwrk/midnight-ledger/blob/80cdb4c8ef8fd392e805aacd6c8c8e1e61e907cd/coin-structure/src/coin.rs#L929-L936)), and Compact can check that curve. It would shut out every address of the other kind, and we have not tried whether wallets sign for it |
| A secret chosen for each deposit or withdrawal | lost secret, lost way out. A person who pays from an exchange has nowhere to keep it. With it a withdrawal could get stuck for good |

## What shows it

The making and use of both kinds, and the refusal and end of mpc-custody's, were run in the local machine: [mpc-custody](../../experiments/mpc-custody-contracts/), [lockbox](../../experiments/lockbox-contracts/). That only its owner can spend it is Midnight's rule, and was not run.

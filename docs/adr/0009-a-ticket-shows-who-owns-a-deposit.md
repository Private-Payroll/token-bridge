# 0009: A ticket shows who owns a deposit

Status: **proposed**, 27 December 2026. For the mpc-custody design only.

## The situation

Until a deposit is counted, its owner may send it anywhere, and nobody else may. The deposit address belongs to a Midnight address. So a contract has to know that whoever calls it controls that Midnight address.

## The decision

The token contract creates one unit of a token for that address: a **ticket**, good for one destination and until one time. Whoever gives it back has shown that he holds it, and Midnight lets only the owner spend it. Anyone may have a ticket made, because it always goes to the owner.

## What follows

- No secret that could be lost: the Midnight wallet is enough.
- One more transaction, before `sendOut`.
- A ticket can be passed on, and then its holder can use it: [the danger](../designs/mpc-custody/states.md#a-ticket).

## What was refused

| Instead | Why not |
|---|---|
| `kernel.caller()`, which is meant to name the person when all public tokens in a transaction are his | it cannot be used for that yet: outside the chain the call reads "nobody", and then fails on chain ([midnight-ledger.ss:330-341](https://github.com/LFDT-Minokawa/compact/blob/60d8bf03033698ffcad47d905f861fcfae639859/compiler/midnight-ledger.ss#L330-L341)). If that changes, tickets can go: [M4](../open-questions.md#for-midnight) |
| A signature by the owner's key, checked in the circuit | a Midnight address can be the hash of a secp256k1 key ([coin.rs:929-936](https://github.com/midnightntwrk/midnight-ledger/blob/80cdb4c8ef8fd392e805aacd6c8c8e1e61e907cd/coin-structure/src/coin.rs#L929-L936)), and Compact can check that curve. It would shut out every address of the other kind, and we have not tried whether wallets sign for it |
| A secret chosen for each deposit | lost secret, lost way back. A person who pays from an exchange has nowhere to keep it |

## What shows it

The making, use, refusal and end of a ticket were run in the [local machine](../../experiments/mpc-custody-contracts/). That only its owner can spend it is Midnight's rule, and was not run.

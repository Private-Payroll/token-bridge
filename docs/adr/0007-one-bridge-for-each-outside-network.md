# 0007: One bridge for each outside network

Status: **proposed**, 27 December 2026

## The situation

Ethereum and Tron sign different transactions. A request's type is fixed when the asker is compiled, and one list holds one type. On Ethereum a payment is tried again by nonce, on Tron by expiry.

## The decision

One pair of contracts for each outside network, from one source where the two agree.

## What follows

- Each contract is simpler, and a problem on one network stays there.
- USDT from Ethereum and USDT from Tron are two different tokens on Midnight. Exchanging them is left to others.
- Twice the deployments to check.

## What was refused

| Instead | Why not |
|---|---|
| One pair that serves both | two lists of requests, both kinds of circuit, and one flood stops both |
| One token for both networks | money could be missing on one side while the other has plenty, and nobody holds a key to move it |

## What shows it

Both were compiled and run in the local machine from shared source files.

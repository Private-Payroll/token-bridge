# 0007: One bridge per external chain

Status: **proposed**, 27 December 2026

## Context

Ethereum and Tron sign different transactions. The type of a request is fixed when the requester is compiled, and one list holds one type. A payment is retried by nonce on Ethereum, and by expiry on Tron.

## Decision

One pair of contracts for each external chain, built from shared source where the two chains agree.

## Consequences

- Each contract is simpler, and a problem on one network stays there.
- USDT from Ethereum and USDT from Tron are two different tokens on Midnight. Exchanging them is left to others.
- There are twice as many deployments to check.

## Alternatives considered

| Instead | Why not |
|---|---|
| One pair that serves both | two lists of requests and both kinds of circuit would be needed, and one flood would stop both chains |
| One bridged token for both networks | funds could be missing on one side while the other has plenty, and no one holds a key to move them |

## Evidence

Both were compiled from shared source files and run in local tests.

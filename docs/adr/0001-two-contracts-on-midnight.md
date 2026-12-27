# 0001: Two contracts on Midnight

Status: **proposed**, 27 December 2026

## Context

For each request, Sig Network's nodes read the whole state of the requesting contract. If that state is above 7 MiB, they drop the request and leave only a line in their log ([transport.rs:18-22](https://github.com/sig-net/mpc/blob/bacdc5473790b499ef2ed9f7a217acfaa1e892a1/chain-signatures/chain-midnight/src/rpc/transport.rs#L18-L22), [indexer.rs:434-441](https://github.com/sig-net/mpc/blob/bacdc5473790b499ef2ed9f7a217acfaa1e892a1/chain-signatures/chain-midnight/src/indexer.rs#L434-L441)). A bridge has to remember every used deposit permanently ([0008](0008-record-every-minted-deposit.md)). In one contract those records would reach the limit in ordinary use, and a third party could reach it on purpose with tiny withdrawals that no one pays to send. After that nothing could ever be signed again, and all the funds on the external chain would be locked.

## Decision

We use two contracts. The **requester** holds waiting requests and nothing permanent, and anyone can prune it. The **token contract** holds every permanent record, and Sig Network's nodes never read it.

## Consequences

- The limit can delay everybody, but it cannot end the bridge.
- A request needs three proofs in one transaction, where one contract would need two.
- Users have to check the two contracts as a pair, in both directions ([how](../architecture.md#verifying-a-bridge-before-use)).
- Someone has to prune old requests.

## Alternatives considered

| Instead | Why not |
|---|---|
| One contract that stops taking requests near the limit | it would then hold funds whose payment it can never request |
| One contract with a minimum amount for deposits | it delays the limit and does not remove it |
| Waiting for the limit to change | asked as [N8](../open-questions.md#for-sig-network). If only the one request were read, one contract would be enough |

## Evidence

Both contracts were compiled and run together in local tests, for [mpc-custody](../../experiments/mpc-custody-contracts/) and for the [lockbox](../../experiments/lockbox-contracts/). They have never run on a network.

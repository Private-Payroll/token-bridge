# 0001: Two contracts on Midnight

Status: **proposed**, 27 December 2026

## The situation

For each request, the messenger's nodes read the whole state of the contract that asks, and drop the request with only a line in their log if that state is above 7 MiB ([transport.rs:18-22](https://github.com/sig-net/mpc/blob/bacdc5473790b499ef2ed9f7a217acfaa1e892a1/chain-signatures/chain-midnight/src/rpc/transport.rs#L18-L22), [indexer.rs:434-441](https://github.com/sig-net/mpc/blob/bacdc5473790b499ef2ed9f7a217acfaa1e892a1/chain-signatures/chain-midnight/src/indexer.rs#L434-L441)). A bridge has to remember every used deposit for ever ([0008](0008-remember-every-used-deposit.md)). In one contract those records would reach the limit in ordinary use, and a stranger could get there on purpose with tiny withdrawals that nobody pays to send. After that nothing could ever be signed again, and all the money outside would be stuck.

## The decision

We use two contracts. The **asker** holds waiting requests and nothing permanent, and anyone can clear it. The **token contract** holds every permanent record, and the nodes never read it.

## What follows

- The limit can delay everybody, and cannot end the bridge.
- A request needs three proofs in one transaction, where one contract would need two.
- People have to check a pair, in both directions ([how](../architecture.md#checking-a-bridge-before-using-it)).
- Somebody has to clear.

## What was refused

| Instead | Why not |
|---|---|
| One contract that stops taking requests near the limit | it would then hold money it can never ask for |
| One contract with a smallest amount for deposits | it slows the end and does not remove it |
| Waiting for the limit to change | asked as [N8](../open-questions.md#for-sig-network). If only the one request were read, one contract would do |

## What shows it

Both contracts were compiled and run together in a local machine, for [mpc-custody](../../experiments/mpc-custody-contracts/) and for the [lockbox](../../experiments/lockbox-contracts/). Never on a network.

# 0004: Act on outcomes, not on return data

Status: **proposed**, 27 December 2026

## Context

A signed attestation names one exact transaction and says executed, failed or unviable. It also commits to what the call returned. Tokens differ in what they return: USDT returns nothing on Ethereum ([Etherscan, verified source](https://etherscan.io/token/0xdac17f958d2ee523a2206206994597c13d831ec7#code)), and returns "false" on Tron when the transfer succeeded ([Sig Network's Tron example](https://github.com/sig-net/midnight-examples/blob/fe064a6d59a191c7265af1ca4aab357e2d0a4bc8/examples/tron-vault/docs/deposit.md?plain=1#L54-L61)). And Sig Network gives no attestation at all when the return data does not fit what the request declared ([ops.rs:667-687](https://github.com/sig-net/mpc/blob/bacdc5473790b499ef2ed9f7a217acfaa1e892a1/chain-signatures/node/src/stream/ops.rs#L667-L687)).

## Decision

The contracts read only the signed **outcome**. The return data is declared so that it always fits, and is never read. In the lockbox design the only contract ever called is our own, which returns true or reverts.

## Consequences

- No unusual return value of a token can lock funds.
- An attestation can be checked without fetching the output from anywhere ([Signet.compact:420-465](https://github.com/sig-net/midnight-integration/blob/9f7aae02a4d880b6d947bd551c96bf68fac9dbdb/packages/signet-midnight/src/Signet.compact#L420-L465)), whatever format a Sig Network release writes the output in.
- "Executed" has to mean "the funds moved". The lockbox ensures this itself, from its own balance ([0013](0013-measure-balances-not-return-values.md)). In mpc-custody **only a token that fails when it cannot move the full amount may be supported** ([A4](../open-questions.md#for-anyone)).

## Alternatives considered

| Instead | Why not |
|---|---|
| Check that the call returned true | USDT would fail on both networks |
| A special case for each token | a list of exceptions that cannot be changed later |

## Evidence

Run in local tests for a token that returns nothing and one that returns a word of zero, in both designs.

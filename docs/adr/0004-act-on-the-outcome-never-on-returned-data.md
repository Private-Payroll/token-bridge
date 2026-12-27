# 0004: Act on the outcome, never on returned data

Status: **proposed**, 27 December 2026

## The situation

A signed answer names one exact transaction and says executed, failed or unviable. It also commits to what the call returned. Tokens differ in what they return: USDT returns nothing on Ethereum ([Etherscan, verified source](https://etherscan.io/token/0xdac17f958d2ee523a2206206994597c13d831ec7#code)) and "false" on Tron when the transfer worked ([Sig Network's Tron example](https://github.com/sig-net/midnight-examples/blob/fe064a6d59a191c7265af1ca4aab357e2d0a4bc8/examples/tron-vault/docs/deposit.md?plain=1#L54-L61)). And a return that does not fit what the request declared is never answered at all ([ops.rs:667-687](https://github.com/sig-net/mpc/blob/bacdc5473790b499ef2ed9f7a217acfaa1e892a1/chain-signatures/node/src/stream/ops.rs#L667-L687)).

## The decision

The contracts read only the signed **outcome**. What the call returned is declared so that it always fits, and is never looked at. In the lockbox design the only contract ever called is our own, which answers "true" or fails.

## What follows

- No token's unusual return can strand money.
- An answer can be checked without fetching the output from anywhere ([Signet.compact:420-465](https://github.com/sig-net/midnight-integration/blob/9f7aae02a4d880b6d947bd551c96bf68fac9dbdb/packages/signet-midnight/src/Signet.compact#L420-L465)), and whatever form a release of the signers writes the output in.
- "Executed" has to mean "the money moved". The lockbox makes sure of that itself, from its own balance ([0013](0013-measure-the-balance-and-ask-the-token-nothing.md)). In mpc-custody **only a token that fails when it cannot move the full amount may be listed** ([A4](../open-questions.md#for-anyone)).

## What was refused

| Instead | Why not |
|---|---|
| Check that the return is "true" | USDT would fail on both networks |
| A special case for each token | a list of oddities that cannot be changed later |

## What shows it

Run in the local machine for a token that returns nothing and one that returns a word of zero, in both designs.

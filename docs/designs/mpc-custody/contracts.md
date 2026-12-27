# mpc-custody: contracts

Both contracts are in Compact, on Midnight. There is one pair for each external chain. **This design has no contract on the external chain:** the bridge has only plain addresses there, specified [below](#external-chain-addresses) with the same care.

The code this page describes is in [experiments/mpc-custody-contracts](../../../experiments/mpc-custody-contracts/). It compiles with Compact 0.37.0 and local tests run both contracts together. It has never been proved, deployed or audited, and it is not ready for use. Where this page and that code differ, one of them is wrong: please open an issue.

**Read [what both designs share](../shared.md#table-conventions) first:** how to read the tables, the requester and its `pair`, request circuits and `prune`, the types `Order` and `TxFields`, and what to pass in them. This page has the rest.

- [Deployment](#deployment)
- [Types](#types)
- [Bounds on the transaction fields](#bounds-on-the-transaction-fields)
- [The requester](#the-requester)
- [The token contract](#the-token-contract)
- [Concurrent use](#concurrent-use)
- [External chain addresses](#external-chain-addresses)
- [Circuit sizes](#circuit-sizes)

## Deployment

| Step | Who | What | If it goes wrong |
|---|---|---|---|
| 1 | the deployer | deploys the requester, with no maintenance authority | discard it |
| 2 | the deployer | deploys the token contract, with no maintenance authority and with the requester's address, the root key, the chain id (Ethereum only) and the token list | discard it |
| 3 | anyone | `requester.pair(token contract)` | if a third party paired another contract first, discard both. Nothing is at stake yet |
| 4 | the deployer | publishes the source, the values given in step 2 and the nonce of each deployment | without them no one can check, and no one should use it |
| 5 | every user | checks the pair, as [architecture.md](../../architecture.md#verifying-a-bridge-before-use) says | do not use it |

No key is made at any step. The deployer has no power afterwards **only if** step 5 was done, because nothing on Midnight proves that a constructor ran.

**Each contract has to fit in one deployment,** because an authority that adds circuits later would be a key. The token contract has nine verifier keys of at most 2,745 bytes, so less than 25,000 bytes, and under 1,000 bytes of state. The ledger starts with a limit of 50,000 bytes written in a block ([structure.rs:1283-1296](https://github.com/midnightntwrk/midnight-ledger/blob/80cdb4c8ef8fd392e805aacd6c8c8e1e61e907cd/ledger/src/structure.rs#L1283-L1296)). Passport's contract with 18 keys passed that limit ([Passport, contract README](https://github.com/midnightntwrk/passport/blob/49e4173acfd71750f61d322b181ccaa89b56edb2/contract/README.md?plain=1#L663-L668)). Neither of ours has been deployed.

## Types

An order's words are `N` = 3 here, and its target is always an external token.

```compact
// What the requester keeps beside a request
struct RequestDetails { requestedAt: Uint<64>; to: UserAddress; index: Uint<64>; }

struct TokenConfig { returnsValue: Boolean; minAmount: Uint<64>; }
struct Ticket { path: Bytes<32>; destination: Bytes<20>; deadline: Uint<64>; }

struct Withdrawal {
  token: Bytes<20>; amount: Uint<64>; destination: Bytes<20>; refundTo: UserAddress; payout: Bytes<32>;
  nonce: Uint<64>;               // Ethereum
  fields: TxFields;              // Tron, so that anyone can resubmit the same request
}
```

## Bounds on the transaction fields

Both contracts build a request with the same source file, and it carries checks that only this design needs. They are named **R** in the tables:

| | Ethereum | Rejection message |
|---|---|---|
| R1 | 100,000 <= `gasLimit` <= 1,000,000 | `gas limit out of range` |
| R2 | `maxPriorityFeePerGas` <= `maxFeePerGas` | `priority fee above max fee` |

| | Tron | Rejection message |
|---|---|---|
| R1 | 0 < `feeLimit` <= 15,000,000,000 sun (15,000 TRX) | `fee limit out of range` |
| R2 | the block time is at most 24 hours before `expiration` | `expiration more than a day ahead` |

R1 has an upper bound on gas because a transaction that asks for more than a block allows can never land, and would hold its nonce permanently. **There is no bound on `maxPriorityFeePerGas` or `maxFeePerGas`,** so whoever makes a request chooses how much of the gas funds at that address it may burn: see [third-party griefing](flows.md#third-party-griefing).

**The lower bound of 100,000 can never be changed.** No supported token needs more, as far as we know. If one ever did, a third party could make every withdrawal of it fail by `resubmitWithdrawal` with too little, at the cost of the gas funds each time. So it has to be measured before anything is built ([A5](../../open-questions.md#for-anyone)).

## The requester

As [both designs have it](../shared.md#the-requester), with one difference: `requestDetails` keeps a `RequestDetails`. For `requestCredit` it says whose deposit it is, because the request holds only a hash of that, and `mint` needs it. For the other circuits `to` and `index` are empty.

```compact
constructor()

circuit pair(contractRef: TokenContract): [];
circuit requestCredit(
  signer: SignetSigner, now: Uint<64>, token: Bytes<20>, amount: Uint<64>,
  to: UserAddress, index: Uint<64>, fields: TxFields
): RequestId;
circuit reclaimDeposit(
  signer: SignetSigner, now: Uint<64>, token: Bytes<20>, amount: Uint<128>,
  destination: Bytes<20>, to: UserAddress, index: Uint<64>, deadline: Uint<64>, fields: TxFields
): RequestId;
circuit openPayoutAddress(
  signer: SignetSigner, now: Uint<64>, token: Bytes<20>, commitment: Bytes<32>,
  fields: TxFields
): RequestId;
circuit withdraw(
  signer: SignetSigner, now: Uint<64>, token: Bytes<20>, amount: Uint<64>,
  destination: Bytes<20>, refundTo: UserAddress, secret: Bytes<32>, fields: TxFields
): RequestId;
circuit resubmitWithdrawal(signer: SignetSigner, now: Uint<64>, withdrawalId: RequestId, fields: TxFields): RequestId;
circuit prune(ids: Vector<4, RequestId>): [];
```

- **In the requester, R is checked after the time,** when the request is built. `withdraw`, and `resubmitWithdrawal` on Tron, also check it earlier, in the token contract.
- **Everything is public except the payout address's secret** in `withdraw`: see [below](#withdraw).
- **A false or old Signer address in `reclaimDeposit`** costs the owner a new ticket. Anything else is simply requested again.

## The token contract

It decides what may be ordered, mints the bridged token, and keeps every permanent record.

### Ledger state

| Index | Field | Type | Size | Written by |
|---|---|---|---|---|
| 0 | `requester` | `ContractAddress`, sealed | 32 | the constructor |
| 1 | `rootKey` | `Secp256k1Point`, sealed | 65 | the constructor |
| 2 | `chainId` (Ethereum only) | `Uint<64>`, sealed | 8 | the constructor |
| 3 | `supportedTokens` | `Map<Bytes<20>, TokenConfig>`, sealed | 29 for each | the constructor. Two tokens on Ethereum, one on Tron |
| 4 | `responseKey` | `Secp256k1Point`, sealed | 65 | the constructor |
| 5 | `mainAddress` | `Bytes<20>`, sealed | 20 | the constructor |
| 6 | `minted` | `Set<RequestId>` | 97 for each deposit on Ethereum, 96 on Tron | `mint`. **Never removed** |
| 7 | `withdrawals` | `Map<RequestId, Withdrawal>` | with the next row, 328 for each on Ethereum, 364 on Tron | `withdraw`; `settleWithdrawal` removes |
| 8 | `nextPayoutNonce` (Ethereum), `lastPayoutExpiration` (Tron) | `Map<Bytes<32>, Uint<64>>`: the payout address's next nonce on Ethereum, its last expiration on Tron | above | `withdraw`. **Never removed** |
| 9 | `tickets` | `Map<Bytes<32>, Ticket>`, by the ticket's [domain](messages.md#token-types): says what the ticket does | 174 for each | `issueTicket`; `reclaimDeposit` and `pruneTicket` remove |

On Tron, with no chain id, each index after 1 is one lower. Sig Network never reads this contract, so no limit we know of applies to its size ([M6](../../open-questions.md#for-midnight)). Every field is exported, so that anyone can read it by name. `payout` and the keys of that map are always the payout address's 32 byte **path**, not its commitment. A payout address with no entry reads as 0, on both networks.

### Interface

```compact
// Ethereum
constructor(
  requesterAddress: ContractAddress, root: Secp256k1Point, chain: Uint<64>,
  tokens: Vector<2, Bytes<20>>, configs: Vector<2, TokenConfig>
)
// Tron
constructor(
  requesterAddress: ContractAddress, root: Secp256k1Point, tokens: Vector<1, Bytes<20>>,
  configs: Vector<1, TokenConfig>
)

circuit mint(
  attestation: RespondBidirectionalEventV1, token: Bytes<20>, amount: Uint<64>,
  to: UserAddress, index: Uint<64>, fields: TxFields
): [];
circuit issueTicket(to: UserAddress, index: Uint<64>, destination: Bytes<20>, deadline: Uint<64>): [];
circuit pruneTicket(domain: Bytes<32>): [];
circuit settleWithdrawal(attestation: RespondBidirectionalEventV1, withdrawalId: RequestId, fields: TxFields): [];   // Ethereum
circuit settleWithdrawal(attestation: RespondBidirectionalEventV1, withdrawalId: RequestId): [];                     // Tron

// Called by the requester
circuit requestCredit(token: Bytes<20>, amount: Uint<64>, to: UserAddress, index: Uint<64>): Order<3>;
circuit reclaimDeposit(
  token: Bytes<20>, amount: Uint<128>, destination: Bytes<20>, to: UserAddress,
  index: Uint<64>, deadline: Uint<64>
): Order<3>;
circuit openPayoutAddress(token: Bytes<20>, commitment: Bytes<32>): Order<3>;
circuit withdraw(
  token: Bytes<20>, amount: Uint<64>, destination: Bytes<20>, refundTo: UserAddress,
  secret: Bytes<32>, fields: TxFields
): Order<3>;
circuit resubmitWithdrawal(withdrawalId: RequestId, fields: TxFields): Order<3>;
```

It never calls another contract, and does not look at who calls it ([decision 2](../../adr/0002-the-requester-calls-the-token-contract.md)). Called without the requester, nothing is signed:

- `requestCredit`, `openPayoutAddress` and `resubmitWithdrawal` then have no effect at all.
- `withdraw` receives the bridged token and records the withdrawal. Anyone can request the payment afterwards, from the public record, with `resubmitWithdrawal`. On Tron that should be soon: see [`resubmitWithdrawal`](#resubmitwithdrawal-tron).
- `reclaimDeposit` uses up the ticket. Its owner issues another.

### `constructor`

| | |
|---|---|
| Checks | 1. the root key is not the point at infinity: `root key not set` |
| | 2. the response key is not the point at infinity: `response key not set`. It could only be empty with a root key chosen for that, and nothing could then be proved |
| | 3. for each token, not the zero address and not named twice: `zero or duplicate token` |
| Writes | every sealed field. `responseKey` and `mainAddress` are [derived](../shared.md#addresses-and-keys) from `root` and `requesterAddress` |

**What it is given.** The list can never be changed, so each value matters permanently. These are what we propose:

| Bridge | Token | Address | `returnsValue` | `minAmount` |
|---|---|---|---|---|
| Ethereum | USDC | `a0b86991c6218b36c1d19d4a2e9eb0ce3606eb48` | true | 1,000,000, which is 1 USDC |
| Ethereum | USDT | `dac17f958d2ee523a2206206994597c13d831ec7` | false: it returns nothing | 1,000,000 |
| Tron | USDT | `a614f803b6fd780986a42c78ec9c7f77e6ded13c` | true: it returns a word, even if that word is "false" | 1,000,000 |

`minAmount` is in the token's smallest unit. Too high, and small deposits can only be reclaimed. Too low, and [third-party griefing](flows.md#third-party-griefing) gets cheap. The [root key](../shared.md#sig-networks-keys-and-contracts) is the published one for the Midnight network, **never** the one of the worked example.

**What it cannot check, and users must:**

- that each supported token exists, and **fails** when it cannot move the full amount ([A4](../../open-questions.md#for-anyone));
- that `returnsValue` is right. With a wrong one Sig Network never attests, and every deposit of that token that is credited is locked. Deposit and withdraw a small amount of each token before anyone relies on a bridge;
- that `chain` is the network Sig Network watches.

### `requestCredit`

Orders a deposit to be moved to the main address.

| | |
|---|---|
| Who | anyone |
| 1 | the token is supported: `unsupported token` |
| 2 | `amount` > 0 and >= the token's `minAmount`: `amount below minimum` |
| Writes | nothing |
| Returns | an order from the path of (`to`, `index`): `transfer(mainAddress, amount)` |

It cannot see how much is at the deposit address. A request for too large an amount fails on the external chain and costs gas.

### `mint`

Mints the bridged token for a deposit that has reached the main address.

| | |
|---|---|
| Who | anyone, at any time |
| 1 | the token is supported: `unsupported token` |
| 2 | R, on the fees given |
| 3 | the request rebuilt from the arguments has the attestation's id: `request id mismatch` |
| 4 | the attestation is signed under `responseKey`: `invalid attestation signature` |
| 5 | the outcome is `executed`: `transfer not executed` |
| 6 | the id is not in `minted`: `already minted` |
| Writes | the id into `minted` |
| Mints | `amount` units of the token's [token type](messages.md#token-types), for `to` |

The caller has to give the exact fields of the request that landed. They are in the requester, with `to` and `index`, until someone prunes it, and in Midnight's history after that. The value the external call returned is never looked at, only its signed outcome ([decision 4](../../adr/0004-act-on-outcomes-not-return-data.md)).

### `issueTicket`

Issues a ticket, which only the owner of `to` can spend.

| | |
|---|---|
| Who | **anyone, for anyone** |
| 1 | block time < `deadline`: `ticket expired` |
| 2 | block time >= `deadline` - 24 hours: `deadline more than a day ahead` |
| 3 | the same ticket is not there already: `ticket already issued` |
| Writes | `tickets[domain]`: the path, `destination` and `deadline`, so that a wallet or an application can say what a ticket does |
| Mints | one unit of a token type fixed by those three, for `to` |

A ticket can name a third party's own `destination`. It is harmless in its owner's hands, and dangerous if passed on: see [the ticket](states.md#ticket).

### `pruneTicket`

| | |
|---|---|
| Who | anyone |
| 1 | the ticket is in `tickets`: `unknown ticket` |
| 2 | its `deadline` has passed: `ticket not expired` |
| Writes | removes it. No one could use it any more |

### `reclaimDeposit`

Orders any token at a deposit address to be sent to any address on the external chain except the main address. This is how a deposit is reclaimed before crediting.

| | |
|---|---|
| Who | the owner of `to`, by spending a ticket |
| 1 | block time < `deadline`: `ticket expired` |
| 2 | `destination` is not the main address: `invalid destination` |
| 3 | takes in one ticket of exactly this path, `destination` and `deadline`. Without it the transaction does not balance, and Midnight rejects it |
| Writes | removes `tickets[domain]` |
| Returns | an order from the path of (`to`, `index`): `transfer(destination, amount)` |

`token` need not be a supported token and is not checked. For an unsupported token no return is declared, so Sig Network may never attest, and nothing waits for that attestation. **`deadline` limits when the order can be given, not when the transfer can land:** on Ethereum the signed transfer has no expiration. One ticket gives one signed transfer.

### `openPayoutAddress`

Orders the main address to let a payout address spend one token.

| | |
|---|---|
| Who | anyone who knows the payout address's commitment, which its owner need not keep to themselves |
| 1 | the token is supported: `unsupported token` |
| Writes | nothing |
| Returns | an order from the main path: `approve(payout address, 2^256 - 1)` |

The payout address is [derived](../shared.md#addresses-and-keys) here, inside the circuit. Approving a payout address gives no one anything: only `withdraw` and `resubmitWithdrawal` make a payout address act, and only for a recorded withdrawal.

### `withdraw`

Receives the bridged token and orders its payment.

| | |
|---|---|
| Who | anyone who holds `amount` of the bridged token and knows a payout address's secret |
| 1 | the token is supported: `unsupported token` |
| 2 | `amount` > 0: `amount is zero` |
| 3 | `destination` is neither the zero address nor the main address: `invalid destination` |
| 4 | Ethereum: `fields.nonce` is the payout address's next nonce, 0 for a new payout address: `unexpected nonce` |
| | Tron: `fields.expiration` is later than the payout address's last: `expiration not after the previous one` |
| 5 | takes in `amount` of the token's type |
| 6 | R |
| Writes | `nextPayoutNonce[payout]`: `nonce + 1`, or `lastPayoutExpiration[payout]`: `expiration`; `withdrawals[id]` |
| Returns | an order from the payout address's path: `transferFrom(mainAddress, destination, amount)` |
| Public | everything but `secret`. The public part of the calls holds the payout address's path, a hash of the secret, and this was checked in the local tests. Between the two contracts it passes as a commitment with random salt, which observers see as an opaque value ([Passport, finding 7](https://github.com/midnightntwrk/passport/blob/49e4173acfd71750f61d322b181ccaa89b56edb2/experiments/cross-contract-calls/FINDINGS.md?plain=1#L111-L121)). Compact treats it as disclosed all the same, and makes you write `disclose(secret)` to pass it on ([decision 2](../../adr/0002-the-requester-calls-the-token-contract.md)) |

- **It cannot see whether the token's issuer has blocked `destination`,** and [not every token rejects such an address](../shared.md#destination-addresses-blocked-by-an-issuer).
- **It cannot see whether the payout address is open.** If it is not, the payment fails on the external chain, one gas fee is lost and `settleWithdrawal` mints the token back.
- **The bridged tokens taken in stay in this contract permanently.** No circuit sends them out; `settleWithdrawal` mints new ones. So the bridged tokens in users' hands are what was minted, less what this contract holds.
- **`refundTo` is final.** If a payment fails, the token goes there and nowhere else.
- **Someone who learns the secret** can use the payout address's nonces and gas funds for withdrawals of their own. They cannot redirect anything.

### `resubmitWithdrawal` (Ethereum)

| | |
|---|---|
| Who | anyone |
| 1 | the withdrawal is recorded: `unknown withdrawal` |
| 2 | `fields.nonce` is the withdrawal's own nonce: `nonce mismatch` |
| Writes | nothing |
| Returns | the same payment. With other fees it is another request, for the same nonce |

### `resubmitWithdrawal` (Tron)

| | |
|---|---|
| Who | anyone |
| 1 | the withdrawal is recorded: `unknown withdrawal` |
| 2 | R |
| 3 | the request rebuilt with `fields` has the id `withdrawalId`: `request mismatch` |
| Writes | nothing |
| Returns | the same payment, for the same request. There is never a second payment |

The caller reads `fields` in the withdrawal's record. It also works after the expiration, **as long as the endpoints Sig Network uses still serve the blocks in which the payment could have landed** ([expiry.rs:370-461](https://github.com/sig-net/mpc/blob/bacdc5473790b499ef2ed9f7a217acfaa1e892a1/chain-signatures/chain-tron/src/expiry.rs#L370-L461)). How long that is depends on them, so no one should wait. If the payment never landed, Sig Network then attests `unviable`, which is what `settleWithdrawal` needs.

### `settleWithdrawal`

Settles a withdrawal on an attestation.

| | Ethereum | Tron |
|---|---|---|
| Who | anyone | anyone |
| 1 | the withdrawal is recorded: `unknown withdrawal` | the same |
| 2 | `fields.nonce` is its own nonce: `nonce mismatch` | |
| 3 | R, and the payment rebuilt with `fields` has the attestation's id: `request id mismatch` | the attestation's id is `withdrawalId`: `request id mismatch` |
| 4 | signed under `responseKey`: `invalid attestation signature` | the same |
| 5 | the outcome is not `unviable`: `attempt may have been replaced` | |
| Writes | removes the withdrawal | the same |
| Mints | on `failed`, `amount` again for `refundTo`; on `executed`, nothing | on `failed` or `unviable`, the same |

Check 2 on Ethereum looks as if check 3 made it unnecessary. It does not: two withdrawals of the same amount to the same address through one payout address differ only in that number, and without check 2 the attestation for one would settle the other.

## Concurrent use

In addition to [the cases common to both designs](../shared.md#concurrent-use):

| Two concurrent calls | What happens |
|---|---|
| `issueTicket`, when a third party issues the very same ticket first | the owner's call is rejected. The ticket went to the owner all the same, so they go on to `reclaimDeposit` |
| `withdraw` through one payout address | the second is rejected, and its owner makes it again with the next nonce |

## External chain addresses

What they are, how they are derived, and why no one holds their key: [shared.md](../shared.md#addresses-and-keys).

| | Deposit address | Main address | Payout address |
|---|---|---|---|
| How many | one for each Midnight address and index | one for each bridge | one for each payout address secret |
| Holds | a user's tokens until they are credited, and gas funds | every credited token, and gas funds while payout addresses are being opened | gas funds, never tokens |
| Path tag | 1 | 2 | 3 |
| Can be ordered to | `transfer` a supported token to the main address (`requestCredit`) | `approve` a payout address for a supported token, without limit (`openPayoutAddress`) | `transferFrom` the main address to a recorded withdrawal's destination (`withdraw`, `resubmitWithdrawal`) |
| | `transfer` any token anywhere else (`reclaimDeposit`) | | |
| Can never | send ETH or TRX | transfer tokens, or send ETH or TRX | approve, or send ETH or TRX |
| Ordered by | anyone; to anywhere else, only the owner of the Midnight address | anyone | whoever has the secret; to resubmit, anyone |
| Its nonce, Ethereum | moves with each transaction that lands. The caller reads it on Ethereum and names it | the same, and everybody who opens a payout address shares it | tracked by `nextPayoutNonce`, so it is known on Midnight |
| If funds are sent there by mistake | supported token or not, its owner can send them out | **lost**. An application must never show this address | **lost** |
| If the token's issuer freezes it | only that user is affected | the whole token is locked | USDT on Ethereum: nothing, because only the address the tokens leave is checked ([Tether's published source](https://github.com/tethercoin/USDT/blob/master/TetherToken.sol)). Otherwise only that payout address, and its owner uses another |

**Leftover ETH or TRX** at any of them can only be spent as gas, by whoever makes the next request. No order sends it anywhere, and on Tron Sig Network cannot sign a plain TRX transfer at all ([pb.rs:22-26](https://github.com/sig-net/mpc/blob/bacdc5473790b499ef2ed9f7a217acfaa1e892a1/chain-signatures/tron-wire/src/pb.rs#L22-L26)).

## Circuit sizes

Rows, then `k`, the power of two that a proof needs. Printed by [the experiment](../../../experiments/mpc-custody-contracts/README.md).

| Contract | Circuit | Ethereum | Tron |
|---|---|---|---|
| requester | `pair` | 147 (8) | 147 (8) |
| requester | `requestCredit` | 10,980 (14) | 19,426 (15) |
| requester | `reclaimDeposit` | 11,098 (14) | 19,544 (15) |
| requester | `openPayoutAddress` | 10,902 (14) | 19,348 (15) |
| requester | `withdraw` | 11,158 (14) | 19,605 (15) |
| requester | `resubmitWithdrawal` | 10,863 (14) | 19,350 (15) |
| requester | `prune` | 778 (10) | 778 (10) |
| token | `requestCredit` | 37,695 (16) | 37,684 (16) |
| token | `mint` | 95,718 (17) | 101,514 (17) |
| token | `issueTicket` | 31,594 (15) | 31,594 (15) |
| token | `pruneTicket` | 183 (8) | 183 (8) |
| token | `reclaimDeposit` | 45,332 (16) | 45,321 (16) |
| token | `openPayoutAddress` | 102,763 (17) | 102,752 (17) |
| token | `withdraw` | 56,662 (16) | 62,441 (16) |
| token | `resubmitWithdrawal` | 21,069 (15) | 30,341 (15) |
| token | `settleWithdrawal` | 79,051 (17) | 57,558 (17) |

The digits of an address are worked out without a witness, by comparing each byte with 128, 64, 32 and 16 ([`bytes.compact`](../../../experiments/shared/compact/bytes.compact)). A plainer way takes `openPayoutAddress` to k 18.

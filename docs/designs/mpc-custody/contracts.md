# mpc-custody: the contracts

Both contracts are in Compact, on Midnight. There is one pair for each outside network. **This design has no contract on the outside network:** what stands there are plain addresses, specified [below](#the-addresses-on-the-outside-network) with the same care.

The code this page describes is in [experiments/mpc-custody-contracts](../../../experiments/mpc-custody-contracts/). It compiles with Compact 0.37.0 and both contracts run together in a local machine. It has never been proved, deployed or audited, and it is not ready for use. Where this page and that code differ, one of them is wrong: please open an issue.

- [How the pair is made](#how-the-pair-is-made)
- [Shared types](#shared-types)
- [The asker](#the-asker)
- [The token contract](#the-token-contract)
- [Two people at once](#two-people-at-once)
- [The addresses on the outside network](#the-addresses-on-the-outside-network)
- [Sizes](#sizes)

## How to read the tables

- **Checks are in the order they run.** A check that fails refuses the whole transaction, in every contract it calls, and nothing is written.
- **Everything a circuit takes ends up public** unless this page says otherwise. No circuit uses a witness, because a circuit that another contract calls may not use one ([compact-reference.mdx:820-827](https://github.com/LFDT-Minokawa/compact/blob/60d8bf03033698ffcad47d905f861fcfae639859/doc/compact-reference.mdx?plain=1#L820-L827), [contract.ts:545-556](https://github.com/LFDT-Minokawa/compact/blob/60d8bf03033698ffcad47d905f861fcfae639859/runtime/src/contract.ts#L545-L556)).
- **Words.** An *answer* is Sig Network's attestation (`RespondBidirectionalEventV1`), a *signature* its `SignatureRespondedEventV1`, and a *kind* of token is its token type, or color.
- **Anyone** means any Midnight wallet that can pay the transaction's fee.

## How the pair is made

| Step | Who | What | If it goes wrong |
|---|---|---|---|
| 1 | whoever deploys | deploys the asker, with no maintenance authority | throw it away |
| 2 | whoever deploys | deploys the token contract, with no maintenance authority and with the asker's address, the root key, the chain id and the token list | throw it away |
| 3 | anyone | `asker.pair(token contract)` | if a stranger named another contract first, throw both away. Nothing is at stake yet |
| 4 | whoever deploys | publishes the source, the values given in step 2 and the nonce of each deployment | without them nobody can check, and nobody should use it |
| 5 | everybody who will use it | checks the pair, as [architecture.md](../../architecture.md#checking-a-bridge-before-using-it) says | do not use it |

No key is made at any step. Whoever deploys has no power afterwards **only if** step 5 was done, because nothing on Midnight proves that a constructor ran.

**Each contract has to fit in one deployment,** because an authority that adds circuits later would be a key. The token contract has nine verifier keys of at most 2,601 bytes, about 19,000 bytes by our estimate, and under 1,000 bytes of state. The ledger starts with a limit of 50,000 bytes written in a block ([structure.rs:1283-1296](https://github.com/midnightntwrk/midnight-ledger/blob/80cdb4c8ef8fd392e805aacd6c8c8e1e61e907cd/ledger/src/structure.rs#L1283-L1296)). Passport's contract with 18 keys passed that limit ([Passport, contract README](https://github.com/midnightntwrk/passport/blob/49e4173acfd71750f61d322b181ccaa89b56edb2/contract/README.md?plain=1#L663-L668)). Neither of ours has been deployed.

## Shared types

```compact
// From Sig Network's module, version 0.27.0
new type RequestId = Bytes<32>;
enum OutputKind { executed, failed, unviable }
contract SignetSigner {
  circuit signBidirectional(
    requestId: RequestId, notification: SignBidirectionalEventNotification
  ): [];
}

// What the token contract hands to the asker: one call to one outside contract, from one address of the bridge
struct Order {
  chainId: Uint<64>;             // Ethereum only; 0 on Tron
  path: Bytes<32>;               // which address of the bridge sends it
  asset: Bytes<20>;              // the outside token
  selector: Bytes<4>;
  wordCount: Uint<16>;           // 2 or 3
  words: Vector<3, Bytes<32>>;   // unused words are zero
  returnsValue: Boolean;         // what the request declares as its return
}

// What the asker keeps beside a request
struct Asked { at: Uint<64>; to: UserAddress; index: Uint<64>; }

// What the caller chooses about the outside transaction. Ethereum:
struct Fees { nonce: Uint<64>; tip: Uint<128>; cap: Uint<128>; gas: Uint<64>; }
// Tron. `made` is in milliseconds and `ends` in seconds:
struct Fees { refBytes: Bytes<2>; refHash: Bytes<8>; made: Uint<64>; ends: Uint<64>; limit: Uint<64>; }

struct Listing { returnsValue: Boolean; smallest: Uint<64>; }
struct Ticket { path: Bytes<32>; dest: Bytes<20>; until: Uint<64>; }

struct Withdrawal {
  asset: Bytes<20>; amount: Uint<64>; dest: Bytes<20>; back: UserAddress; lane: Bytes<32>;
  nonce: Uint<64>;               // Ethereum
  f: Fees;                       // Tron, so that anyone can ask for the same request again
}
```

Both contracts turn an `Order` and `Fees` into a request with the same source file, and it carries checks of its own. They are named **R** in the tables:

| | Ethereum | Refusal |
|---|---|---|
| R1 | 100,000 <= `gas` <= 1,000,000 | `gas limit out of range` |
| R2 | `tip` <= `cap` | `tip above the fee cap` |

| | Tron | Refusal |
|---|---|---|
| R1 | 0 < `limit` <= 15,000,000,000 sun (15,000 TRX) | `fee limit out of range` |
| R2 | the block time is at most 24 hours before `ends` | `expires more than a day ahead` |
| R3 | the times and the limit fit Tron's signed 64-bit fields, and the end is after `made` ([Signet.compact:767-779](https://github.com/sig-net/midnight-integration/blob/9f7aae02a4d880b6d947bd551c96bf68fac9dbdb/packages/signet-midnight/src/Signet.compact#L767-L779)) | `Tron timestamp exceeds int64` and the like |

R1 has an upper bound on gas because a transaction that asks for more than a block allows can never land, and would hold its nonce for ever. R3 is there because the signers drop, with no answer, a request they cannot encode. **There is no bound on `tip` or `cap`,** so whoever makes a request chooses how much of the fee money at that address it may burn: see [a stranger interferes](flows.md#a-stranger-interferes).

### Choosing the fields

| Field | What to pass |
|---|---|
| `nonce` | the sending address's next nonce, read on Ethereum; for a lane, `laneMark` |
| `gas` | 100,000. No listed token needs more, as far as we know. **If one ever did,** a stranger could make every withdrawal of it fail by `sendAgain` with too little, at the cost of the fee money each time. The bound can never be changed, so it has to be measured before anything is built ([A5](../../open-questions.md#for-anyone)) |
| `tip`, `cap` | what Ethereum's wallets suggest at that moment. A `cap` of twice the present base fee, plus the tip, lasts through a busy spell |
| `refBytes`, `refHash` | from a recent final block |
| `made`, `ends` | the present time in milliseconds; the present time plus 3,600 seconds. Midnight has to be final and the signers have to sign inside that hour. How long both take has not been measured |
| `limit` | 30 TRX covers a USDT transfer at the prices in [flows.md](flows.md#coming-in-on-tron). Too little fails and burns it |

**Fee money.** Ethereum wants `gas * cap` to stand at the address before it lets the transaction in, and usually takes less. Send that, less what is there. The rest stays, and only a later request of the same address can use it.

## The asker

It keeps the requests, has them signed, and nothing else.

### State

| Index | Field | Type | Size | Written by |
|---|---|---|---|---|
| 0 | `requests` | `Map<RequestId, SignBidirectionalEventV1<P, 32, 0>>`, where `P` is `EvmType2TxParams<3, 0, 0>` or `TronTriggerSmartContractTxParams<3>` | with the next row, 460 bytes for each on Ethereum, 512 on Tron | every asking circuit; `clear` removes |
| 1 | `asked` | `Map<RequestId, Asked>`: the time in seconds and, for `count`, whose deposit it is | above | the same |
| 2 | `tokenContract` | a contract reference | 32 | `pair`, once |
| 3 | `paired` | `Boolean` | 1 | `pair`, once |

`requests` must stay at index 0: the notification tells the signers to look there, and at any other index every request would be dropped without a word.

The signers ignore an asking contract whose state is above 7 MiB ([transport.rs:18-22](https://github.com/sig-net/mpc/blob/bacdc5473790b499ef2ed9f7a217acfaa1e892a1/chain-signatures/chain-midnight/src/rpc/transport.rs#L18-L22), [indexer.rs:434-441](https://github.com/sig-net/mpc/blob/bacdc5473790b499ef2ed9f7a217acfaa1e892a1/chain-signatures/chain-midnight/src/indexer.rs#L434-L441)). Measured, that is about 15,800 waiting requests on Ethereum and 14,200 on Tron.

### Interface

```compact
constructor()

circuit pair(t: TokenContract): [];
circuit count(
  signer: SignetSigner, now: Uint<64>, asset: Bytes<20>, amount: Uint<64>,
  to: UserAddress, index: Uint<64>, f: Fees
): RequestId;
circuit sendOut(
  signer: SignetSigner, now: Uint<64>, asset: Bytes<20>, amount: Uint<128>,
  dest: Bytes<20>, to: UserAddress, index: Uint<64>, until: Uint<64>, f: Fees
): RequestId;
circuit openLane(
  signer: SignetSigner, now: Uint<64>, asset: Bytes<20>, commitment: Bytes<32>,
  f: Fees
): RequestId;
circuit withdraw(
  signer: SignetSigner, now: Uint<64>, asset: Bytes<20>, amount: Uint<64>,
  dest: Bytes<20>, back: UserAddress, secret: Bytes<32>, f: Fees
): RequestId;
// Ethereum
circuit sendAgain(signer: SignetSigner, now: Uint<64>, first: RequestId, f: Fees): RequestId;
// Tron
circuit remind(signer: SignetSigner, now: Uint<64>, first: RequestId, f: Fees): RequestId;
circuit clear(ids: Vector<4, RequestId>): [];
```

### `pair`

| | |
|---|---|
| Who | anyone, once |
| Checks | 1. not paired yet: `already paired` |
| Writes | `tokenContract`, `paired` |
| Returns | nothing |

### `count`, `sendOut`, `openLane`, `withdraw`, `sendAgain`, `remind`

All six do the same thing: get an order, store it, have it signed.

| | |
|---|---|
| Who | whoever may call the circuit of the same name on the [token contract](#the-token-contract), which makes the real decision |
| 1 | paired: `not paired` |
| 2 | calls that circuit. Its refusals refuse this too |
| 3 | block time <= `now` <= block time + 600: `time is not now` |
| 4 | R |
| Writes | `requests[id]`, `asked[id] = (now, to, index)`; for all but `count` the last two are empty |
| Then | calls `signer.signBidirectional(id, notification)` |
| Returns | the request's id |
| Public | the whole request: path, token, function, words, fees. **Not** the lane's secret in `withdraw`: see [below](#withdraw) |

- **`to` and `index` are stored for whoever mints.** The request holds only a hash of them, and `mint` needs both.
- **`now`** has to be at or after the block time when the transaction lands, and proving takes a while. Pass the present time plus about five minutes.
- **The Signer is an argument.** Its address may change with a release of Sig Network's, and a fixed one could not follow. A false one signs nothing: the request is stored, and anyone asks again with the real one. After `sendOut` that takes a new ticket from the owner.
- **Asking twice** for the same thing stores the same id again and refreshes its time.
- **The asker must be the contract that calls the Signer.** The signers work out who did, and drop a request that names another ([indexer.rs:391-409](https://github.com/sig-net/mpc/blob/bacdc5473790b499ef2ed9f7a217acfaa1e892a1/chain-signatures/chain-midnight/src/indexer.rs#L391-L409), [emissions.rs:71-82](https://github.com/sig-net/mpc/blob/bacdc5473790b499ef2ed9f7a217acfaa1e892a1/chain-signatures/chain-midnight/src/emissions.rs#L71-L82)).

### `clear`

| | |
|---|---|
| Who | anyone |
| Checks | none that refuses |
| Writes | for each of the four ids: if it is stored and `asked[id].at` is at least 3,600 seconds ago, removes the request and what is kept with it. Any other id is passed over. If somebody else removes one of the four before this lands, the whole call is refused: see [two people at once](#two-people-at-once) |
| When exactly | `now` may be up to 600 seconds ahead, and asking again starts the hour again. So a request can stay longer than an hour, never less |
| Safe because | the signers read a request in the block it was announced in ([indexer.rs:411-416](https://github.com/sig-net/mpc/blob/bacdc5473790b499ef2ed9f7a217acfaa1e892a1/chain-signatures/chain-midnight/src/indexer.rs#L411-L416)), and no circuit reads one back |

**Somebody has to call it.** Applications should do so with every request they send. A bridge that nobody clears stops signing once it is full, and works again as soon as somebody clears.

## The token contract

It decides what may be asked for, creates the token, and keeps everything permanent.

### State

| Index | Field | Type | Size | Written by |
|---|---|---|---|---|
| 0 | `asker` | `ContractAddress`, sealed | 32 | the constructor |
| 1 | `rootKey` | `Secp256k1Point`, sealed | 65 | the constructor |
| 2 | `chainId` (Ethereum only) | `Uint<64>`, sealed | 8 | the constructor |
| 3 | `listed` | `Map<Bytes<20>, Listing>`, sealed | 29 for each | the constructor. Two tokens on Ethereum, one on Tron |
| 4 | `answerKey` | `Secp256k1Point`, sealed | 65 | the constructor |
| 5 | `mainAddress` | `Bytes<20>`, sealed | 20 | the constructor |
| 6 | `created` | `Set<RequestId>` | 96 for each deposit | `mint`. **Never removed** |
| 7 | `withdrawals` | `Map<RequestId, Withdrawal>` | with the next row, 327 for each on Ethereum, 365 on Tron | `withdraw`; `finish` removes |
| 8 | `laneMark` | `Map<Bytes<32>, Uint<64>>`: the lane's next nonce on Ethereum, its last expiry on Tron | above | `withdraw`. **Never removed** |
| 9 | `tickets` | `Map<Bytes<32>, Ticket>`, by the ticket's [domain](messages.md#the-kinds-of-token): what it does | 174 for each | `ticket`; `sendOut` and `dropTicket` remove |

On Tron, with no chain id, each index after 1 is one lower. The signers never read this contract, so its size stops nothing we know of ([M6](../../open-questions.md#for-midnight)). Every field is exported, so that anyone can read it by name. `lane` and the keys of `laneMark` are always the lane's 32 byte **path**, not its commitment. A lane with no mark counts as 0, on both networks.

### Interface

```compact
// Ethereum
constructor(
  askerAddress: ContractAddress, root: Secp256k1Point, chain: Uint<64>,
  assets: Vector<2, Bytes<20>>, listings: Vector<2, Listing>
)
// Tron
constructor(
  askerAddress: ContractAddress, root: Secp256k1Point, assets: Vector<1, Bytes<20>>,
  listings: Vector<1, Listing>
)

circuit mint(
  answer: RespondBidirectionalEventV1, asset: Bytes<20>, amount: Uint<64>,
  to: UserAddress, index: Uint<64>, f: Fees
): [];
circuit ticket(to: UserAddress, index: Uint<64>, dest: Bytes<20>, until: Uint<64>): [];
circuit dropTicket(domain: Bytes<32>): [];
circuit finish(answer: RespondBidirectionalEventV1, first: RequestId, f: Fees): [];   // Ethereum
circuit finish(answer: RespondBidirectionalEventV1, first: RequestId): [];            // Tron

// Called by the asker
circuit count(asset: Bytes<20>, amount: Uint<64>, to: UserAddress, index: Uint<64>): Order;
circuit sendOut(
  asset: Bytes<20>, amount: Uint<128>, dest: Bytes<20>, to: UserAddress,
  index: Uint<64>, until: Uint<64>
): Order;
circuit openLane(asset: Bytes<20>, commitment: Bytes<32>): Order;
circuit withdraw(
  asset: Bytes<20>, amount: Uint<64>, dest: Bytes<20>, back: UserAddress,
  secret: Bytes<32>, f: Fees
): Order;
circuit sendAgain(first: RequestId, f: Fees): Order;                                  // Ethereum
circuit remind(first: RequestId, f: Fees): Order;                                     // Tron
```

It never calls another contract, and does not look at who calls it ([decision 2](../../adr/0002-the-asker-calls-the-token-contract.md)). Called without the asker, nothing is signed:

- `count`, `openLane`, `sendAgain` and `remind` then have no effect at all.
- `withdraw` takes the token in and records the withdrawal. Anyone can ask for it afterwards, from the public record, with `sendAgain` or `remind`. On Tron that should be soon: see [`remind`](#remind-tron).
- `sendOut` uses up the ticket. Its owner makes another.

### `constructor`

| | |
|---|---|
| Checks | 1. the root key is not the empty point: `no root key` |
| | 2. for each token, not the empty address and not named twice: `empty or repeated token` |
| | 3. the answer key is not the empty point: `no answer key`. It could only be with a root key chosen for it, and nothing could then be proved |
| Writes | every sealed field. `answerKey` and `mainAddress` are [derived](messages.md#addresses-and-keys) from `root` and `askerAddress` |

**What it is given.** The list can never be changed, so each value matters for ever. These are what we propose:

| Bridge | Token | Address | `returnsValue` | `smallest` |
|---|---|---|---|---|
| Ethereum | USDC | `a0b86991c6218b36c1d19d4a2e9eb0ce3606eb48` | true | 1,000,000, which is $1 |
| Ethereum | USDT | `dac17f958d2ee523a2206206994597c13d831ec7` | false: it returns nothing | 1,000,000 |
| Tron | USDT | `a614f803b6fd780986a42c78ec9c7f77e6ded13c` | true: it returns a word, even if that word is "false" | 1,000,000 |

`smallest` is in the token's smallest unit. Too high, and small deposits can only go back. Too low, and interfering with others gets cheap. The [root key](messages.md#sig-networks-keys-and-contracts) is the published one for the Midnight network, **never** the one of the worked example.

**What it cannot check, and people must:**

- that each listed token exists, and **fails** when it cannot move the full amount ([A4](../../open-questions.md#for-anyone));
- that `returnsValue` is right. With a wrong one the signers never answer, and every deposit of that token that is counted is stranded. Move a small amount of each token in and out before anybody relies on a bridge;
- that `chain` is the network the signers watch.

### `count`

Orders a deposit to be moved to the main address.

| | |
|---|---|
| Who | anyone |
| 1 | the token is listed: `token not listed` |
| 2 | `amount` > 0 and >= the token's `smallest`: `amount too small` |
| Writes | nothing |
| Returns | an order from the path of (`to`, `index`): `transfer(mainAddress, amount)` |

It cannot see how much is at the deposit address. An amount that is too large fails outside and costs a fee.

### `mint`

Creates the token for a counted deposit.

| | |
|---|---|
| Who | anyone, at any time |
| 1 | the token is listed: `token not listed` |
| 2 | R, on the fees given |
| 3 | the request rebuilt from the arguments has the answer's id: `answer to another request` |
| 4 | the answer is signed under `answerKey`: `answer not signed by the signers` |
| 5 | the outcome is `executed`: `the transfer did not happen` |
| 6 | the id is not in `created`: `already created` |
| Writes | the id into `created` |
| Creates | `amount` units of the token's [kind](messages.md#the-kinds-of-token), for `to` |

The caller has to give the exact fields of the request that landed. They are in the asker, with `to` and `index`, until somebody clears it, and in Midnight's history after that. The value the outside call returned is never looked at, only its signed outcome ([decision 4](../../adr/0004-act-on-the-outcome-never-on-returned-data.md)).

### `ticket`

Makes the thing that only the owner of `to` can spend.

| | |
|---|---|
| Who | **anyone, for anybody** |
| 1 | block time < `until`: `the ticket has ended` |
| 2 | block time >= `until` - 24 hours: `ends more than a day ahead` |
| 3 | the same ticket is not there already: `this ticket was already made` |
| Writes | `tickets[domain]`: the path, `dest` and `until`, so that a wallet or an application can say what a ticket does |
| Creates | one unit of a kind fixed by those three, for `to` |

A ticket can name a stranger's own `dest`. It is harmless in its owner's hands, and dangerous if passed on: see [the ticket](states.md#a-ticket).

### `dropTicket`

| | |
|---|---|
| Who | anyone |
| 1 | the ticket is in `tickets`: `no such ticket` |
| 2 | its `until` has passed: `the ticket has not ended` |
| Writes | removes it. Nobody could use it any more |

### `sendOut`

Orders any token at a deposit address to be sent anywhere outside. This is the way back before counting.

| | |
|---|---|
| Who | the owner of `to`, by spending a ticket |
| 1 | block time < `until`: `the ticket has ended` |
| 2 | `dest` is not the main address: `address not allowed` |
| 3 | takes in one ticket of exactly this path, `dest` and `until`. Without it the transaction does not balance, and Midnight refuses it |
| Writes | removes `tickets[domain]` |
| Returns | an order from the path of (`to`, `index`): `transfer(dest, amount)` |

`asset` need not be listed and is not checked. For an unlisted token no return is declared, so the signers may never answer, and nothing waits for that answer. **`until` limits when the order can be given, not when the transfer can land:** on Ethereum the signed transfer has no end date. One ticket gives one signed transfer.

### `openLane`

Orders the main address to let a lane spend one token.

| | |
|---|---|
| Who | anyone who knows the lane's commitment, which its owner need not keep to himself |
| 1 | the token is listed: `token not listed` |
| Writes | nothing |
| Returns | an order from the main path: `approve(lane address, 2^256 - 1)` |

The lane's address is [derived](messages.md#addresses-and-keys) here, inside the circuit. Letting a lane spend gives nobody anything: only `withdraw`, `sendAgain` and `remind` make a lane act, and only for a recorded withdrawal.

### `withdraw`

Takes the token out of use and orders its payment.

| | |
|---|---|
| Who | whoever holds `amount` of the token and knows a lane's secret |
| 1 | the token is listed: `token not listed` |
| 2 | `amount` > 0: `nothing to pay` |
| 3 | `dest` is neither the empty address nor the main address: `address not allowed` |
| 4 | Ethereum: `f.nonce` is the lane's next number, 0 for a new lane: `not the lane's next number` |
| | Tron: `f.ends` is later than the lane's last: `expiry not after the lane's last` |
| 5 | takes in `amount` of the token's kind |
| 6 | R |
| Writes | `laneMark[lane]`: `nonce + 1`, or `ends`; `withdrawals[id]` |
| Returns | an order from the lane's path: `transferFrom(mainAddress, dest, amount)` |
| Public | everything but `secret`. The public part of the calls holds the lane's path, a hash of the secret, and this was checked in the local run. Between the two contracts it passes as a commitment with random salt, which observers see as an opaque value ([Passport, finding 7](https://github.com/midnightntwrk/passport/blob/49e4173acfd71750f61d322b181ccaa89b56edb2/experiments/cross-contract-calls/FINDINGS.md?plain=1#L111-L121)). Compact counts it as disclosed all the same, and makes you write `disclose(secret)` to pass it on ([decision 2](../../adr/0002-the-asker-calls-the-token-contract.md)) |

- **It cannot see `dest`'s standing with the token's issuer.** USDT on Ethereum pays an address its issuer has blocked, and the money is out of reach there: [flow](flows.md#the-outside-address-refuses-the-money).
- **It cannot see whether the lane is open.** If it is not, the payment fails outside, one fee is lost and `finish` gives the token back.
- **The tokens taken in stay in this contract for good.** No circuit sends them out; `finish` creates new ones. So the token in people's hands is what was created, less what this contract holds.
- **`back` is final.** If a payment fails, the token goes there and nowhere else.
- **Somebody who learns the secret** can use the lane's nonces and fee money for withdrawals of his own. He cannot redirect anything.

### `sendAgain` (Ethereum)

| | |
|---|---|
| Who | anyone |
| 1 | the withdrawal is recorded: `no such withdrawal` |
| 2 | `f.nonce` is the withdrawal's own number: `not this withdrawal's number` |
| Writes | nothing |
| Returns | the same payment. With other fees it is another request, for the same nonce |

### `remind` (Tron)

| | |
|---|---|
| Who | anyone |
| 1 | the withdrawal is recorded: `no such withdrawal` |
| 2 | R |
| 3 | the request rebuilt with `f` has the id `first`: `not the same request` |
| Writes | nothing |
| Returns | the same payment, for the same request. There is never a second one |

The caller reads `f` in the withdrawal's record. It also works after the expiry, **as long as the endpoints the signers use still serve the blocks in which the payment could have landed** ([expiry.rs:370-461](https://github.com/sig-net/mpc/blob/bacdc5473790b499ef2ed9f7a217acfaa1e892a1/chain-signatures/chain-tron/src/expiry.rs#L370-L461)). How long that is depends on them, so nobody should wait. If the payment never landed, the signers then answer `unviable`, which is what `finish` needs.

### `finish`

Closes a withdrawal on a signed answer.

| | Ethereum | Tron |
|---|---|---|
| Who | anyone | anyone |
| 1 | the withdrawal is recorded: `no such withdrawal` | the same |
| 2 | `f.nonce` is its own number: `not this withdrawal's number` | |
| 3 | R, and the payment rebuilt with `f` has the answer's id: `answer to another request` | the answer's id is `first`: `answer to another request` |
| 4 | signed under `answerKey`: `answer not signed by the signers` | the same |
| 5 | the outcome is not `unviable`: `another attempt may have landed` | |
| Writes | removes the withdrawal | the same |
| Creates | on `failed`, `amount` again for `back`; on `executed`, nothing | on `failed` or `unviable`, the same |

Check 2 on Ethereum looks as if check 3 made it unnecessary. It does not: two withdrawals of the same amount to the same address through one lane differ only in that number, and without check 2 the answer to one would close the other.

## Two people at once

A transaction is proven against the state its prover saw, and whatever it read must still be so when it lands. **No circuit reads a value that everybody shares and somebody changes,** so two people who do different things do not stop each other. These can meet:

| Two that do | What happens |
|---|---|
| the same `mint`, `finish` or `dropTicket` | one lands, the other is refused, and the work is done |
| `clear` with an id in common | the second is refused whole. Whoever clears takes old ids at random, not the oldest four |
| `ticket`, when a stranger makes the very same one first | the owner's is refused. The ticket went to the owner all the same, so he goes on to `sendOut` |
| `clear` an id that somebody is just asking for again | `clear` is refused, and is made again without it |
| `withdraw` through one lane | the second is refused, and its owner makes it again with the next nonce |

**One more thing can stop the second of two.** A transaction declares its gas against the state it was built on, and the first one changes that state. Sig Network measured on its own example vault that the second of two can then run out ([what two raced transactions do](https://github.com/sig-net/midnight-examples/blob/fe064a6d59a191c7265af1ca4aab357e2d0a4bc8/examples/erc20-vault/docs/contention-handling.md?plain=1#L352-L383)). We have not measured ours. Nothing is lost: it is built and sent again.

## The addresses on the outside network

These are ordinary accounts with no code. Each has a private key that nobody holds: Sig Network's signers can sign for it together, and do so only for a request the asker has announced ([convert.rs:34-41](https://github.com/sig-net/mpc/blob/bacdc5473790b499ef2ed9f7a217acfaa1e892a1/chain-signatures/chain-midnight/src/convert.rs#L34-L41)). **What such an address can do is therefore exactly what the two contracts can order.** Their derivation is in [messages.md](messages.md#addresses-and-keys).

| | Deposit address | Main address | Lane |
|---|---|---|---|
| How many | one for each Midnight address and index | one for each bridge | one for each lane secret |
| Holds | a person's tokens until they are counted, and fee money | every counted token, and fee money while lanes are being opened | fee money, never tokens |
| Path tag | 1 | 2 | 3 |
| Can be ordered to | `transfer` a listed token to the main address (`count`) | `approve` a lane for a listed token, without limit (`openLane`) | `transferFrom` the main address to a recorded withdrawal's destination (`withdraw`, `sendAgain`, `remind`) |
| | `transfer` any token anywhere else (`sendOut`) | | |
| Can never | send ETH or TRX | transfer tokens, or send ETH or TRX | approve, or send ETH or TRX |
| Ordered by | anyone; anywhere else, only the owner of the Midnight address | anyone | whoever has the secret; again, anyone |
| Its nonce, Ethereum | moves with each transaction that lands. The caller reads it on Ethereum and names it | the same, and everybody who opens a lane shares it | counted by `laneMark`, so it is known on Midnight |
| If money is sent there by mistake | listed or not, its owner can send it out | **lost**. An application must never show this address | **lost** |
| If the token's issuer freezes it | only that person is affected | the whole token is stuck | USDT on Ethereum: nothing, because only the address the tokens leave is checked ([Tether's published source](https://github.com/tethercoin/USDT/blob/master/TetherToken.sol)). Otherwise only that lane, and its owner uses another |

**Leftover ETH or TRX** at any of them can only be spent as fees, by whoever asks next. No order sends it anywhere, and on Tron the signers cannot sign a plain TRX transfer at all ([pb.rs:22-26](https://github.com/sig-net/mpc/blob/bacdc5473790b499ef2ed9f7a217acfaa1e892a1/chain-signatures/tron-wire/src/pb.rs#L22-L26)).

**A new address on Tron** has to be activated before it can send. We expect the fee money, sent as TRX, to do that, and have not tried it.

## Sizes

Rows, then `k`, the power of two that a proof needs. Printed by [the experiment](../../../experiments/mpc-custody-contracts/README.md).

| Contract | Circuit | Ethereum | Tron |
|---|---|---|---|
| asker | `pair` | 147 (8) | 147 (8) |
| asker | `count` | 10,980 (14) | 19,426 (15) |
| asker | `sendOut` | 11,098 (14) | 19,544 (15) |
| asker | `openLane` | 10,902 (14) | 19,348 (15) |
| asker | `withdraw` | 11,158 (14) | 19,605 (15) |
| asker | `sendAgain` or `remind` | 10,863 (14) | 19,350 (15) |
| asker | `clear` | 778 (10) | 778 (10) |
| token | `count` | 37,695 (16) | 37,684 (16) |
| token | `mint` | 95,718 (17) | 101,514 (17) |
| token | `ticket` | 31,594 (15) | 31,594 (15) |
| token | `dropTicket` | 183 (8) | 183 (8) |
| token | `sendOut` | 45,332 (16) | 45,321 (16) |
| token | `openLane` | 102,763 (17) | 102,752 (17) |
| token | `withdraw` | 56,662 (16) | 62,441 (16) |
| token | `sendAgain` or `remind` | 21,069 (15) | 30,341 (15) |
| token | `finish` | 79,051 (17) | 57,558 (17) |

The digits of an address are worked out without a witness, by comparing each byte with 128, 64, 32 and 16 ([`bytes.compact`](../../../experiments/mpc-custody-contracts/common/bytes.compact)). A plainer way takes `openLane` to k 18.

Anything that asks for a signature needs three proofs in one transaction: the asker's, the token contract's and the Signer's.

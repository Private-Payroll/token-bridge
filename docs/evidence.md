# Evidence

Every claim the other documents make about somebody else's system, with the public
place it was read. Checked on 26 December 2026.

**What this page can and cannot show.** Sig Network's code was read, not run, and no
chain was read. Code shows what a commit does. It does not show which release its
live nodes run, or how they are configured. Where that matters, it is listed under
[open questions](open-questions.md).

Commits read:

| Repository | Commit |
|---|---|
| [sig-net/mpc](https://github.com/sig-net/mpc/tree/bacdc5473790b499ef2ed9f7a217acfaa1e892a1), branch `develop` | `bacdc547` |
| [sig-net/midnight-integration](https://github.com/sig-net/midnight-integration/tree/9f7aae02a4d880b6d947bd551c96bf68fac9dbdb), branch `dev`, package version 0.28.0-rc.2 | `9f7aae02` |
| [sig-net/midnight-examples](https://github.com/sig-net/midnight-examples/tree/fe064a6d59a191c7265af1ca4aab357e2d0a4bc8), branch `dev` | `fe064a6d` |
| [tronprotocol/java-tron](https://github.com/tronprotocol/java-tron/tree/d0c6f76fc811345e82d0567b61f4528156345ab5), branch `master` | `d0c6f76f` |
| [midnightntwrk/passport](https://github.com/midnightntwrk/passport/tree/49e4173acfd71750f61d322b181ccaa89b56edb2), branch `main` | `49e4173a` |
| [LFDT-Minokawa/compact](https://github.com/LFDT-Minokawa/compact/tree/60d8bf03033698ffcad47d905f861fcfae639859), tag `compactc-v0.37.0` | `60d8bf03` |

## Sig Network

### E1
**One key for each pair of contract and path.** An outside address is worked out from
the network's root key, the address of the Midnight contract that asks, and 32 bytes
the contract chooses. The answer key is worked out from the contract's address alone.
Both can be recomputed by anyone, and inside a Compact circuit.
[kdf.rs:122-138](https://github.com/sig-net/mpc/blob/bacdc5473790b499ef2ed9f7a217acfaa1e892a1/signet-crypto/src/kdf.rs#L122-L138),
[kdf.rs:157-159](https://github.com/sig-net/mpc/blob/bacdc5473790b499ef2ed9f7a217acfaa1e892a1/signet-crypto/src/kdf.rs#L157-L159)

### E2
**Requests of this kind are signed for key version 2 only.** Versions 0 and 1 are
refused for them, and any version above 2 is refused too.
[kdf.rs:79-89](https://github.com/sig-net/mpc/blob/bacdc5473790b499ef2ed9f7a217acfaa1e892a1/signet-crypto/src/kdf.rs#L79-L89),
[lib.rs:21-30](https://github.com/sig-net/mpc/blob/bacdc5473790b499ef2ed9f7a217acfaa1e892a1/signet-primitives/src/lib.rs#L21-L30)

### E3
**Only the contract itself can ask for its own addresses.** The nodes work out which
contract made the call and drop a request that names another; the sender written in the
request must match the contract it was read from.
[indexer.rs:391-409](https://github.com/sig-net/mpc/blob/bacdc5473790b499ef2ed9f7a217acfaa1e892a1/chain-signatures/chain-midnight/src/indexer.rs#L391-L409),
[convert.rs:34-41](https://github.com/sig-net/mpc/blob/bacdc5473790b499ef2ed9f7a217acfaa1e892a1/chain-signatures/chain-midnight/src/convert.rs#L34-L41)

### E4
**Only final blocks count,** on Midnight, on Ethereum (except on a local development
chain) and on Tron.
[indexer.rs:787](https://github.com/sig-net/mpc/blob/bacdc5473790b499ef2ed9f7a217acfaa1e892a1/chain-signatures/chain-midnight/src/indexer.rs#L787),
[finalized_head.rs:224-228](https://github.com/sig-net/mpc/blob/bacdc5473790b499ef2ed9f7a217acfaa1e892a1/chain-signatures/chain-ethereum/src/finalized_head.rs#L224-L228),
[client.rs:98-113](https://github.com/sig-net/mpc/blob/bacdc5473790b499ef2ed9f7a217acfaa1e892a1/chain-signatures/chain-tron/src/client.rs#L98-L113)

### E5
**An answer says one of three things:** executed, failed (it landed and reverted), or
unviable (it can never land).
[attestation.rs:6-13](https://github.com/sig-net/mpc/blob/bacdc5473790b499ef2ed9f7a217acfaa1e892a1/chain-signatures/primitives/src/attestation.rs#L6-L13)

### E6
**A transaction that landed gets no answer if what it returned does not match what the
request declared.** The node logs it, sets the request aside, and nothing brings it back
to be answered. This is documented behaviour: the integration guide says a mismatch "is
refused and the request stays unanswered".
[ops.rs:667-687](https://github.com/sig-net/mpc/blob/bacdc5473790b499ef2ed9f7a217acfaa1e892a1/chain-signatures/node/src/stream/ops.rs#L667-L687),
[guide, "Serialisation for attestation"](https://github.com/sig-net/midnight-integration/blob/9f7aae02a4d880b6d947bd551c96bf68fac9dbdb/README.md?plain=1#L106)

### E7
**What a request may declare.** Nothing, or a list of fixed-size values. Declaring
nothing fails if the call returns anything; declaring a value fails if it returns
nothing. `uint256` accepts any 32-byte value; `bool` accepts only 0 and 1.
[lib.rs:106-138](https://github.com/sig-net/mpc/blob/bacdc5473790b499ef2ed9f7a217acfaa1e892a1/chain-signatures/midnight-respond-codec/src/lib.rs#L106-L138),
[lib.rs:75-83](https://github.com/sig-net/mpc/blob/bacdc5473790b499ef2ed9f7a217acfaa1e892a1/chain-signatures/midnight-respond-codec/src/lib.rs#L75-L83)

### E8
**When an Ethereum account number is used,** other waiting requests for that number are
answered "unviable", whatever happened to the one that landed. A number used by a
transaction the node does not know leaves its request waiting.
[ops.rs:546-570](https://github.com/sig-net/mpc/blob/bacdc5473790b499ef2ed9f7a217acfaa1e892a1/chain-signatures/node/src/stream/ops.rs#L546-L570),
[execution_watcher.rs:159-168](https://github.com/sig-net/mpc/blob/bacdc5473790b499ef2ed9f7a217acfaa1e892a1/chain-signatures/chain-ethereum/src/execution_watcher.rs#L159-L168)

### E9
**One Ethereum network for each node.** A request for another chain id is refused.
[config.rs:192-227](https://github.com/sig-net/mpc/blob/bacdc5473790b499ef2ed9f7a217acfaa1e892a1/chain-signatures/chain-ethereum/src/config.rs#L192-L227),
[ops.rs:57-63](https://github.com/sig-net/mpc/blob/bacdc5473790b499ef2ed9f7a217acfaa1e892a1/chain-signatures/node/src/stream/ops.rs#L57-L63)

### E10
**On Tron only contract calls can be signed,** not a plain transfer of TRX.
[pb.rs:22-26](https://github.com/sig-net/mpc/blob/bacdc5473790b499ef2ed9f7a217acfaa1e892a1/chain-signatures/tron-wire/src/pb.rs#L22-L26),
[tx.rs:118-122](https://github.com/sig-net/mpc/blob/bacdc5473790b499ef2ed9f7a217acfaa1e892a1/chain-signatures/tron-wire/src/tx.rs#L118-L122)

### E11
**A Tron transaction that never landed is answered "unviable" after it expires,** once
every final block it could have been in has been read.
[expiry.rs:57-66](https://github.com/sig-net/mpc/blob/bacdc5473790b499ef2ed9f7a217acfaa1e892a1/chain-signatures/chain-tron/src/expiry.rs#L57-L66),
[expiry.rs:446-461](https://github.com/sig-net/mpc/blob/bacdc5473790b499ef2ed9f7a217acfaa1e892a1/chain-signatures/chain-tron/src/expiry.rs#L446-L461)

### E12
**A node with no Tron connection still signs Tron requests, but cannot see what became
of them.** Its own log says at the start that they stay waiting "until a Tron endpoint is
configured".
[mod.rs:922-928](https://github.com/sig-net/mpc/blob/bacdc5473790b499ef2ed9f7a217acfaa1e892a1/chain-signatures/node/src/cli/mod.rs#L922-L928)

### E13
**An answer can be checked without the returned bytes.** The contract verifies the
signature over the request, the block, the outcome and the output's length and hash.
[Signet.compact:442-465](https://github.com/sig-net/midnight-integration/blob/9f7aae02a4d880b6d947bd551c96bf68fac9dbdb/packages/signet-midnight/src/Signet.compact#L442-L465)

### E14
**A request's id covers the whole outside transaction,** the asking contract, the path
and the destination. It does not cover what the request declares as its return.
[Signet.compact:220-235](https://github.com/sig-net/midnight-integration/blob/9f7aae02a4d880b6d947bd551c96bf68fac9dbdb/packages/signet-midnight/src/Signet.compact#L220-L235)

### E15
**Asking is open to any contract.** The Signer contract keeps nothing and checks
nobody; it announces the request. Its address, and the network's root key, are
published for preview, preprod and mainnet.
[signet-signer.compact:30-43](https://github.com/sig-net/midnight-integration/blob/9f7aae02a4d880b6d947bd551c96bf68fac9dbdb/packages/signet-signer/src/signet-signer.compact#L30-L43),
[constants.ts:92-152](https://github.com/sig-net/midnight-integration/blob/9f7aae02a4d880b6d947bd551c96bf68fac9dbdb/packages/signet-midnight/src/constants.ts#L92-L152)

### E16
**The example vaults are examples, and say so.** They show the whole flow with plain
outside addresses and no outside contract. Setting them up, and some later actions, are
reserved to whoever deployed them, and finishing a deposit needs the secret of the
person who started it. None of that is hidden, and it suits an example. This project
needs it otherwise ([Q5 and Q6](requirements.md#what-must-hold)).
[README](https://github.com/sig-net/midnight-examples/blob/fe064a6d59a191c7265af1ca4aab357e2d0a4bc8/README.md?plain=1#L40-L41),
[erc20-vault.compact:195-212](https://github.com/sig-net/midnight-examples/blob/fe064a6d59a191c7265af1ca4aab357e2d0a4bc8/examples/erc20-vault/contract/src/erc20-vault.compact#L195-L212),
[:460-464](https://github.com/sig-net/midnight-examples/blob/fe064a6d59a191c7265af1ca4aab357e2d0a4bc8/examples/erc20-vault/contract/src/erc20-vault.compact#L460-L464)

### E17
**USDT on Tron returns "false" when a transfer worked.** Sig Network's Tron example
treats that token as a special case for this reason. We rely on their code here; we have
not read the token's own.
[tron-vault.compact:526](https://github.com/sig-net/midnight-examples/blob/fe064a6d59a191c7265af1ca4aab357e2d0a4bc8/examples/tron-vault/contract/src/tron-vault.compact#L526)

### E18
**A contract whose state is above 7 MiB is ignored.** For each request the node reads the
asking contract's whole state, and above that size it drops the request with a line in
its log. A comment in the code ties the limit to the default response size of the
Midnight nodes it reads from.
[transport.rs:22](https://github.com/sig-net/mpc/blob/bacdc5473790b499ef2ed9f7a217acfaa1e892a1/chain-signatures/chain-midnight/src/rpc/transport.rs#L18-L22),
[indexer.rs:434-441](https://github.com/sig-net/mpc/blob/bacdc5473790b499ef2ed9f7a217acfaa1e892a1/chain-signatures/chain-midnight/src/indexer.rs#L434-L441)

### E19
**A request is read at the same final block its announcement was in.** So a request
removed in a later block has already been readable where it counts.
[indexer.rs:411-416](https://github.com/sig-net/mpc/blob/bacdc5473790b499ef2ed9f7a217acfaa1e892a1/chain-signatures/chain-midnight/src/indexer.rs#L411-L416)

### E24
**A second signature for a waiting request is kept, and its transaction watched too.**
This is why posting the original signature again should lead the nodes back to a
transaction that already landed. Read, not run.
[request.rs:692-730](https://github.com/sig-net/mpc/blob/bacdc5473790b499ef2ed9f7a217acfaa1e892a1/chain-signatures/node/src/backlog/request.rs#L692-L730),
[mod.rs:1046-1072](https://github.com/sig-net/mpc/blob/bacdc5473790b499ef2ed9f7a217acfaa1e892a1/chain-signatures/node/src/backlog/mod.rs#L1046-L1072)

## Midnight

### E20
**A token's kind is fixed by the contract that creates it** and 32 bytes that contract
chooses. No other contract can create the same kind, so two bridges' tokens never mix.
One creation is at most 2^64 - 1 units.
[standard-library.compact:118-120](https://github.com/LFDT-Minokawa/compact/blob/60d8bf03033698ffcad47d905f861fcfae639859/compiler/standard-library.compact#L118-L120),
[:298-311](https://github.com/LFDT-Minokawa/compact/blob/60d8bf03033698ffcad47d905f861fcfae639859/compiler/standard-library.compact#L298-L311)

### E21
**A contract deployed with no maintenance authority can never be changed.** The same
guide says circuits made for an older proof system can stop being usable, and that a
maintenance authority is how they are restored.
[Midnight docs, contract updatability](https://docs.midnight.network/guides/making-decision-on-contract-updatability)

### E22
**An outside address can be worked out inside a circuit.** The standard library has the
curve, the hash and the address derivation.
[standard-library.compact:498-505](https://github.com/LFDT-Minokawa/compact/blob/60d8bf03033698ffcad47d905f861fcfae639859/compiler/standard-library.compact#L498-L505)

### E23
**One contract can call another and use what it returns, in one transaction.** The
Midnight Passport team ran it on a local network with released versions: one contract
called a second twice and checked its answer, and both changed together. If a call fails,
none of it takes effect. There is one proof for each call.
[Passport, cross-contract calls, findings 1, 2 and 4](https://github.com/midnightntwrk/passport/blob/49e4173acfd71750f61d322b181ccaa89b56edb2/experiments/cross-contract-calls/FINDINGS.md?plain=1#L36-L77)

## The tokens and the outside networks

### E30
**USDT on Ethereum returns nothing from a transfer,** and has a built-in fee that its
owner can switch on: below 0.20% and below 50 USDT for each transfer, by the contract's
own limits. We have not checked today's setting on chain.
[Etherscan, verified source and interface](https://etherscan.io/token/0xdac17f958d2ee523a2206206994597c13d831ec7#code)

### E31
**A USDT transfer on Tron** burns about 6.8 TRX, or 13.4 when the receiver holds no USDT
at that moment. About 0.35 TRX of each is for bandwidth. To burn nothing, the sender
needs both energy and bandwidth, staked or delegated. Figures of 3 November 2026.
[Dwellir](https://www.dwellir.com/blog/tron-energy-usdt-transfers)

### E32
**A Tron transaction expires,** after 60 seconds by default and 24 hours at most.
[Tron docs](https://developers.tron.network/docs/tron-protocol-transaction),
[Manager.java:850-863](https://github.com/tronprotocol/java-tron/blob/d0c6f76fc811345e82d0567b61f4528156345ab5/framework/src/main/java/org/tron/core/db/Manager.java#L850-L863)

**It carries no account number.** The fields a sender signs hold none, so two transactions
from one address do not wait for each other. A transaction already in the chain is refused
a second time by its id.
[Tron.proto:431-445](https://github.com/tronprotocol/java-tron/blob/d0c6f76fc811345e82d0567b61f4528156345ab5/protocol/src/main/protos/core/Tron.proto#L431-L445),
[Manager.java:865-870](https://github.com/tronprotocol/java-tron/blob/d0c6f76fc811345e82d0567b61f4528156345ab5/framework/src/main/java/org/tron/core/db/Manager.java#L865-L870)

### E33
**Circle stopped making new USDC on Tron in February 2024,** and wound down its own
support for moving it in steps until February 2025.
[Circle](https://www.circle.com/blog/circle-is-discontinuing-support-for-usdc-on-the-tron-blockchain)

## Our own measurements

Made on throwaway sketches with Compact compiler 0.37.0 and Sig Network's released
`Signet.compact` 0.27.0. **Nothing was deployed, no real proof was made, and nothing
ran on a public network or on Tron.** The sketches are not published yet; publishing
them so that others can repeat this is an [open item](open-questions.md#for-anyone).

### S1
**Circuit sizes, the lockbox design,** from a sketch with one contract on Midnight, before
it was split in two. `k` is the power of two a circuit needs. Rows,
Ethereum then Tron.

| Circuit | Ethereum | Tron |
|---|---|---|
| `initialise` | 32,254 (k 15) | 32,254 (k 15) |
| `ask` | 60,873 (k 16) | 66,487 (k 17) |
| `mint` | 75,479 (k 17) | 75,476 (k 17) |
| `withdraw` | 69,567 (k 17) | 75,187 (k 17) |
| `sendAgain` | 61,316 (k 16) | 66,950 (k 17) |
| `changeAddress` | 2,081 (k 13) | 2,081 (k 13) |

### S2
**Circuit sizes, the direct design.** Rows, Ethereum then Tron.

| Contract | Circuit | Ethereum | Tron |
|---|---|---|---|
| asker | `pair` | 147 (k 8) | 147 (k 8) |
| asker | `count` | 11,071 (k 14) | 19,526 (k 15) |
| asker | `openLane` | 10,993 (k 14) | 19,448 (k 15) |
| asker | `withdraw` | 11,249 (k 14) | 19,725 (k 15) |
| asker | `sendOut` | 11,189 (k 14) | 19,644 (k 15) |
| asker | `sendAgain` / `remind` | 10,994 (k 14) | 19,430 (k 15) |
| asker | `clear` | 746 (k 10) | 746 (k 10) |
| token | `initialise` | 94,665 (k 17) | 94,665 (k 17) |
| token | `count` | 37,677 (k 16) | 37,677 (k 16) |
| token | `mint` | 95,719 (k 17) | 101,515 (k 17) |
| token | `ticket` | 31,501 (k 15) | 31,501 (k 15) |
| token | `sendOut` | 45,300 (k 16) | 45,300 (k 16) |
| token | `openLane` | 99,028 (k 17) | 99,028 (k 17) |
| token | `withdraw` | 56,656 (k 16) | 62,446 (k 16) |
| token | `sendAgain` / `remind` | 21,067 (k 15) | 30,302 (k 15) |
| token | `finish` | 79,036 (k 17) | 57,528 (k 17) |

A step that asks the messenger needs three proofs in one transaction: the asker's, the
token contract's, and the messenger's own Signer.

### S3
**Key and address derivation.** The answer key and the outside addresses the circuits
work out equal those of an independent library, on made-up inputs. So does the address
check the lockbox makes with `ecrecover`.

### S4
**The lockbox contract,** as a Solidity 0.8.30 sketch: 122 lines, 3,943 bytes. Run in a
local Ethereum machine with a made-up messenger key and a test token: 30 checks pass,
among them that a deposit is refunded or counted and never both, and that a withdrawal
is paid once. Gas there: `deposit` 148,423, `take` 83,689, `pay` 109,174, before each
transaction's own 21,000 and the real token's extra work. The 30 checks include the
option described in [the lockbox design](designs/lockbox.md#options-left-open).

### S5
**The direct design's rules in a small model,** 20,000 random games for each network, with
strangers, failures, late and competing transactions, and one answer in four lost. In
every game the money at the main address equalled the tokens plus what was owed, and
nothing was paid or created twice. Every withdrawal and every counted deposit could be
finished from signed answers alone, **if a lost answer can always be asked for again;**
with that taken away, the model gets stuck, as it should. Seven other rules were broken on
purpose, one at a time, and the model caught each: one of them is that an answer must fit
the withdrawal it is used for. It does not cover fee money, lanes
being opened, tickets, storage, the two contracts talking to each other, or a request the
messenger ignores.

### S6
**Storage.** A waiting request takes about 310 bytes in the asker on Ethereum and 330 on
Tron, so 7 MiB holds about 23,000. Permanent records, all in the token contract: a used
deposit 64 bytes in the lockbox design and 96 in the direct one; a withdrawal 159 and 245,
the second removed once finished; a lane's number 110.

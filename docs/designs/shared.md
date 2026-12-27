# Shared specification

Both designs use the same **requester**, request signatures from Sig Network in the same way, and verify its attestations in the same way. This page specifies those parts once. Each design's own `contracts.md` and `messages.md` hold what is specific to it: [mpc-custody](mpc-custody/README.md#specification), [lockbox](lockbox/README.md#specification). The goals, trust assumptions and risks that the two share are in [architecture.md](../architecture.md).

The code that builds a request and works out addresses is in [experiments/shared](../../experiments/shared/), and both designs' contracts include it. Each design's requester is in its own folder of [experiments](../../experiments/README.md).

**Contracts**

- [Table conventions](#table-conventions) and [diagram conventions](#diagram-conventions)
- [The requester](#the-requester)
- [Request states](#request-states)
- [Shared types](#shared-types)
- [Choosing the transaction fields](#choosing-the-transaction-fields)
- [Concurrent use](#concurrent-use)
- [Destination addresses blocked by an issuer](#destination-addresses-blocked-by-an-issuer)
- [Request flooding](#request-flooding)
- [Common invariants](#common-invariants)
- [Deferred options](#deferred-options)

**Message formats**

- [Byte conventions](#byte-conventions)
- [Addresses and keys](#addresses-and-keys)
- [Token types](#token-types)
- [The external transaction](#the-external-transaction)
- [Request format](#request-format)
- [Signature format](#signature-format)
- [Attestation format](#attestation-format)

## Table conventions

- **Checks are in the order they run.** A check that fails rejects the whole transaction, in every contract it calls, and nothing is written.
- **Everything a circuit takes ends up public** unless this page says otherwise. No circuit uses a witness, because a circuit that another contract calls may not use one ([compact-reference.mdx:820-827](https://github.com/LFDT-Minokawa/compact/blob/60d8bf03033698ffcad47d905f861fcfae639859/doc/compact-reference.mdx?plain=1#L820-L827), [contract.ts:545-556](https://github.com/LFDT-Minokawa/compact/blob/60d8bf03033698ffcad47d905f861fcfae639859/runtime/src/contract.ts#L545-L556)).
- **Terms.** An *attestation* is Sig Network's `RespondBidirectionalEventV1`, a *signature* is its `SignatureRespondedEventV1`, and a *token type* is also called a color.
- **Anyone** means any Midnight wallet that can pay the transaction's fee.

## Diagram conventions

| Name | Who |
|---|---|
| User | whoever the funds belong to, with a Midnight wallet and an external wallet or an exchange account |
| Anyone | the user, an application, or a third party who helps. It needs a Midnight wallet for calls to the contracts, and ETH or TRX to send gas funds |
| Requester, Token contract | the two contracts on Midnight |
| MPC network | Sig Network's signing network. Notifications reach it through its Signer contract, and its signatures and attestations come back through its Responder contract, as public events |
| Ethereum, Tron | the external chain, with the bridge's addresses on it |
| Lockbox | the lockbox design's contract on the external chain. The arrows into it from *Anyone* are the bridge's orders, signed by Sig Network and sent from one-time addresses |

- **What goes into each call,** written `(...)` here, is in the design's `contracts.md`. Whoever makes the call also chooses the external transaction's fields: on Ethereum the nonce and the fees, read from the address on Ethereum; on Tron the reference block, the expiration and the fee limit.
- A **call into the requester** also calls the token contract and the Signer. It is one Midnight transaction with three proofs, and all of it happens or none.
- **A bundle** hands several Ethereum transactions together to those who build blocks, to be included all or none ([glossary](../glossary.md)). None has been tried. Without one, send the gas funds and the signed transaction right after each other.
- **"When final"** is a wait for the network named: Sig Network acts on nothing earlier ([Midnight](https://github.com/sig-net/mpc/blob/bacdc5473790b499ef2ed9f7a217acfaa1e892a1/chain-signatures/chain-midnight/src/indexer.rs#L787), [Ethereum](https://github.com/sig-net/mpc/blob/bacdc5473790b499ef2ed9f7a217acfaa1e892a1/chain-signatures/chain-ethereum/src/finalized_head.rs#L224-L228), [Tron](https://github.com/sig-net/mpc/blob/bacdc5473790b499ef2ed9f7a217acfaa1e892a1/chain-signatures/chain-tron/src/client.rs#L98-L113)).
- **Fees on Midnight** are not known yet. The tables count transactions and proofs instead.

## The requester

The contract that users call when something has to be signed. It stores the requests and has them signed. It does nothing else. **Why it is a contract of its own,** and why it calls the token contract and not the other way round, are decisions [1](../adr/0001-two-contracts-on-midnight.md) and [2](../adr/0002-the-requester-calls-the-token-contract.md).

### State

| Index | Field | Type | Written by |
|---|---|---|---|
| 0 | `requests` | `Map<RequestId, SignBidirectionalEventV1<P, 32, 0>>`, where `P` is `EvmType2TxParams<N, 0, 0>` or `TronTriggerSmartContractTxParams<N>` | every request circuit; `prune` removes |
| 1 | `requestedAt` (lockbox), `requestDetails` (mpc-custody) | a map from the same ids to when each was requested, in seconds. mpc-custody keeps [two more facts](mpc-custody/contracts.md#the-requester) there | the same |
| 2 | `tokenContract` | a contract reference, 32 bytes | `pair`, once |
| 3 | `paired` | `Boolean`, 1 byte | `pair`, once |

`N` is the number of words the design's longest call has: 3 in mpc-custody, 5 in the lockbox design.

`requests` must stay at index 0: the notification tells Sig Network to look there, and at any other index every request would be dropped silently.

Sig Network ignores a requester contract whose state is above 7 MiB ([transport.rs:18-22](https://github.com/sig-net/mpc/blob/bacdc5473790b499ef2ed9f7a217acfaa1e892a1/chain-signatures/chain-midnight/src/rpc/transport.rs#L18-L22), [indexer.rs:434-441](https://github.com/sig-net/mpc/blob/bacdc5473790b499ef2ed9f7a217acfaa1e892a1/chain-signatures/chain-midnight/src/indexer.rs#L434-L441)). Measured with 400 requests:

| | mpc-custody, Ethereum | mpc-custody, Tron | lockbox, Ethereum | lockbox, Tron |
|---|---|---|---|---|
| bytes for each stored request, with its time | about 460 | about 513 | about 542 | about 562 |
| stored requests that reach 7 MiB | about 15,800 | about 14,300 | about 13,400 | about 13,000 |

### Constructor

It takes no arguments, so anyone can compute its [initial state](../architecture.md#verifying-a-bridge-before-use).

### `pair`

| | |
|---|---|
| Who | anyone, once |
| Checks | 1. not paired yet: `already paired` |
| Writes | `tokenContract`, `paired` |
| Returns | nothing |

### Request circuits

Each has the name of a circuit on the token contract. All do the same: get an order from it, store the order as a request, and have it signed.

| | |
|---|---|
| Who | whoever may call the circuit of the same name on the token contract, which makes the real decision |
| 1 | paired: `not paired` |
| 2 | calls that circuit. If that circuit rejects, this one rejects too |
| 3 | block time <= `now` <= block time + 600: `timestamp out of range` |
| 4 | builds the request. mpc-custody has [bounds of its own](mpc-custody/contracts.md#bounds-on-the-transaction-fields) here. On Tron, Sig Network's module rejects times and limits that do not fit Tron's signed 64-bit fields, or an expiration that is not after `timestamp`: `Tron timestamp exceeds int64` and the like ([Signet.compact:767-779](https://github.com/sig-net/midnight-integration/blob/9f7aae02a4d880b6d947bd551c96bf68fac9dbdb/packages/signet-midnight/src/Signet.compact#L767-L779)) |
| Writes | `requests[id]`, and `requestedAt[id]` (lockbox) or `requestDetails[id]` (mpc-custody) |
| Then | calls `signer.signBidirectional(id, notification)` |
| Returns | the request's id |
| Public | the whole request: path, contract, function, words, fees |

- **`now`** has to be at or after the block time when the transaction lands, and proving takes a while. Pass the present time plus about five minutes.
- **A secret needs `disclose`.** What a circuit hands to another contract counts as disclosed for Compact, so both contracts write `disclose(secret)`. The secret itself is not published: [decision 2](../adr/0002-the-requester-calls-the-token-contract.md) says who could learn it and what it gives.
- **The program that makes the transaction** needs the compiled token contract and Sig Network's compiled Signer as well as the requester, because the runtime compares each called circuit's verifier key with the one deployed.
- **The Signer is an argument.** Its address may change with a release of Sig Network's, and a fixed one could not follow. A false one signs nothing: the request is stored, and can be made again with the real one.
- **Requesting the same thing twice** stores the same id again and refreshes its time.
- **The requester must be the contract that calls the Signer.** Sig Network determines which contract made the call, and drops a request that names another ([indexer.rs:391-409](https://github.com/sig-net/mpc/blob/bacdc5473790b499ef2ed9f7a217acfaa1e892a1/chain-signatures/chain-midnight/src/indexer.rs#L391-L409), [emissions.rs:71-82](https://github.com/sig-net/mpc/blob/bacdc5473790b499ef2ed9f7a217acfaa1e892a1/chain-signatures/chain-midnight/src/emissions.rs#L71-L82)).

### `prune`

```compact
circuit prune(ids: Vector<4, RequestId>): [];
```

| | |
|---|---|
| Who | anyone |
| Checks | none that rejects |
| Writes | for each of the four ids: if it is stored and was requested at least 3,600 seconds ago, removes the request and what is kept with it. Any other id is skipped. If another call removes one of the four before this one lands, the whole call is rejected: see [concurrent use](#concurrent-use) |
| When exactly | `now` may be up to 600 seconds ahead, and requesting again restarts the hour. So a request can stay longer than an hour, never less |
| Safe because | Sig Network reads a request in the block it was announced in ([indexer.rs:411-416](https://github.com/sig-net/mpc/blob/bacdc5473790b499ef2ed9f7a217acfaa1e892a1/chain-signatures/chain-midnight/src/indexer.rs#L411-L416)), and no circuit reads one back |

**It has to be called.** Applications should call it with every request they send. A bridge that is never pruned stops signing once it is full, and works again as soon as someone prunes.

## Request states

A request is an entry in the requester.

```mermaid
stateDiagram-v2
    direction LR
    [*] --> Stored: any request circuit
    Stored --> Stored: requested again
    Stored --> [*]: prune, after an hour
```

What Sig Network does with a request leaves no trace in the requester:

| What Sig Network does | When |
|---|---|
| never processes it | the requester's state is above 7 MiB in that block; the request is for another Ethereum network; its fields cannot be encoded |
| signs, and posts the signature | once the announcement is final |
| attests `executed` or `failed` | the transaction is in a final block |
| attests `unviable` | Ethereum: another request of the same address took the nonce. Tron: the expiration passed, and every final block in which it could have landed was read without finding it ([expiry.rs:370-461](https://github.com/sig-net/mpc/blob/bacdc5473790b499ef2ed9f7a217acfaa1e892a1/chain-signatures/chain-tron/src/expiry.rs#L370-L461)) |
| keeps it, with no attestation | the transaction landed and its return value could not be read; or a transaction unknown to Sig Network took the nonce |

**Pruning cancels nothing.** A signature that exists stays valid, and an attestation is still accepted.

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

// What a token contract hands to its requester: one call to one external contract, from one address of the bridge.
// N is 3 in mpc-custody and 5 in the lockbox design.
struct Order<#N> {
  chainId: Uint<64>;             // Ethereum only; 0 on Tron
  path: Bytes<32>;               // which address of the bridge sends it
  target: Bytes<20>;             // the external contract that is called: a token, or the lockbox
  selector: Bytes<4>;
  wordCount: Uint<16>;           // how many of the words are used
  words: Vector<N, Bytes<32>>;   // unused words are zero
  returnsValue: Boolean;         // what the request declares as its return
}

// What the caller chooses about the external transaction. Ethereum:
struct TxFields { nonce: Uint<64>; maxPriorityFeePerGas: Uint<128>; maxFeePerGas: Uint<128>; gasLimit: Uint<64>; }
// Tron. `timestamp` is in milliseconds and `expiration` in seconds:
struct TxFields { refBlockBytes: Bytes<2>; refBlockHash: Bytes<8>; timestamp: Uint<64>; expiration: Uint<64>; feeLimit: Uint<64>; }
```

## Choosing the transaction fields

| Field | What to pass |
|---|---|
| `nonce` | the sending address's next nonce, read on Ethereum. For a payout address of mpc-custody, `nextPayoutNonce` |
| `gasLimit` | mpc-custody: [100,000](mpc-custody/contracts.md#bounds-on-the-transaction-fields). Lockbox: [200,000](lockbox/contracts.md#gas-costs) |
| `maxPriorityFeePerGas`, `maxFeePerGas` | what Ethereum wallets suggest at that moment. A `maxFeePerGas` of twice the current base fee, plus the priority fee, is enough through a busy period |
| `refBlockBytes`, `refBlockHash` | from a recent final block |
| `timestamp`, `expiration` | the current time in milliseconds; the current time plus 3,600 seconds. Midnight has to be final and Sig Network has to sign within that hour. How long both take has not been measured. Tron itself rejects an expiration more than 24 hours ahead ([Manager.java:850-863](https://github.com/tronprotocol/java-tron/blob/d0c6f76fc811345e82d0567b61f4528156345ab5/framework/src/main/java/org/tron/core/db/Manager.java#L850-L863)) |
| `feeLimit` | the most TRX the call may cost, in sun. 30 TRX covers a USDT transfer at the prices in [mpc-custody's flows](mpc-custody/flows.md#deposit-on-tron). The lockbox's calls have not been measured on Tron. With too small a limit the call fails and the TRX is spent |

**Gas funds.** Ethereum accepts the transaction only if the address holds `gasLimit * maxFeePerGas`, and usually charges less. Send that amount minus what the address already holds. The rest stays, and only a later request of the same address can use it.

**A new address on Tron** has to be activated before it can send. A plain transfer of TRX creates the account ([TransferActuator.java:48-58](https://github.com/tronprotocol/java-tron/blob/d0c6f76fc811345e82d0567b61f4528156345ab5/actuator/src/main/java/org/tron/core/actuator/TransferActuator.java#L48-L58)). We have not tried it.

## Concurrent use

A transaction is proven against the state its prover saw, and everything it read must be unchanged when it lands. **No circuit reads a shared value that another call changes,** so two users who do different things do not block each other. The following cases can collide in both designs; each adds [its](mpc-custody/contracts.md#concurrent-use) [own](lockbox/contracts.md#concurrent-use):

| Two calls of | What happens |
|---|---|
| the same circuit for the same thing | one lands, the other is rejected, and the work is done |
| `prune` with an id in common | the second is rejected as a whole. A caller of `prune` should pick old ids at random, not the oldest four |
| `prune`, with an id that is being requested again | `prune` is rejected, and is made again without that id |

**The second of two calls can also fail for another reason.** A transaction declares its gas against the state it was built on, and the first one changes that state. Sig Network measured on its own example vault that the second of two can then run out ([what two raced transactions do](https://github.com/sig-net/midnight-examples/blob/fe064a6d59a191c7265af1ca4aab357e2d0a4bc8/examples/erc20-vault/docs/contention-handling.md?plain=1#L352-L383)). We have not measured ours. Nothing is lost: it is built and sent again.

## Destination addresses blocked by an issuer

By [Tether's published source](https://github.com/tethercoin/USDT/blob/master/TetherToken.sol), USDT on Ethereum looks only at whether the **sender** is blocked. A payment to an address that Tether has blocked works, and the funds are out of reach there. An application should ask the token `isBlackListed(destination)` before `withdraw`. By [Circle's published source](https://github.com/circlefin/stablecoin-evm/blob/master/contracts/v1/FiatTokenV1.sol), USDC rejects a blocked receiver, so the payment fails and nothing moves. We did not compare either source with the code in use, and we have not read the source of USDT on Tron ([A4](../open-questions.md#for-anyone)). Funds sent to any address that accepts them and that no one controls are lost in the same way.

## Request flooding

```mermaid
%%{init: {"sequence": {"width": 130, "actorMargin": 24}}}%%
sequenceDiagram
    autonumber
    participant Z as Attacker
    participant A as Requester
    participant S as MPC network
    participant X as Anyone
    loop until the requester is full
        Z->>A: a request with made-up fees
    end
    Note over A: above 7 MiB
    X->>A: a request
    A->>S: signBidirectional
    Note over S: reads the state,<br/>finds it too<br/>large, drops the<br/>request
    Note over X: one hour after<br/>each request
    X->>A: prune(four ids), repeatedly
    Note over A: small enough again
    X->>A: the same request again
    A->>S: signBidirectional
    S-->>X: signature
```

The attack needs as many requests within an hour as [the table](#state) shows, about 13,000 to 16,000. **All users wait,** for as long as the attacker keeps paying for about 4 transactions with 3 proofs every second. **Midnight itself may not have capacity for that.** Its ledger starts with a limit of 200,000 bytes of transactions in a block ([structure.rs:1283-1296](https://github.com/midnightntwrk/midnight-ledger/blob/80cdb4c8ef8fd392e805aacd6c8c8e1e61e907cd/ledger/src/structure.rs#L1283-L1296)), and a smaller transaction of Passport's, with three calls, was 10,285 bytes ([Passport, costs measured](https://github.com/midnightntwrk/passport/blob/49e4173acfd71750f61d322b181ccaa89b56edb2/experiments/cross-contract-calls/FINDINGS.md?plain=1#L325-L345)). That gives about 19 in a block, or 11,700 in an hour with a block every six seconds, which is fewer than a flood needs, and no one else would get anything into those blocks. This is an estimate, and the live limits may differ ([M6](../open-questions.md#for-midnight)). Waiting users request again when there is room; a `reclaimDeposit` of mpc-custody needs a new ticket. Nothing is lost: what was signed can still land, attestations can still be used, and the permanent records are in the other contract. Whoever prunes pays for one transaction for every four requests.

## Common invariants

### The requester's state can always be reduced below the limit

Every entry in it can be removed by anyone about an hour after it was last requested ([exactly when](#prune)), and removing one never takes away a right, because no circuit reads a request back.
**Evidence:** by the tests of both designs, for `prune` and for `mint` after it.

### A called circuit uses no witness

Compact accepts such a circuit and the runtime refuses to run it ([compact-reference.mdx:820-827](https://github.com/LFDT-Minokawa/compact/blob/60d8bf03033698ffcad47d905f861fcfae639859/doc/compact-reference.mdx?plain=1#L820-L827)). So a circuit that splits bytes with a witness compiles and can never be called; [`bytes.compact`](../../experiments/shared/compact/bytes.compact) compares instead.
**Evidence:** by the tests of both designs: the requester calls every called circuit, and no contract declares a witness.

## Deferred options

**Pruning during a request.** Each request circuit could itself remove two old requests, for about 400 rows, so that a bridge in use never fills up because no one prunes. The cost: if another call removes one of them first, the user's own transaction is rejected too.

**A shorter wait before pruning.** With ten minutes instead of an hour, a flood needs about 26 requests a second, not 4 ([N9](../open-questions.md#for-sig-network)).

## Byte conventions

- `a || b` joins bytes. Text in quotes is its ASCII bytes, with no terminator.
- `hex(b)` is lower case hexadecimal text with no `0x`: two characters for each byte, leading and trailing zeros kept.
- `le64(n)` is a number as 8 bytes, little endian. `word(n)` is an Ethereum word: 32 bytes, big endian.
- `pad32("x")` is the text, then zero bytes up to 32.
- **All tokens are public** (unshielded): `mintUnshieldedToken` mints them and `receiveUnshielded` takes them in.
- **SHA-256** is what Compact's `persistentHash` computes for these inputs, so any library can check it. **Poseidon** stands for Compact's `transientHash` turned into 32 bytes: use `calculateRequestId` of Sig Network's package `@sig-net/midnight` 0.27.0, or take the id the requester's circuit returns. Do not implement it yourself. Its last byte is always zero, because the result is a field element.

**A warning about Poseidon.** Compact says that `transientHash` may change between upgrades and should not be used for state that is kept ([the standard library](https://github.com/LFDT-Minokawa/compact/blob/60d8bf03033698ffcad47d905f861fcfae639859/doc/api/CompactStandardLibrary/exports.md?plain=1#L460-L464)). mpc-custody keeps request ids permanently, in `minted` and `withdrawals`. The lockbox design keeps none for longer than the requester does, but in both the contract has to compute the same id as Sig Network. That cannot be avoided, because Sig Network chose the id and the attestation names it. If the hash changed, wallets and Sig Network would compute different ids from the deployed circuits, and the bridge would stop working, as when [Midnight stops accepting old circuits](mpc-custody/flows.md#midnight-stops-accepting-old-circuits) ([M1](../open-questions.md#for-midnight)).

## Addresses and keys

For the requester contract's address `requester` (32 bytes) and a `path`, with Sig Network's root public key `Root`, `G` the generator of secp256k1 and `n` its order ([kdf.rs:122-155](https://github.com/sig-net/mpc/blob/bacdc5473790b499ef2ed9f7a217acfaa1e892a1/signet-crypto/src/kdf.rs#L122-L155), [kdf.rs:157-159](https://github.com/sig-net/mpc/blob/bacdc5473790b499ef2ed9f7a217acfaa1e892a1/signet-crypto/src/kdf.rs#L157-L159), [convert.rs:57-60](https://github.com/sig-net/mpc/blob/bacdc5473790b499ef2ed9f7a217acfaa1e892a1/chain-signatures/chain-midnight/src/convert.rs#L57-L60)):

```text
text    = "sig.network derivation:2:bidirectional:midnight:mainnet:" || hex(requester) || ":" || hex(path)     185 bytes
e       = Keccak-256(text), big endian
Key     = Root + e * G
address = last20(Keccak-256(x(Key) || y(Key)))
```

The response key, which signs the attestations, belongs to the contract alone and has no path:

```text
text      = "sig.network derivation:2:attestation:midnight:mainnet:" || hex(requester)                         118 bytes
ResponseKey = Root + Keccak-256(text) * G
```

- **In Compact** both are one line of the standard library, once the text is a struct of bytes: `ecAdd(root, ecMulGenerator(e))`, where `e` is `keccak256` of the text with its 32 bytes in reverse, cast to `Secp256k1Scalar`, because Compact reads numbers little endian: [derive.compact](../../experiments/shared/compact/derive.compact).
- `midnight:mainnet` is in the text on **every** Midnight network ([chain.rs:93-101](https://github.com/sig-net/mpc/blob/bacdc5473790b499ef2ed9f7a217acfaa1e892a1/signet-primitives/src/chain.rs#L93-L101)). Networks differ by their root key, which Sig Network publishes ([constants.ts:92-152](https://github.com/sig-net/midnight-integration/blob/9f7aae02a4d880b6d947bd551c96bf68fac9dbdb/packages/signet-midnight/src/constants.ts#L92-L152)).
- `2` is the key version, the only one accepted for requests like these ([kdf.rs:79-89](https://github.com/sig-net/mpc/blob/bacdc5473790b499ef2ed9f7a217acfaa1e892a1/signet-crypto/src/kdf.rs#L79-L89)).
- The same 20 bytes are the address on Ethereum and on Tron. Tron writes `41` in front, and shows it to users in base58 with a checksum.
- The circuits reduce `e` modulo `n`. Sig Network's code stops if `e` is not below `n`. The chance of that is about 1 in 2^128, so the difference does not matter.

**What such an address is.** An ordinary account with no code. No one holds its private key: Sig Network's nodes can sign for it together, and do so only for a request the requester has announced ([convert.rs:34-41](https://github.com/sig-net/mpc/blob/bacdc5473790b499ef2ed9f7a217acfaa1e892a1/chain-signatures/chain-midnight/src/convert.rs#L34-L41)). **What an address of the bridge can do is therefore exactly what the two contracts can order.**

### Sig Network's keys and contracts

As published ([constants.ts:92-152](https://github.com/sig-net/midnight-integration/blob/9f7aae02a4d880b6d947bd551c96bf68fac9dbdb/packages/signet-midnight/src/constants.ts#L92-L152)). Compare them with the source, not with this page, before trusting them with funds.

| Midnight network | |
|---|---|
| **mainnet** root key | `04c27e4cd21fd26e3a80b2b62335bbfb666dc6128543b8993879c1b5bc8e959533` `0d540f7769fa481e4b83374f7d1dea6261b36b19629e6b5dcfdd8cbfa073b3f6` |
| Signer | `05d93f08c4faca911c32a047538bc4da08854773e405107eaf3daff3636f8f9b` |
| Responder | `e3e3dc48ac9a8d220c729f67d9a375608dacf6152a35cff5d02eeb60be25eb1e` |
| **preprod** root key | `047dd8ecafa5d9c921485b6ac33476870e98c3378e395f3c8fae92ce4943d84328` `47f591ab25ca454effb522ec2eaf04b7e1c83ba65ae731ea98dd52eb7d458dd4` |
| Signer | `c423fca48329307ba00383e8c40cf1b3a83a7728a2b6721e863cfa16d25fb3ec` |
| Responder | `627ef19bb1db09b4261e31a4f87a6b299581c3d635c409bad9ac4547370ef4d5` |

A key here is `04 || x || y`.

## Token types

A token type on Midnight is `SHA-256(pad32("midnight:derive_token") || domain || contract)`, where `contract` is the token contract's address ([standard-library.compact:118-120](https://github.com/LFDT-Minokawa/compact/blob/60d8bf03033698ffcad47d905f861fcfae639859/compiler/standard-library.compact#L118-L120)). Each design has its own domains.

The token has as many decimals as the external token: 6 for USDC and USDT. One mint is at most 2^64 - 1 units.

## The external transaction

The calldata is a selector and words, as in the Ethereum ABI, on both networks. An address in a word has 12 zero bytes in front, on Tron too, without the `41`.

### On Ethereum

An EIP-1559 transaction: `02 || rlp([chainId, nonce, maxPriorityFeePerGas, maxFeePerGas, gasLimit, target, 0, calldata, []])`. The value is always 0 and the access list empty. Its Keccak-256 hash is signed. Anyone then sends `02 || rlp([..., yParity, r, s])`.

### On Tron

The `raw` part of a `TriggerSmartContract` transaction, in protobuf. Fields with the value zero are left out ([tx.rs:151-182](https://github.com/sig-net/mpc/blob/bacdc5473790b499ef2ed9f7a217acfaa1e892a1/chain-signatures/tron-wire/src/tx.rs#L151-L182), [Tron.proto:431-445](https://github.com/tronprotocol/java-tron/blob/d0c6f76fc811345e82d0567b61f4528156345ab5/protocol/src/main/protos/core/Tron.proto#L431-L445), [types.rs:14-24](https://github.com/sig-net/mpc/blob/bacdc5473790b499ef2ed9f7a217acfaa1e892a1/chain-signatures/tron-wire/src/types.rs#L14-L24)):

| Field | Value |
|---|---|
| 1 `ref_block_bytes` | `refBlockBytes`: bytes 6 and 7, counted from 0, of a recent final block's number written as 8 bytes, big endian |
| 4 `ref_block_hash` | `refBlockHash`: bytes 8 to 15, counted from 0, of that block's id |
| 8 `expiration` | `expiration * 1000` |
| 11 `contract` | type 31, with `owner_address = 41 \|\| sender`, `contract_address = 41 \|\| target`, `data = calldata` |
| 14 `timestamp` | `timestamp`, milliseconds |
| 18 `fee_limit` | `feeLimit`, in sun |

SHA-256 of these bytes is both the transaction's id and what is signed ([tx.rs:32-34](https://github.com/sig-net/mpc/blob/bacdc5473790b499ef2ed9f7a217acfaa1e892a1/chain-signatures/tron-wire/src/tx.rs#L32-L34)), so the id is known before anyone signs. The signature is `r || s || v`, with `v` 27 or 28.

## Request format

What the requester stores and Sig Network reads ([Signet.compact:92-147](https://github.com/sig-net/midnight-integration/blob/9f7aae02a4d880b6d947bd551c96bf68fac9dbdb/packages/signet-midnight/src/Signet.compact#L92-L147), [Signet.compact:165-168](https://github.com/sig-net/midnight-integration/blob/9f7aae02a4d880b6d947bd551c96bf68fac9dbdb/packages/signet-midnight/src/Signet.compact#L165-L168), [686-688](https://github.com/sig-net/midnight-integration/blob/9f7aae02a4d880b6d947bd551c96bf68fac9dbdb/packages/signet-midnight/src/Signet.compact#L686-L688)):

| Field | Size | Value |
|---|---|---|
| `keyVersion` | 1 | 2 |
| `sender` | 32 | the requester |
| `path` | 32 | the order's path |
| `algo` | 1 | 0, ECDSA |
| `txParamType` | 1 | 0 Ethereum, 1 Tron |
| `txParams` | | the transaction's fields, with room for N words. Unused words are zero and enter nothing |
| `executionDest` | 64 | `"eip155:1"` for **every** Ethereum network, or `"tron:728126428"` for every Tron network, then zeros. The real Ethereum network is `chainId` in `txParams`; the real Tron network is named only by the reference block |
| `signatureDest` | 1 | 0 |
| `params` | 64 | zeros |
| `outputDeserializationSchema` | 32 | what the call returns: `[{"name":"ok","type":"uint256"}]`, exactly 32 characters, or zeros for "nothing" |
| `respondSerializationSchema` | 0 | |

**The declared return value** decides whether an attestation can ever be given. `uint256` accepts any 32 byte word ([lib.rs:106-138](https://github.com/sig-net/mpc/blob/bacdc5473790b499ef2ed9f7a217acfaa1e892a1/chain-signatures/midnight-respond-codec/src/lib.rs#L106-L138), [lib.rs:75-83](https://github.com/sig-net/mpc/blob/bacdc5473790b499ef2ed9f7a217acfaa1e892a1/chain-signatures/midnight-respond-codec/src/lib.rs#L75-L83)), so a call that returns one word is always attested, whatever the word says. A call that returns nothing is attested only if nothing was declared. For the same reason, a request to a contract that does not exist yet is never attested if a word was declared: such a call works and returns nothing.

**The request's id** is a Poseidon hash of the domain number 0 with `keyVersion`, `sender`, `path`, `algo`, `txParamType`, a digest of `txParams` and `executionDest` ([Signet.compact:220-235](https://github.com/sig-net/midnight-integration/blob/9f7aae02a4d880b6d947bd551c96bf68fac9dbdb/packages/signet-midnight/src/Signet.compact#L220-L235)). The digest covers every field of the external transaction ([Signet.compact:586-669](https://github.com/sig-net/midnight-integration/blob/9f7aae02a4d880b6d947bd551c96bf68fac9dbdb/packages/signet-midnight/src/Signet.compact#L586-L669), [Signet.compact:705-736](https://github.com/sig-net/midnight-integration/blob/9f7aae02a4d880b6d947bd551c96bf68fac9dbdb/packages/signet-midnight/src/Signet.compact#L705-L736)). It does **not** cover what the request declares as its return, so a request made again with another declaration has the same id.

**The notification** is one version byte, `01`, and 128 bytes: the requester's address, `01` for the depth, `00 00 00 00` for the place of `requests`, and zeros ([Signet.compact:284-306](https://github.com/sig-net/midnight-integration/blob/9f7aae02a4d880b6d947bd551c96bf68fac9dbdb/packages/signet-midnight/src/Signet.compact#L284-L306)).

## Signature format

Sig Network posts the signature first, and anyone can complete the external transaction with it. The Responder emits it as an event named `SignatureRespondedEvent` ([signet-responder.compact:27-41](https://github.com/sig-net/midnight-integration/blob/9f7aae02a4d880b6d947bd551c96bf68fac9dbdb/packages/signet-responder/src/signet-responder.compact#L27-L41)):

| Field | Size | |
|---|---|---|
| `requestId` | 32 | |
| `bigR.x`, `bigR.y` | 64 | the point R. `r` is `bigR.x` |
| `s` | 32 | big endian |
| `recoveryId` | 1 | 0 or 1 |

**Anyone can post one, so check it:** recover the sender from the hash that was to be signed and compare it with the sending address. Pass over any that does not fit.

- On Ethereum `yParity` is `recoveryId`. On Tron the last byte is `27 + recoveryId`.
- If `s` is above half of `n`, use `n - s` and change `recoveryId` from 0 to 1, or from 1 to 0. Ethereum refuses the high form. We have not established whether Sig Network ever posts one.
- **Keep every signature** until the step it was made for is complete. In mpc-custody it is needed if [an attestation is lost](mpc-custody/flows.md#attestation-late-or-lost). Otherwise it exists only in the Responder's past events.

**Posting a signature again** is a call to the same contract, open to anyone: `respond({ requestId, signature: { bigR: { x, y }, s, recoveryId } })`, in the order of bytes it was read in.

## Attestation format

Sig Network posts the attestation when the outcome is final. Anyone can post such an event ([signet-responder.compact:27-72](https://github.com/sig-net/midnight-integration/blob/9f7aae02a4d880b6d947bd551c96bf68fac9dbdb/packages/signet-responder/src/signet-responder.compact#L27-L72)), so only its signature counts.

| Field | Size | |
|---|---|---|
| `requestId` | 32 | |
| `blockHeight` | 8 | the external block that settled it |
| `outputKind` | 1 | 0 executed, 1 failed, 2 unviable |
| `serializedOutputLength` | 8 | |
| `outputHash` | 32 | |
| `digest` | 32 | Poseidon of the domain number 1 and the five fields above ([Signet.compact:410-418](https://github.com/sig-net/midnight-integration/blob/9f7aae02a4d880b6d947bd551c96bf68fac9dbdb/packages/signet-midnight/src/Signet.compact#L410-L418)) |
| `signature` | 97 | `bigR.x`, `bigR.y`, `s`, `recoveryId`, over `digest`, by the response key |

**Before it goes into a circuit, `bigR.x` and `s` must be reversed,** byte by byte: they are posted big endian and the circuit reads them little endian ([Signet.compact:420-465](https://github.com/sig-net/midnight-integration/blob/9f7aae02a4d880b6d947bd551c96bf68fac9dbdb/packages/signet-midnight/src/Signet.compact#L420-L465)). In the wrong order the check fails. It cannot pass by mistake.

### Reading signatures and attestations

Both events are Midnight's `Misc` events of the Responder contract: a name of 32 bytes, filled with zeros, and a payload of 256 bytes, which has the fields of the tables above in their order and then zeros. In the payload of an attestation `blockHeight` and `serializedOutputLength` are little endian ([signet-contract-events.ts](https://github.com/sig-net/midnight-integration/blob/9f7aae02a4d880b6d947bd551c96bf68fac9dbdb/packages/signet-midnight/src/signet-contract-events.ts)).

Sig Network's package reads them from an indexer (`signetEventSourceFromIndexer`, [signet-contract-events.ts](https://github.com/sig-net/midnight-integration/blob/9f7aae02a4d880b6d947bd551c96bf68fac9dbdb/packages/signet-midnight/src/signet-contract-events.ts)), finds those of one request (`SignetRequestResponseReader`, [signet-request-response-reader.ts](https://github.com/sig-net/midnight-integration/blob/9f7aae02a4d880b6d947bd551c96bf68fac9dbdb/packages/signet-midnight/src/signet-request-response-reader.ts)), and checks a signature against the request (`verifyEvmSignatureRespondedEvent`, `verifyTronSignatureRespondedEvent`, [signature-response-verification.ts](https://github.com/sig-net/midnight-integration/blob/9f7aae02a4d880b6d947bd551c96bf68fac9dbdb/packages/signet-midnight/src/signature-response-verification.ts)). Check an attestation with the package as well before making a proof, because a proof made with a false one is wasted.

### On-chain verification

The contract checks this signature and `outputKind`. It passes `serializedOutputLength` and `outputHash` through as posted and never needs the output itself, so the form in which a release of Sig Network's software writes the output does not matter.


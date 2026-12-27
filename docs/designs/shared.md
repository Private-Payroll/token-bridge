# What both designs share, to the byte

Both designs have the same **asker**, ask Sig Network in the same way, and check its answers in the same way. That is written here once. Each design's own `contracts.md` and `messages.md` hold what is theirs: [mpc-custody](mpc-custody/README.md#the-specification), [lockbox](lockbox/README.md#the-specification). What the two have in common in a wider sense, the goals, the trust and the risks, is in [architecture.md](../architecture.md).

The code that builds a request and works out addresses is in [experiments/shared](../../experiments/shared/), and both designs' contracts include it. Each design's asker is in its own folder of [experiments](../../experiments/README.md).

**Contracts**

- [How to read the tables](#how-to-read-the-tables) and [the diagrams](#how-to-read-the-diagrams)
- [The asker](#the-asker)
- [What becomes of a request](#what-becomes-of-a-request)
- [Shared types](#shared-types)
- [Choosing the outside transaction's fields](#choosing-the-outside-transactions-fields)
- [Two people at once](#two-people-at-once)
- [An outside address that an issuer has blocked](#an-outside-address-that-an-issuer-has-blocked)
- [A stranger floods the bridge](#a-stranger-floods-the-bridge)
- [Two rules that both keep](#two-rules-that-both-keep)
- [Two options left open](#two-options-left-open)

**Bytes**

- [How bytes are written here](#how-bytes-are-written-here)
- [Addresses and keys](#addresses-and-keys)
- [The kinds of token](#the-kinds-of-token)
- [The outside transaction](#the-outside-transaction)
- [A request](#a-request)
- [A signature](#a-signature)
- [An answer](#an-answer)

## How to read the tables

- **Checks are in the order they run.** A check that fails refuses the whole transaction, in every contract it calls, and nothing is written.
- **Everything a circuit takes ends up public** unless this page says otherwise. No circuit uses a witness, because a circuit that another contract calls may not use one ([compact-reference.mdx:820-827](https://github.com/LFDT-Minokawa/compact/blob/60d8bf03033698ffcad47d905f861fcfae639859/doc/compact-reference.mdx?plain=1#L820-L827), [contract.ts:545-556](https://github.com/LFDT-Minokawa/compact/blob/60d8bf03033698ffcad47d905f861fcfae639859/runtime/src/contract.ts#L545-L556)).
- **Words.** An *answer* is Sig Network's attestation (`RespondBidirectionalEventV1`), a *signature* its `SignatureRespondedEventV1`, and a *kind* of token is its token type, or color.
- **Anyone** means any Midnight wallet that can pay the transaction's fee.

## How to read the diagrams

| Name | Who |
|---|---|
| Person | whoever the money belongs to, with a Midnight wallet and an outside wallet or an exchange account |
| Anyone | the person, an application, or a stranger who helps. It needs a Midnight wallet for calls to the contracts, and coin of the outside network to send fee money |
| Asker, Token contract | the two contracts on Midnight |
| Signers | Sig Network's group. Notices reach it through its Signer contract, and its signatures and answers come back through its Responder contract, as public events |
| Ethereum, Tron | the outside network, with the bridge's addresses on it |
| Lockbox | the lockbox design's contract on the outside network. The arrows into it from *Anyone* are signed orders of the bridge, sent from one-time addresses |

- **What goes into each call,** written `(...)` here, is in the design's `contracts.md`. Whoever makes it also chooses the outside transaction's fields: on Ethereum the nonce and the fees, read from the address on Ethereum; on Tron the reference block, the expiry and the fee limit.
- A **call into the asker** also calls the token contract and the Signer. It is one Midnight transaction with three proofs, and all of it happens or none.
- **A bundle** hands several Ethereum transactions together to those who build blocks, to be included all or none ([glossary](../glossary.md)). None has been tried. Without one, send the fee money and the signed transaction right after each other.
- **"When final"** is a wait for the network named: the signers act on nothing else ([Midnight](https://github.com/sig-net/mpc/blob/bacdc5473790b499ef2ed9f7a217acfaa1e892a1/chain-signatures/chain-midnight/src/indexer.rs#L787), [Ethereum](https://github.com/sig-net/mpc/blob/bacdc5473790b499ef2ed9f7a217acfaa1e892a1/chain-signatures/chain-ethereum/src/finalized_head.rs#L224-L228), [Tron](https://github.com/sig-net/mpc/blob/bacdc5473790b499ef2ed9f7a217acfaa1e892a1/chain-signatures/chain-tron/src/client.rs#L98-L113)).
- **Fees on Midnight** are not known yet. The tables count transactions and proofs instead.

## The asker

The contract that people call when something has to be signed. It keeps the requests, has them signed, and nothing else. **Why it is a contract of its own,** and why it calls the token contract and not the other way round, are decisions [1](../adr/0001-two-contracts-on-midnight.md) and [2](../adr/0002-the-asker-calls-the-token-contract.md).

### Its state

| Index | Field | Type | Written by |
|---|---|---|---|
| 0 | `requests` | `Map<RequestId, SignBidirectionalEventV1<P, 32, 0>>`, where `P` is `EvmType2TxParams<N, 0, 0>` or `TronTriggerSmartContractTxParams<N>` | every asking circuit; `clear` removes |
| 1 | `asked` | a map from the same ids to when each was asked, in seconds. mpc-custody keeps [two more facts](mpc-custody/contracts.md#the-asker) there | the same |
| 2 | `tokenContract` | a contract reference, 32 bytes | `pair`, once |
| 3 | `paired` | `Boolean`, 1 byte | `pair`, once |

`N` is the number of words the design's longest call has: 3 in mpc-custody, 5 in the lockbox design.

`requests` must stay at index 0: the notification tells the signers to look there, and at any other index every request would be dropped without a word.

The signers ignore an asking contract whose state is above 7 MiB ([transport.rs:18-22](https://github.com/sig-net/mpc/blob/bacdc5473790b499ef2ed9f7a217acfaa1e892a1/chain-signatures/chain-midnight/src/rpc/transport.rs#L18-L22), [indexer.rs:434-441](https://github.com/sig-net/mpc/blob/bacdc5473790b499ef2ed9f7a217acfaa1e892a1/chain-signatures/chain-midnight/src/indexer.rs#L434-L441)). Measured with 400 requests:

| | mpc-custody, Ethereum | mpc-custody, Tron | lockbox, Ethereum | lockbox, Tron |
|---|---|---|---|---|
| bytes for each waiting request, with its time | about 460 | 512 | 543 | 564 |
| waiting requests that reach 7 MiB | about 15,800 | about 14,200 | about 13,400 | about 12,900 |

### Its constructor

It takes nothing. So everybody can work out its [first state](../architecture.md#checking-a-bridge-before-using-it).

### `pair`

| | |
|---|---|
| Who | anyone, once |
| Checks | 1. not paired yet: `already paired` |
| Writes | `tokenContract`, `paired` |
| Returns | nothing |

### The asking circuits

Each has the name of a circuit on the token contract and does the same thing: get an order, store it as a request, have it signed.

| | |
|---|---|
| Who | whoever may call the circuit of the same name on the token contract, which makes the real decision |
| 1 | paired: `not paired` |
| 2 | calls that circuit. Its refusals refuse this too |
| 3 | block time <= `now` <= block time + 600: `time is not now` |
| 4 | builds the request. mpc-custody has [bounds of its own](mpc-custody/contracts.md#the-bounds-on-the-callers-fields) here. On Tron, Sig Network's module refuses times and limits that do not fit Tron's signed 64-bit fields, or an end that is not after `made`: `Tron timestamp exceeds int64` and the like ([Signet.compact:767-779](https://github.com/sig-net/midnight-integration/blob/9f7aae02a4d880b6d947bd551c96bf68fac9dbdb/packages/signet-midnight/src/Signet.compact#L767-L779)) |
| Writes | `requests[id]`, `asked[id]` |
| Then | calls `signer.signBidirectional(id, notification)` |
| Returns | the request's id |
| Public | the whole request: path, contract, function, words, fees |

- **`now`** has to be at or after the block time when the transaction lands, and proving takes a while. Pass the present time plus about five minutes.
- **A secret needs `disclose`.** What a circuit hands to another contract counts as disclosed for Compact, so both contracts write `disclose(secret)`. The secret itself is not published: [decision 2](../adr/0002-the-asker-calls-the-token-contract.md) says who could learn it and what it gives.
- **The program that makes the transaction** needs the compiled token contract and Sig Network's compiled Signer as well as the asker, because the runtime compares each called circuit's verifier key with the one deployed.
- **The Signer is an argument.** Its address may change with a release of Sig Network's, and a fixed one could not follow. A false one signs nothing: the request is stored, and somebody asks again with the real one.
- **Asking twice** for the same thing stores the same id again and refreshes its time.
- **The asker must be the contract that calls the Signer.** The signers work out who did, and drop a request that names another ([indexer.rs:391-409](https://github.com/sig-net/mpc/blob/bacdc5473790b499ef2ed9f7a217acfaa1e892a1/chain-signatures/chain-midnight/src/indexer.rs#L391-L409), [emissions.rs:71-82](https://github.com/sig-net/mpc/blob/bacdc5473790b499ef2ed9f7a217acfaa1e892a1/chain-signatures/chain-midnight/src/emissions.rs#L71-L82)).

### `clear`

```compact
circuit clear(ids: Vector<4, RequestId>): [];
```

| | |
|---|---|
| Who | anyone |
| Checks | none that refuses |
| Writes | for each of the four ids: if it is stored and was asked at least 3,600 seconds ago, removes the request and what is kept with it. Any other id is passed over. If somebody else removes one of the four before this lands, the whole call is refused: see [two people at once](#two-people-at-once) |
| When exactly | `now` may be up to 600 seconds ahead, and asking again starts the hour again. So a request can stay longer than an hour, never less |
| Safe because | the signers read a request in the block it was announced in ([indexer.rs:411-416](https://github.com/sig-net/mpc/blob/bacdc5473790b499ef2ed9f7a217acfaa1e892a1/chain-signatures/chain-midnight/src/indexer.rs#L411-L416)), and no circuit reads one back |

**Somebody has to call it.** Applications should do so with every request they send. A bridge that nobody clears stops signing once it is full, and works again as soon as somebody clears.

## What becomes of a request

It is an entry in the asker.

```mermaid
stateDiagram-v2
    direction LR
    [*] --> Waiting: any asking circuit
    Waiting --> Waiting: asked again
    Waiting --> [*]: clear, after an hour
```

What the signers make of it is their affair and leaves no trace in the asker:

| What the signers do | When |
|---|---|
| nothing, ever | the asker's state is above 7 MiB in that block; the request is for another Ethereum network; its fields cannot be encoded |
| sign, and post the signature | once the announcement is final |
| answer `executed` or `failed` | the transaction is in a final block |
| answer `unviable` | Ethereum: another request of the same address took the nonce. Tron: the expiry passed, and every final block in which it could have landed was read without finding it ([expiry.rs:370-461](https://github.com/sig-net/mpc/blob/bacdc5473790b499ef2ed9f7a217acfaa1e892a1/chain-signatures/chain-tron/src/expiry.rs#L370-L461)) |
| keep it, unanswered | the transaction landed and its return could not be read; or a transaction they do not know took the nonce |

**Clearing does not cancel anything.** A signature that exists stays good, and an answer still counts.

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

// What the token contract hands to the asker: one call to one outside contract, from one address of the bridge.
// N is 3 in mpc-custody and 5 in the lockbox design.
struct Order<#N> {
  chainId: Uint<64>;             // Ethereum only; 0 on Tron
  path: Bytes<32>;               // which address of the bridge sends it
  target: Bytes<20>;             // the outside contract that is called: a token, or the lockbox
  selector: Bytes<4>;
  wordCount: Uint<16>;           // how many of the words are used
  words: Vector<N, Bytes<32>>;   // unused words are zero
  returnsValue: Boolean;         // what the request declares as its return
}

// What the caller chooses about the outside transaction. Ethereum:
struct Fees { nonce: Uint<64>; tip: Uint<128>; cap: Uint<128>; gas: Uint<64>; }
// Tron. `made` is in milliseconds and `ends` in seconds:
struct Fees { refBytes: Bytes<2>; refHash: Bytes<8>; made: Uint<64>; ends: Uint<64>; limit: Uint<64>; }
```

## Choosing the outside transaction's fields

| Field | What to pass |
|---|---|
| `nonce` | the sending address's next nonce, read on Ethereum. For a lane of mpc-custody, `laneMark` |
| `gas` | mpc-custody: [100,000](mpc-custody/contracts.md#the-bounds-on-the-callers-fields). Lockbox: [200,000](lockbox/contracts.md#what-each-step-costs-outside) |
| `tip`, `cap` | what Ethereum's wallets suggest at that moment. A `cap` of twice the present base fee, plus the tip, lasts through a busy spell |
| `refBytes`, `refHash` | from a recent final block |
| `made`, `ends` | the present time in milliseconds; the present time plus 3,600 seconds. Midnight has to be final and the signers have to sign inside that hour. How long both take has not been measured. Tron itself refuses an end more than 24 hours ahead ([Manager.java:850-863](https://github.com/tronprotocol/java-tron/blob/d0c6f76fc811345e82d0567b61f4528156345ab5/framework/src/main/java/org/tron/core/db/Manager.java#L850-L863)) |
| `limit` | the most TRX the call may burn, in sun. 30 TRX covers a USDT transfer at the prices in [mpc-custody's flows](mpc-custody/flows.md#coming-in-on-tron). The lockbox's calls have not been measured on Tron. Too little fails and burns it |

**Fee money.** Ethereum wants `gas * cap` to stand at the address before it lets the transaction in, and usually takes less. Send that, less what is there. The rest stays, and only a later request of the same address can use it.

**A new address on Tron** has to be activated before it can send. A plain transfer of TRX creates the account ([TransferActuator.java:48-58](https://github.com/tronprotocol/java-tron/blob/d0c6f76fc811345e82d0567b61f4528156345ab5/actuator/src/main/java/org/tron/core/actuator/TransferActuator.java#L48-L58)). We have not tried it.

## Two people at once

A transaction is proven against the state its prover saw, and whatever it read must still be so when it lands. **No circuit reads a value that everybody shares and somebody changes,** so two people who do different things do not stop each other. These can meet in both designs; each adds [its](mpc-custody/contracts.md#two-people-at-once) [own](lockbox/contracts.md#two-people-at-once):

| Two that do | What happens |
|---|---|
| the same circuit for the same thing | one lands, the other is refused, and the work is done |
| `clear` with an id in common | the second is refused whole. Whoever clears takes old ids at random, not the oldest four |
| `clear` an id that somebody is just asking for again | `clear` is refused, and is made again without it |

**One more thing can stop the second of two.** A transaction declares its gas against the state it was built on, and the first one changes that state. Sig Network measured on its own example vault that the second of two can then run out ([what two raced transactions do](https://github.com/sig-net/midnight-examples/blob/fe064a6d59a191c7265af1ca4aab357e2d0a4bc8/examples/erc20-vault/docs/contention-handling.md?plain=1#L352-L383)). We have not measured ours. Nothing is lost: it is built and sent again.

## An outside address that an issuer has blocked

By [Tether's published source](https://github.com/tethercoin/USDT/blob/master/TetherToken.sol), USDT on Ethereum looks only at whether the **sender** is blocked. A payment to an address that Tether has blocked works, and the money is out of reach there. An application asks the token `isBlackListed(destination)` before `withdraw`. By [Circle's published source](https://github.com/circlefin/stablecoin-evm/blob/master/contracts/v1/FiatTokenV1.sol), USDC refuses a blocked receiver, so the payment fails and nothing moves. We did not compare either source with the code in use, and USDT on Tron we have not read ([A4](../open-questions.md#for-anyone)). The same is true of any address that takes the money and has nobody behind it.

## A stranger floods the bridge

```mermaid
sequenceDiagram
    autonumber
    participant Z as Stranger
    participant A as Asker
    participant S as Signers
    participant X as Anyone
    loop until the asker is full
        Z->>A: a request with made-up fees
    end
    Note over A: above 7 MiB
    X->>A: a request
    A->>S: signBidirectional
    Note over S: reads the state,<br/>finds it too large,<br/>drops the request
    Note over X: one hour after each<br/>request
    X->>A: clear(four ids), again and again
    Note over A: small enough again
    X->>A: the same request again
    A->>S: signBidirectional
    S-->>X: signature
```

It takes as many requests within an hour as [the table](#its-state) says, about 13,000 to 16,000. **Everybody waits,** for as long as the stranger goes on paying for about 4 transactions with 3 proofs every second. **Midnight itself may not have room for that.** Its ledger starts with a limit of 200,000 bytes of transactions in a block ([structure.rs:1283-1296](https://github.com/midnightntwrk/midnight-ledger/blob/80cdb4c8ef8fd392e805aacd6c8c8e1e61e907cd/ledger/src/structure.rs#L1283-L1296)), and a smaller transaction of Passport's, with three calls, had 10,285 bytes ([Passport, costs measured](https://github.com/midnightntwrk/passport/blob/49e4173acfd71750f61d322b181ccaa89b56edb2/experiments/cross-contract-calls/FINDINGS.md?plain=1#L325-L345)). That gives about 19 in a block, or 11,700 in an hour with a block every six seconds, which is fewer than a flood needs, and nobody else would get anything into those blocks. This is an estimate, and the live limits may differ ([M6](../open-questions.md#for-midnight)). Waiting people ask again when there is room; a `sendOut` of mpc-custody needs a new ticket. Nothing is lost: what was signed can still land, answers can still be used, and the permanent records are in the other contract. Whoever clears pays for one transaction for every four requests.

## Two rules that both keep

### The asker can always become small enough to be read

Every entry in it can be removed by anyone about an hour after it was last asked ([exactly when](#clear)), and removing one never takes away a right, because no circuit reads a request back.
**Shown:** both runs, for `clear` and for `mint` after it.

### A called circuit uses no witness

Compact accepts such a circuit and the runtime refuses to run it ([compact-reference.mdx:820-827](https://github.com/LFDT-Minokawa/compact/blob/60d8bf03033698ffcad47d905f861fcfae639859/doc/compact-reference.mdx?plain=1#L820-L827)). So a circuit that splits bytes with a witness compiles and can never be called; [`bytes.compact`](../../experiments/shared/compact/bytes.compact) compares instead.
**Shown:** both runs: every called circuit is called by the asker, and no contract declares a witness.

## Two options left open

**Clearing while asking.** Each asking circuit could remove two old requests itself, for about 400 rows, so that a bridge in use never fills up by neglect. The cost: when somebody else removed one of them first, the person's own transaction is refused with it.

**A shorter wait before clearing.** With ten minutes and not an hour, a flood needs about 26 requests a second, not 4 ([N9](../open-questions.md#for-sig-network)).

## How bytes are written here

- `a || b` joins bytes. Text in quotes is its ASCII bytes, with no terminator.
- `hex(b)` is lower case hexadecimal text with no `0x`: two characters for each byte, leading and trailing zeros kept.
- `le64(n)` is a number as 8 bytes, little endian. `word(n)` is an Ethereum word: 32 bytes, big endian.
- `pad32("x")` is the text, then zero bytes up to 32.
- **All tokens are public** (unshielded): `mintUnshieldedToken` creates them and `receiveUnshielded` takes them in.
- **SHA-256** is what Compact's `persistentHash` computes for these inputs, so any library can check it. **Poseidon** stands for Compact's `transientHash` turned into 32 bytes: use `calculateRequestId` of Sig Network's package `@sig-net/midnight` 0.27.0, or take the id the asker's circuit returns, and do not write it yourself. Its last byte is always zero, because the result is a field element.

**A warning about Poseidon.** Compact says that `transientHash` may change between upgrades and should not be used for state that is kept ([the standard library](https://github.com/LFDT-Minokawa/compact/blob/60d8bf03033698ffcad47d905f861fcfae639859/doc/api/CompactStandardLibrary/exports.md?plain=1#L460-L464)). mpc-custody keeps request ids for ever, in `created` and `withdrawals`. The lockbox design keeps none for longer than the asker does, but in both the contract has to work out the same id as the signers. That cannot be avoided, because Sig Network chose the id and the answer names it. If the hash changed, wallets and signers would work out other ids than the deployed circuits, and the bridge would end as when [Midnight stops accepting old circuits](mpc-custody/flows.md#midnight-stops-accepting-old-circuits) ([M1](../open-questions.md#for-midnight)).

## Addresses and keys

For the asking contract's address `asker` (32 bytes) and a `path`, with Sig Network's root public key `Root`, `G` the generator of secp256k1 and `n` its order ([kdf.rs:122-155](https://github.com/sig-net/mpc/blob/bacdc5473790b499ef2ed9f7a217acfaa1e892a1/signet-crypto/src/kdf.rs#L122-L155), [kdf.rs:157-159](https://github.com/sig-net/mpc/blob/bacdc5473790b499ef2ed9f7a217acfaa1e892a1/signet-crypto/src/kdf.rs#L157-L159), [convert.rs:57-60](https://github.com/sig-net/mpc/blob/bacdc5473790b499ef2ed9f7a217acfaa1e892a1/chain-signatures/chain-midnight/src/convert.rs#L57-L60)):

```text
text    = "sig.network derivation:2:bidirectional:midnight:mainnet:" || hex(asker) || ":" || hex(path)     185 bytes
e       = Keccak-256(text), big endian
Key     = Root + e * G
address = last20(Keccak-256(x(Key) || y(Key)))
```

The key that signs the answers belongs to the contract alone, with no path:

```text
text      = "sig.network derivation:2:attestation:midnight:mainnet:" || hex(asker)                         118 bytes
AnswerKey = Root + Keccak-256(text) * G
```

- **In Compact** both are one line of the standard library, once the text is a struct of bytes: `ecAdd(root, ecMulGenerator(e))`, where `e` is `keccak256` of the text with its 32 bytes in reverse, cast to `Secp256k1Scalar`, because Compact reads numbers little endian: [derive.compact](../../experiments/shared/compact/derive.compact).
- `midnight:mainnet` is in the text on **every** Midnight network ([chain.rs:93-101](https://github.com/sig-net/mpc/blob/bacdc5473790b499ef2ed9f7a217acfaa1e892a1/signet-primitives/src/chain.rs#L93-L101)). Networks differ by their root key, which Sig Network publishes ([constants.ts:92-152](https://github.com/sig-net/midnight-integration/blob/9f7aae02a4d880b6d947bd551c96bf68fac9dbdb/packages/signet-midnight/src/constants.ts#L92-L152)).
- `2` is the key version, the only one accepted for requests like these ([kdf.rs:79-89](https://github.com/sig-net/mpc/blob/bacdc5473790b499ef2ed9f7a217acfaa1e892a1/signet-crypto/src/kdf.rs#L79-L89)).
- The same 20 bytes are the address on Ethereum and on Tron. Tron writes `41` in front, and shows it to people in base58 with a checksum.
- The circuits reduce `e` modulo `n`. The signers' code stops if `e` is not below `n`. The chance of that is about 1 in 2^128, so the difference does not matter.

**What such an address is.** An ordinary account with no code. It has a private key that nobody holds: Sig Network's signers can sign for it together, and do so only for a request the asker has announced ([convert.rs:34-41](https://github.com/sig-net/mpc/blob/bacdc5473790b499ef2ed9f7a217acfaa1e892a1/chain-signatures/chain-midnight/src/convert.rs#L34-L41)). **What an address of the bridge can do is therefore exactly what the two contracts can order.**

### Sig Network's keys and contracts

As published ([constants.ts:92-152](https://github.com/sig-net/midnight-integration/blob/9f7aae02a4d880b6d947bd551c96bf68fac9dbdb/packages/signet-midnight/src/constants.ts#L92-L152)). Compare them with the source, not with this page, before trusting them with money.

| Midnight network | |
|---|---|
| **mainnet** root key | `04c27e4cd21fd26e3a80b2b62335bbfb666dc6128543b8993879c1b5bc8e959533` `0d540f7769fa481e4b83374f7d1dea6261b36b19629e6b5dcfdd8cbfa073b3f6` |
| Signer | `05d93f08c4faca911c32a047538bc4da08854773e405107eaf3daff3636f8f9b` |
| Responder | `e3e3dc48ac9a8d220c729f67d9a375608dacf6152a35cff5d02eeb60be25eb1e` |
| **preprod** root key | `047dd8ecafa5d9c921485b6ac33476870e98c3378e395f3c8fae92ce4943d84328` `47f591ab25ca454effb522ec2eaf04b7e1c83ba65ae731ea98dd52eb7d458dd4` |
| Signer | `c423fca48329307ba00383e8c40cf1b3a83a7728a2b6721e863cfa16d25fb3ec` |
| Responder | `627ef19bb1db09b4261e31a4f87a6b299581c3d635c409bad9ac4547370ef4d5` |

A key here is `04 || x || y`.

## The kinds of token

A token's kind on Midnight is `SHA-256(pad32("midnight:derive_token") || domain || contract)`, where `contract` is the token contract's address ([standard-library.compact:118-120](https://github.com/LFDT-Minokawa/compact/blob/60d8bf03033698ffcad47d905f861fcfae639859/compiler/standard-library.compact#L118-L120)). Each design has its own domains.

The token has as many decimals as the outside token: 6 for USDC and USDT. One creation is at most 2^64 - 1 units.

## The outside transaction

The calldata is a selector and words, as in the Ethereum ABI, on both networks. An address in a word has 12 zero bytes in front, on Tron too, without the `41`.

### On Ethereum

An EIP-1559 transaction: `02 || rlp([chainId, nonce, tip, cap, gas, target, 0, calldata, []])`. The value is always 0 and the access list empty. Its Keccak-256 hash is signed. Anyone then sends `02 || rlp([..., yParity, r, s])`.

### On Tron

The `raw` part of a `TriggerSmartContract` transaction, in protobuf. Fields with the value zero are left out ([tx.rs:151-182](https://github.com/sig-net/mpc/blob/bacdc5473790b499ef2ed9f7a217acfaa1e892a1/chain-signatures/tron-wire/src/tx.rs#L151-L182), [Tron.proto:431-445](https://github.com/tronprotocol/java-tron/blob/d0c6f76fc811345e82d0567b61f4528156345ab5/protocol/src/main/protos/core/Tron.proto#L431-L445), [types.rs:14-24](https://github.com/sig-net/mpc/blob/bacdc5473790b499ef2ed9f7a217acfaa1e892a1/chain-signatures/tron-wire/src/types.rs#L14-L24)):

| Field | Value |
|---|---|
| 1 `ref_block_bytes` | `refBytes`: bytes 6 and 7, counted from 0, of a recent final block's number written as 8 bytes, big endian |
| 4 `ref_block_hash` | `refHash`: bytes 8 to 15, counted from 0, of that block's id |
| 8 `expiration` | `ends * 1000` |
| 11 `contract` | type 31, with `owner_address = 41 \|\| sender`, `contract_address = 41 \|\| target`, `data = calldata` |
| 14 `timestamp` | `made`, milliseconds |
| 18 `fee_limit` | `limit`, in sun |

SHA-256 of these bytes is both the transaction's id and what is signed ([tx.rs:32-34](https://github.com/sig-net/mpc/blob/bacdc5473790b499ef2ed9f7a217acfaa1e892a1/chain-signatures/tron-wire/src/tx.rs#L32-L34)), so the id is known before anybody signs. The signature is `r || s || v`, with `v` 27 or 28.

## A request

What the asker stores and the signers read ([Signet.compact:92-147](https://github.com/sig-net/midnight-integration/blob/9f7aae02a4d880b6d947bd551c96bf68fac9dbdb/packages/signet-midnight/src/Signet.compact#L92-L147), [Signet.compact:165-168](https://github.com/sig-net/midnight-integration/blob/9f7aae02a4d880b6d947bd551c96bf68fac9dbdb/packages/signet-midnight/src/Signet.compact#L165-L168), [686-688](https://github.com/sig-net/midnight-integration/blob/9f7aae02a4d880b6d947bd551c96bf68fac9dbdb/packages/signet-midnight/src/Signet.compact#L686-L688)):

| Field | Size | Value |
|---|---|---|
| `keyVersion` | 1 | 2 |
| `sender` | 32 | the asker |
| `path` | 32 | the order's |
| `algo` | 1 | 0, ECDSA |
| `txParamType` | 1 | 0 Ethereum, 1 Tron |
| `txParams` | | the transaction's fields, with room for N words. Unused words are zero and enter nothing |
| `executionDest` | 64 | `"eip155:1"` for **every** Ethereum network, or `"tron:728126428"` for every Tron network, then zeros. The real Ethereum network is `chainId` in `txParams`; the real Tron network is named only by the reference block |
| `signatureDest` | 1 | 0 |
| `params` | 64 | zeros |
| `outputDeserializationSchema` | 32 | what the call returns: `[{"name":"ok","type":"uint256"}]`, exactly 32 characters, or zeros for "nothing" |
| `respondSerializationSchema` | 0 | |

**What is declared as the return** decides whether an answer can ever be given. `uint256` accepts any 32 byte word ([lib.rs:106-138](https://github.com/sig-net/mpc/blob/bacdc5473790b499ef2ed9f7a217acfaa1e892a1/chain-signatures/midnight-respond-codec/src/lib.rs#L106-L138), [lib.rs:75-83](https://github.com/sig-net/mpc/blob/bacdc5473790b499ef2ed9f7a217acfaa1e892a1/chain-signatures/midnight-respond-codec/src/lib.rs#L75-L83)), so a call that returns one word is always answered, whatever the word says. A call that returned nothing is answered only if nothing was declared. That is also why a request to a contract that does not exist yet is never answered, if a word was declared: such a call works and returns nothing.

**The request's id** is a Poseidon hash of the domain number 0 with `keyVersion`, `sender`, `path`, `algo`, `txParamType`, a digest of `txParams` and `executionDest` ([Signet.compact:220-235](https://github.com/sig-net/midnight-integration/blob/9f7aae02a4d880b6d947bd551c96bf68fac9dbdb/packages/signet-midnight/src/Signet.compact#L220-L235)). The digest covers every field of the outside transaction ([Signet.compact:586-669](https://github.com/sig-net/midnight-integration/blob/9f7aae02a4d880b6d947bd551c96bf68fac9dbdb/packages/signet-midnight/src/Signet.compact#L586-L669), [Signet.compact:705-736](https://github.com/sig-net/midnight-integration/blob/9f7aae02a4d880b6d947bd551c96bf68fac9dbdb/packages/signet-midnight/src/Signet.compact#L705-L736)). It does **not** cover what the request declares as its return, so asking again with another declaration would be the same request.

**The notification** is one version byte, `01`, and 128 bytes: the asker's address, `01` for the depth, `00 00 00 00` for the place of `requests`, and zeros ([Signet.compact:284-306](https://github.com/sig-net/midnight-integration/blob/9f7aae02a4d880b6d947bd551c96bf68fac9dbdb/packages/signet-midnight/src/Signet.compact#L284-L306)).

## A signature

What the signers post first, for anyone to finish the outside transaction with. The Responder emits it as an event named `SignatureRespondedEvent` ([signet-responder.compact:27-41](https://github.com/sig-net/midnight-integration/blob/9f7aae02a4d880b6d947bd551c96bf68fac9dbdb/packages/signet-responder/src/signet-responder.compact#L27-L41)):

| Field | Size | |
|---|---|---|
| `requestId` | 32 | |
| `bigR.x`, `bigR.y` | 64 | the point R. `r` is `bigR.x` |
| `s` | 32 | big endian |
| `recoveryId` | 1 | 0 or 1 |

**Anyone can post one, so check it:** recover the sender from the hash that was to be signed and compare it with the sending address. Pass over any that does not fit.

- On Ethereum `yParity` is `recoveryId`. On Tron the last byte is `27 + recoveryId`.
- If `s` is above half of `n`, use `n - s` and change `recoveryId` from 0 to 1, or from 1 to 0. Ethereum refuses the high form. We have not established whether the signers ever post one.
- **Keep every signature** until the step it was for is done. In mpc-custody it is needed if [an answer is lost](mpc-custody/flows.md#an-answer-is-late-or-lost). It is otherwise only in the Responder's past events.

**Posting one again** is a call to the same contract, open to anyone: `respond({ requestId, signature: { bigR: { x, y }, s, recoveryId } })`, in the order of bytes it was read in.

## An answer

What the signers post when the outcome is final. Anyone can post such an event ([signet-responder.compact:27-72](https://github.com/sig-net/midnight-integration/blob/9f7aae02a4d880b6d947bd551c96bf68fac9dbdb/packages/signet-responder/src/signet-responder.compact#L27-L72)), so only its signature counts.

| Field | Size | |
|---|---|---|
| `requestId` | 32 | |
| `blockHeight` | 8 | the outside block that settled it |
| `outputKind` | 1 | 0 executed, 1 failed, 2 unviable |
| `serializedOutputLength` | 8 | |
| `outputHash` | 32 | |
| `digest` | 32 | Poseidon of the domain number 1 and the five fields above ([Signet.compact:410-418](https://github.com/sig-net/midnight-integration/blob/9f7aae02a4d880b6d947bd551c96bf68fac9dbdb/packages/signet-midnight/src/Signet.compact#L410-L418)) |
| `signature` | 97 | `bigR.x`, `bigR.y`, `s`, `recoveryId`, over `digest`, by the answer key |

**Before it goes into a circuit, `bigR.x` and `s` must be reversed,** byte by byte: they are posted big endian and the circuit reads them little endian ([Signet.compact:420-465](https://github.com/sig-net/midnight-integration/blob/9f7aae02a4d880b6d947bd551c96bf68fac9dbdb/packages/signet-midnight/src/Signet.compact#L420-L465)). In the wrong order the check fails, and never passes by mistake.

### Reading what the signers posted

Both events are Midnight's `Misc` events of the Responder contract: a name of 32 bytes, filled with zeros, and a payload of 256 bytes, which has the fields of the tables above in their order and then zeros. In the payload of an answer `blockHeight` and `serializedOutputLength` are little endian ([signet-contract-events.ts](https://github.com/sig-net/midnight-integration/blob/9f7aae02a4d880b6d947bd551c96bf68fac9dbdb/packages/signet-midnight/src/signet-contract-events.ts)).

Sig Network's package reads them from an indexer (`signetEventSourceFromIndexer`, [signet-contract-events.ts](https://github.com/sig-net/midnight-integration/blob/9f7aae02a4d880b6d947bd551c96bf68fac9dbdb/packages/signet-midnight/src/signet-contract-events.ts)), finds those of one request (`SignetRequestResponseReader`, [signet-request-response-reader.ts](https://github.com/sig-net/midnight-integration/blob/9f7aae02a4d880b6d947bd551c96bf68fac9dbdb/packages/signet-midnight/src/signet-request-response-reader.ts)), and checks a signature against the request (`verifyEvmSignatureRespondedEvent`, `verifyTronSignatureRespondedEvent`, [signature-response-verification.ts](https://github.com/sig-net/midnight-integration/blob/9f7aae02a4d880b6d947bd551c96bf68fac9dbdb/packages/signet-midnight/src/signature-response-verification.ts)). Check an answer with it as well before making a proof, since a false one only wastes the proof.

### What the contract does with it

The contract checks this signature and `outputKind`. It passes `serializedOutputLength` and `outputHash` through as posted and never asks for the output itself, so it does not matter in what form a release of the signers writes the output.


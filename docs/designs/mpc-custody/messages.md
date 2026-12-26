# mpc-custody: messages, byte by byte

Every path, key, address, id, hash and call the design uses, and [one worked example](#the-worked-example) for each network whose every number is printed by [the experiment](../../../experiments/mpc-custody-contracts/). The asking contract's own circuits are in [contracts.md](contracts.md).

## How bytes are written here

- **Words.** Sig Network calls an answer an *attestation*; a kind of token is its *token type* or color.
- `a || b` joins bytes. Text in quotes is its ASCII bytes, with no terminator.
- `hex(b)` is lower case hexadecimal text with no `0x`: two characters for each byte, leading and trailing zeros kept.
- `le64(n)` is a number as 8 bytes, little endian. `word(n)` is an Ethereum word: 32 bytes, big endian.
- `pad32("x")` is the text, then zero bytes up to 32.
- **Tokens and tickets are public** (unshielded): `mintUnshieldedToken` creates them and `receiveUnshielded` takes them in.
- **SHA-256** is what Compact's `persistentHash` computes for these inputs, so any library can check it. **Poseidon** stands for Compact's `transientHash` turned into 32 bytes: use `calculateRequestId` of Sig Network's package `@sig-net/midnight` 0.27.0, or take the id the asker's circuit returns, and do not write it yourself. Its last byte is always zero, because the result is a field element.

**A warning about Poseidon.** Compact says that `transientHash` may change between upgrades and should not be used for state that is kept ([the standard library](https://github.com/LFDT-Minokawa/compact/blob/60d8bf03033698ffcad47d905f861fcfae639859/doc/api/CompactStandardLibrary/exports.md?plain=1#L460-L464)). The request ids in `created` and `withdrawals` are such state. It cannot be avoided, because Sig Network chose the id and the answer names it. If the hash changed, wallets and signers would work out other ids than the deployed circuits, and the bridge would end as when [Midnight stops accepting old circuits](flows.md#midnight-stops-accepting-old-circuits) ([M1](../../open-questions.md#for-midnight)).

## Paths

A path is 32 bytes that name one address of the bridge. The first byte says what kind it is, so the three kinds can never meet.

| Path | Bytes |
|---|---|
| deposit | `01 \|\| first31(SHA-256("deposit:" \|\| to \|\| le64(index)))`, where `to` is the 32 byte Midnight address (the decoded `UserAddress`, not a public key) |
| main | `02 \|\| "vault" \|\| 26 zero bytes` |
| lane | `03 \|\| first31(commitment)`, where `commitment = SHA-256("lane:" \|\| secret)` and `secret` is 32 random bytes |

`index` is 0 unless a person asks for a second deposit address. An application that uses another must show it, because the address cannot be found again without it.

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

- `midnight:mainnet` is in the text on **every** Midnight network ([chain.rs:93-101](https://github.com/sig-net/mpc/blob/bacdc5473790b499ef2ed9f7a217acfaa1e892a1/signet-primitives/src/chain.rs#L93-L101)). Networks differ by their root key, which Sig Network publishes ([constants.ts:92-152](https://github.com/sig-net/midnight-integration/blob/9f7aae02a4d880b6d947bd551c96bf68fac9dbdb/packages/signet-midnight/src/constants.ts#L92-L152)).
- `2` is the key version, the only one accepted for requests like these ([kdf.rs:79-89](https://github.com/sig-net/mpc/blob/bacdc5473790b499ef2ed9f7a217acfaa1e892a1/signet-crypto/src/kdf.rs#L79-L89)).
- The same 20 bytes are the address on Ethereum and on Tron. Tron writes `41` in front, and shows it to people in base58 with a checksum.
- The circuits reduce `e` modulo `n`. The signers' code stops if `e` is not below `n`. The chance of that is about 1 in 2^128, so the difference does not matter.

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

A token's kind on Midnight is `SHA-256(pad32("midnight:derive_token") || domain || contract)`, where `contract` is the token contract's address ([standard-library.compact:118-120](https://github.com/LFDT-Minokawa/compact/blob/60d8bf03033698ffcad47d905f861fcfae639859/compiler/standard-library.compact#L118-L120)).

| Kind | `domain` |
|---|---|
| the token for an outside token | `"bridge:2" \|\| 4 zero bytes \|\| asset`, 32 bytes in all |
| a ticket | `SHA-256("ticket:" \|\| deposit path \|\| dest \|\| le64(until))` |

The token has as many decimals as the outside token: 6 for USDC and USDT. One creation is at most 2^64 - 1 units.

### Every tag in one place

What keeps one hash or path from ever being taken for another:

| Tag | Where | Hash |
|---|---|---|
| `01`, `02`, `03` | first byte of a deposit, main or lane path | none |
| `"deposit:"` | deposit path | SHA-256 |
| `"lane:"` | lane commitment | SHA-256 |
| `"ticket:"` | a ticket's domain | SHA-256 |
| `"bridge:2"` | first bytes of a token's domain. A ticket's domain is a hash, and would have to begin with these 8 bytes, 4 zeros and a listed address | none |
| 0 and 1 | Sig Network's: a request's id, an answer's digest | Poseidon |

## Calls on the outside network

The calldata is a selector and words, as in the Ethereum ABI, on both networks.

| Order | From | Selector | Words |
|---|---|---|---|
| `count` | deposit address | `a9059cbb` transfer | main address, amount |
| `sendOut` | deposit address | `a9059cbb` transfer | `dest`, amount |
| `openLane` | main address | `095ea7b3` approve | lane address, 32 bytes of `ff` |
| `withdraw`, `sendAgain`, `remind` | lane | `23b872dd` transferFrom | main address, `dest`, amount |

An address in a word has 12 zero bytes in front, on Tron too, without the `41`.

### On Ethereum

An EIP-1559 transaction: `02 || rlp([chainId, nonce, tip, cap, gas, asset, 0, calldata, []])`. The value is always 0 and the access list empty. Its Keccak-256 hash is signed. Anyone then sends `02 || rlp([..., yParity, r, s])`.

### On Tron

The `raw` part of a `TriggerSmartContract` transaction, in protobuf. Fields with the value zero are left out ([tx.rs:151-182](https://github.com/sig-net/mpc/blob/bacdc5473790b499ef2ed9f7a217acfaa1e892a1/chain-signatures/tron-wire/src/tx.rs#L151-L182), [Tron.proto:431-445](https://github.com/tronprotocol/java-tron/blob/d0c6f76fc811345e82d0567b61f4528156345ab5/protocol/src/main/protos/core/Tron.proto#L431-L445), [types.rs:14-24](https://github.com/sig-net/mpc/blob/bacdc5473790b499ef2ed9f7a217acfaa1e892a1/chain-signatures/tron-wire/src/types.rs#L14-L24)):

| Field | Value |
|---|---|
| 1 `ref_block_bytes` | `refBytes`: bytes 6 and 7 of a recent final block's number |
| 4 `ref_block_hash` | `refHash`: bytes 8 to 15 of that block's id |
| 8 `expiration` | `ends * 1000` |
| 11 `contract` | type 31, with `owner_address = 41 \|\| sender`, `contract_address = 41 \|\| asset`, `data = calldata` |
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
| `txParams` | | the transaction's fields, with room for 3 words. The unused word is zero and enters nothing |
| `executionDest` | 64 | `"eip155:1"` for **every** Ethereum network, or `"tron:728126428"` for every Tron network, then zeros. The real Ethereum network is `chainId` in `txParams`; the real Tron network is named only by the reference block |
| `signatureDest` | 1 | 0 |
| `params` | 64 | zeros |
| `outputDeserializationSchema` | 32 | what the call returns: `[{"name":"ok","type":"uint256"}]`, exactly 32 characters, or zeros for "nothing" |
| `respondSerializationSchema` | 0 | |

**Which return is declared.** `uint256` accepts any 32 byte word, so a token that returns a word can never return an unreadable one ([lib.rs:106-138](https://github.com/sig-net/mpc/blob/bacdc5473790b499ef2ed9f7a217acfaa1e892a1/chain-signatures/midnight-respond-codec/src/lib.rs#L106-L138), [lib.rs:75-83](https://github.com/sig-net/mpc/blob/bacdc5473790b499ef2ed9f7a217acfaa1e892a1/chain-signatures/midnight-respond-codec/src/lib.rs#L75-L83)):

| Token | Returns | Declared | Source |
|---|---|---|---|
| USDC, Ethereum | true | `uint256` | the ERC-20 standard. We have not linked the token's own code ([A4](../../open-questions.md#for-anyone)) |
| USDT, Ethereum | nothing | nothing | [Etherscan, verified source](https://etherscan.io/token/0xdac17f958d2ee523a2206206994597c13d831ec7#code) |
| USDT, Tron | false, although it worked | `uint256` | [Sig Network's Tron example](https://github.com/sig-net/midnight-examples/blob/fe064a6d59a191c7265af1ca4aab357e2d0a4bc8/examples/tron-vault/docs/deposit.md?plain=1#L54-L61): for `transfer`. We have not read the token's code |
| not listed, `sendOut` only | unknown | nothing | no answer is needed |

**Where a wrong declaration would hurt.** Only `mint` needs an answer to a transfer that worked, and that is always a `transfer`. An approval needs no answer. A payment by `transferFrom` that worked and is never answered leaves a record that `finish` cannot remove, and costs nobody anything; one that failed is answered whatever is declared.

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
- If `s` is above half of `n`, use `n - s` and turn `recoveryId` over. Ethereum refuses the high form. We have not established whether the signers ever post one.
- **Keep every signature until `mint` or `finish`.** It is needed if [an answer is lost](flows.md#an-answer-is-late-or-lost), and is otherwise only in the Responder's past events.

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

The contract checks this signature and `outputKind`. It passes `serializedOutputLength` and `outputHash` through as posted and never asks for the output itself, so it does not matter in what form a release of the signers writes the output.

## The worked example

Made with Sig Network's published test key ([epsilon-derivation.test.ts:27-107](https://github.com/sig-net/midnight-integration/blob/9f7aae02a4d880b6d947bd551c96bf68fac9dbdb/packages/signet-midnight/tests/epsilon-derivation.test.ts#L27-L107)), whose secret everybody knows. **Never send anything to these addresses.** The whole of it, for both networks, is in [vectors/](../../../experiments/mpc-custody-contracts/vectors/).

| What is given | |
|---|---|
| root public key, `x \|\| y` | `4f355bdcb7cc0af728ef3cceb9615d90684bb5b2ca5f859ab0f0b704075871aa` `385b6b1b8ead809ca67454d9683fcf2ba03456d6fe2c4abe2b07f0fbdbb2f1c1` |
| asker | `abf32e141d471192a834779b0a8960aa05a7f94534564f477420eef80f588c48` |
| token contract | `5b` 32 times |
| person, index | `33` 32 times, 0 |
| outside address | `d8da6bf26964af9d7eed9e03e53415d37aa96045` |
| lane secret | `5e` 32 times |
| token | USDT: `dac17f958d2ee523a2206206994597c13d831ec7` on Ethereum, `a614f803b6fd780986a42c78ec9c7f77e6ded13c` on Tron |

| What follows, on both networks | |
|---|---|
| answer key, `x \|\| y` | `a54b896fdab847390fa4fa6f30cd1a55d3913e60fa7e904e85efc21296e150c8` `7d586a3697da37a18ff8a0b0acd793eb852d48f5d0faa5d2c9842f8365e6cfd1`. Sig Network's own test file has the same value |
| main path | `027661756c740000000000000000000000000000000000000000000000000000` |
| main address | `7f01ee5db6c91166399d751964e9a9721aca4fa3` |
| deposit path | `01c9b0d4d44a07f94bcdbf37d7e305e05500edf48812bdfa05543b4004c9fec2` |
| `e` for it | `970960e5feb0c21eae00ef1919030163a79ffb74f17ea653fa1d1bdad59da895` |
| deposit address | `98a82f31c2751ce718ff4db8917f98026e645ba2` |
| lane commitment | `b6c6f79984fa84e624d9c1b9284d0a524e57d3b977a39fa0f1b249758f321886` |
| lane path | `03b6c6f79984fa84e624d9c1b9284d0a524e57d3b977a39fa0f1b249758f3218` |
| lane address | `a6110140fc2ed75aebfee91b22ebac5b5170d3e1` |

### 25 USDT in, on Ethereum

With `nonce` 0, `tip` 1 gwei, `cap` 20 gwei, `gas` 100,000 and chain id 1:

```text
calldata        a9059cbb
                0000000000000000000000007f01ee5db6c91166399d751964e9a9721aca4fa3
                00000000000000000000000000000000000000000000000000000000017d7840
unsigned        02f86e0180843b9aca008504a817c800830186a094dac17f958d2ee523a2206206994597c13d831ec780b844
                a9059cbb0000000000000000000000007f01ee5db6c91166399d751964e9a9721aca4fa3
                00000000000000000000000000000000000000000000000000000000017d7840c0
signing hash    aab9b043d0d4e7a735b3287066ac115b56cec1047a6087f145e9dac40da83e8a
request id      84dab56749cfd8f9e9432e8d3f7c5c4bcd115295e5722715dc0bfe6ab1bc2000

answer          executed, block 21000000, output length 0
output hash     457658ccd1c76524eb79c8b2b32db01dadf14adf6c74e27d870b31a941bce600
digest          cc522f14d1f1ac04f476c3b82a4ed36a2aadb75da60b9d43f143a694af943c00
token domain    6272696467653a3200000000dac17f958d2ee523a2206206994597c13d831ec7
token kind      84d3065572080745b039ff619815177d18330c6a3d375583e98b6f1371e2e6d3
```

### 10 USDT out, on Ethereum

With the same fees and the lane's number 0:

```text
calldata        23b872dd
                0000000000000000000000007f01ee5db6c91166399d751964e9a9721aca4fa3
                000000000000000000000000d8da6bf26964af9d7eed9e03e53415d37aa96045
                0000000000000000000000000000000000000000000000000000000000989680
signing hash    6c60fe03500b84d86b565b2866af6cc938207f9fb72856896e79a786c23c6c12
request id      3c696b57761f50ccbde1c2756634762360a2e6317406e971f90d2b1f8dc12100
```

Its unsigned bytes, and the whole signed transaction of both, are in the files named above.

### The answer's signature, before and after

For the 25 USDT, as the signers would post it and as `mint` takes it:

```text
posted    r     6939a49da2065cb6eb4f8b254252d569bdbeca042e74fffeb6a2a85bb631f540
          s     2a013879d277a85b1c6c1b461cb0959cb688672cc9024031ef8f4ac05649d6bb
in mint   r     40f531b65ba8a2b6feff742e04cabebd69d55242258b4febb65c06a29da43969
          s     bbd64956c04a8fef314002c92c6788b69c95b01c461b6c1c5ba877d27938012a
```

### 25 USDT in, on Tron

With `refBytes` `1a2b`, `refHash` `0102030405060708`, `made` 1800000000000, `ends` 1800003600 and `limit` 30,000,000 sun:

```text
raw             0a021a2b 22080102030405060708 4080fdccc4b134
                5aae01081f12a9010a31747970652e676f6f676c65617069732e636f6d2f
                70726f746f636f6c2e54726967676572536d617274436f6e7472616374
                12740a154198a82f31c2751ce718ff4db8917f98026e645ba2
                121541a614f803b6fd780986a42c78ec9c7f77e6ded13c
                2244a9059cbb0000000000000000000000007f01ee5db6c91166399d751964e9a9721aca4fa3
                00000000000000000000000000000000000000000000000000000000017d7840
                7080a0f1c2b134 90018087a70e
transaction id  c3264aa5aa2e4fe428f57a06867a7e7e9b9c7d588748e9b6651459e283a78d79
request id      8c1a342be87c81ba736ea1559a33121838dee2236dd0d3ef0ab4b6b9b989f100
answer          executed, block 21000000, output 32 zero bytes
digest          ca87a96504b1cdee7ff7a12df8be5e2688197cc178ce3b72ce5764069b8fd300
token kind      97e6707c59fa77c9f04ba60b37d475b398a0785061ca1c122fd9b1c03ceb8766
```

### 10 USDT out, on Tron

With the same fields:

```text
transaction id  4f456cdf6c3001ea16d646bd85080745edbd2a15bc68379c6e4a25722952b6e0
request id      81967f211a61c42dc9d4530ef99ae568d431569c51950c84198d14ead143df00
```

### A ticket

For the same person, to the same outside address, until 1800000600: domain `36c758d7ab570fbea556119b9d4c437fae187fdf2a3b2aa4b89cbe6e7d70b904`.

## What is not shown here

The real Signer, a real signature by several signers together, and a transaction accepted by Ethereum or Tron. The Ethereum transactions were built and signed locally, and an independent library read the right sender back from them. Nothing checked the Tron bytes against a Tron node.

# mpc-custody: messages, byte by byte

The paths, kinds and calls of this design, and [one worked example](#the-worked-example) for each network whose every number is printed by [the experiment](../../../experiments/mpc-custody-contracts/).

How bytes are written, how keys and addresses are derived, and the form of a transaction, a request, a signature and an answer are the same in both designs: [shared.md](../shared.md#how-bytes-are-written-here).

## Paths

A path is 32 bytes that name one address of the bridge. The first byte says what kind it is, so the three kinds can never meet.

| Path | Bytes |
|---|---|
| deposit | `01 \|\| first31(SHA-256("deposit:" \|\| to \|\| le64(index)))`, where `to` is the 32 byte Midnight address (the decoded `UserAddress`, not a public key) |
| main | `02 \|\| "vault" \|\| 26 zero bytes` |
| lane | `03 \|\| first31(commitment)`, where `commitment = SHA-256("lane:" \|\| secret)` and `secret` is 32 random bytes |

`index` is 0 unless a person asks for a second deposit address. An application that uses another must show it, because the address cannot be found again without it.

## The kinds of token

The formula is [shared](../shared.md#the-kinds-of-token). The domains are:

| Kind | `domain` |
|---|---|
| the token for an outside token | `"bridge:2" \|\| 4 zero bytes \|\| asset`, 32 bytes in all |
| a ticket | `SHA-256("ticket:" \|\| deposit path \|\| dest \|\| le64(until))` |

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

| Order | From | Selector | Words |
|---|---|---|---|
| `count` | deposit address | `a9059cbb` transfer | main address, amount |
| `sendOut` | deposit address | `a9059cbb` transfer | `dest`, amount |
| `openLane` | main address | `095ea7b3` approve | lane address, 32 bytes of `ff` |
| `withdraw`, `sendAgain`, `remind` | lane | `23b872dd` transferFrom | main address, `dest`, amount |

### What is declared as the return

Each listed token has to be listed with [the right one](../shared.md#a-request):

| Token | Returns | Declared | Source |
|---|---|---|---|
| USDC, Ethereum | true | `uint256` | [Circle's published source](https://github.com/circlefin/stablecoin-evm/blob/master/contracts/v1/FiatTokenV1.sol), its first version. Not compared with the code in use ([A4](../../open-questions.md#for-anyone)) |
| USDT, Ethereum | nothing | nothing | [Etherscan, verified source](https://etherscan.io/token/0xdac17f958d2ee523a2206206994597c13d831ec7#code) |
| USDT, Tron | false, although it worked | `uint256` | [Sig Network's Tron example](https://github.com/sig-net/midnight-examples/blob/fe064a6d59a191c7265af1ca4aab357e2d0a4bc8/examples/tron-vault/docs/deposit.md?plain=1#L54-L61): for `transfer`. We have not read the token's code |
| not listed, `sendOut` only | unknown | nothing | no answer is needed |

**Where a wrong declaration would hurt.** Only `mint` needs an answer to a transfer that worked, and that is always a `transfer`. An approval needs no answer. A payment by `transferFrom` that worked and is never answered leaves a record that `finish` cannot remove, and costs nobody anything; one that failed is answered whatever is declared.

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

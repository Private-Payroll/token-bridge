# mpc-custody: message formats

The paths, token types and calls of this design, and [one worked example](#worked-example) for each network whose every number is printed by [the experiment](../../../experiments/mpc-custody-contracts/).

How bytes are written, how keys and addresses are derived, and the form of a transaction, a request, a signature and an attestation are the same in both designs: [shared.md](../shared.md#byte-conventions).

## Paths

A path is 32 bytes that name one address of the bridge. The first byte says what the address is for, so two uses can never share an address.

| Path | Bytes |
|---|---|
| deposit | `01 \|\| first31(SHA-256("deposit:" \|\| to \|\| le64(index)))`, where `to` is the 32 byte Midnight address (the decoded `UserAddress`, not a public key) |
| main | `02 \|\| "main" \|\| 27 zero bytes` |
| payout address | `03 \|\| first31(commitment)`, where `commitment = SHA-256("payout:" \|\| secret)` and `secret` is 32 random bytes |

`index` is 0 unless a user asks for a second deposit address. An application that uses another must show it, because the address cannot be found again without it.

## Token types

The formula is [shared](../shared.md#token-types). The domains are:

| Token type | `domain` |
|---|---|
| the bridged token for an external token | `"bridge:2" \|\| 4 zero bytes \|\| token`, 32 bytes in all |
| a ticket | `SHA-256("ticket:" \|\| deposit path \|\| destination \|\| le64(deadline))` |

### Domain tags

What keeps one hash or path from ever being taken for another:

| Tag | Where | Hash |
|---|---|---|
| `01`, `02`, `03` | first byte of a deposit, main or payout address path | none |
| `"deposit:"` | deposit path | SHA-256 |
| `"payout:"` | payout address commitment | SHA-256 |
| `"ticket:"` | a ticket's domain | SHA-256 |
| `"bridge:2"` | first bytes of a token's domain. A ticket's domain is a hash, and would have to begin with these 8 bytes, 4 zeros and a supported token's address | none |
| 0 and 1 | Sig Network's: a request's id, an attestation's digest | Poseidon |

## External chain calls

| Order | From | Selector | Words |
|---|---|---|---|
| `requestCredit` | deposit address | `a9059cbb` transfer | main address, amount |
| `reclaimDeposit` | deposit address | `a9059cbb` transfer | `destination`, amount |
| `openPayoutAddress` | main address | `095ea7b3` approve | payout address, 32 bytes of `ff` |
| `withdraw`, `resubmitWithdrawal` | payout address | `23b872dd` transferFrom | main address, `destination`, amount |

### Declared return values

Each supported token has to be configured with [the right one](../shared.md#request-format):

| Token | Returns | Declared | Source |
|---|---|---|---|
| USDC, Ethereum | true | `uint256` | [Circle's published source](https://github.com/circlefin/stablecoin-evm/blob/master/contracts/v1/FiatTokenV1.sol), its first version. Not compared with the code in use ([A4](../../open-questions.md#for-anyone)) |
| USDT, Ethereum | nothing | nothing | [Etherscan, verified source](https://etherscan.io/token/0xdac17f958d2ee523a2206206994597c13d831ec7#code) |
| USDT, Tron | false, although it worked | `uint256` | [Sig Network's Tron example](https://github.com/sig-net/midnight-examples/blob/fe064a6d59a191c7265af1ca4aab357e2d0a4bc8/examples/tron-vault/docs/deposit.md?plain=1#L54-L61): for `transfer`. We have not read the token's code |
| unsupported, `reclaimDeposit` only | unknown | nothing | no attestation is needed |

**Where a wrong declaration would hurt.** Only `mint` needs an attestation for a transfer that succeeded, and that is always a `transfer`. An approval needs no attestation. A payment by `transferFrom` that succeeded and is never attested leaves a record that `settleWithdrawal` cannot remove, and costs no one anything; one that failed is attested whatever is declared.

## Worked example

Made with Sig Network's published test key ([epsilon-derivation.test.ts:27-107](https://github.com/sig-net/midnight-integration/blob/9f7aae02a4d880b6d947bd551c96bf68fac9dbdb/packages/signet-midnight/tests/epsilon-derivation.test.ts#L27-L107)), whose secret everybody knows. **Never send anything to these addresses.** The whole of it, for both networks, is in [vectors/](../../../experiments/mpc-custody-contracts/vectors/).

| What is given | |
|---|---|
| root public key, `x \|\| y` | `4f355bdcb7cc0af728ef3cceb9615d90684bb5b2ca5f859ab0f0b704075871aa` `385b6b1b8ead809ca67454d9683fcf2ba03456d6fe2c4abe2b07f0fbdbb2f1c1` |
| requester | `abf32e141d471192a834779b0a8960aa05a7f94534564f477420eef80f588c48` |
| token contract | `5b` 32 times |
| user, index | `33` 32 times, 0 |
| destination address | `d8da6bf26964af9d7eed9e03e53415d37aa96045` |
| payout address secret | `5e` 32 times |
| token | USDT: `dac17f958d2ee523a2206206994597c13d831ec7` on Ethereum, `a614f803b6fd780986a42c78ec9c7f77e6ded13c` on Tron |

| What follows, on both networks | |
|---|---|
| response key, `x \|\| y` | `a54b896fdab847390fa4fa6f30cd1a55d3913e60fa7e904e85efc21296e150c8` `7d586a3697da37a18ff8a0b0acd793eb852d48f5d0faa5d2c9842f8365e6cfd1`. Sig Network's own test file has the same value |
| main path | `026d61696e000000000000000000000000000000000000000000000000000000` |
| main address | `e67d6449662f5ab91aa49283eee49f1fb3d97fbe` |
| deposit path | `01c9b0d4d44a07f94bcdbf37d7e305e05500edf48812bdfa05543b4004c9fec2` |
| `e` for it | `970960e5feb0c21eae00ef1919030163a79ffb74f17ea653fa1d1bdad59da895` |
| deposit address | `98a82f31c2751ce718ff4db8917f98026e645ba2` |
| payout address commitment | `b181b4afa128c61f321e525f95667864530cbf9e72019b8fba6f75fcf4510e23` |
| payout address path | `03b181b4afa128c61f321e525f95667864530cbf9e72019b8fba6f75fcf4510e` |
| payout address | `204b17b5dc9da36352a9323e91f06d38caf42d75` |

### Deposit of 25 USDT on Ethereum

With `nonce` 0, `maxPriorityFeePerGas` 1 gwei, `maxFeePerGas` 20 gwei, `gasLimit` 100,000 and chain id 1:

```text
calldata        a9059cbb
                000000000000000000000000e67d6449662f5ab91aa49283eee49f1fb3d97fbe
                00000000000000000000000000000000000000000000000000000000017d7840
unsigned        02f86e0180843b9aca008504a817c800830186a094dac17f958d2ee523a2206206994597c13d831ec780b844
                a9059cbb000000000000000000000000e67d6449662f5ab91aa49283eee49f1fb3d97fbe
                00000000000000000000000000000000000000000000000000000000017d7840c0
signing hash    7b1c0eda322e12de55baa19f3db8db177d9076f78913929b7e2bb81755d13505
request id      68d78fe3669cafd5bb6d4660e6926df50309b93be14c3a0e0489b4848768e900

attestation     executed, block 21000000, output length 0
output hash     457658ccd1c76524eb79c8b2b32db01dadf14adf6c74e27d870b31a941bce600
digest          18d284bfa3a9cfae987c4ce059be64800e8d35c9d2b26b28641f3a2c2863c200
token domain    6272696467653a3200000000dac17f958d2ee523a2206206994597c13d831ec7
token type      84d3065572080745b039ff619815177d18330c6a3d375583e98b6f1371e2e6d3
```

### Withdrawal of 10 USDT on Ethereum

With the same fees and the payout address's nonce 0:

```text
calldata        23b872dd
                000000000000000000000000e67d6449662f5ab91aa49283eee49f1fb3d97fbe
                000000000000000000000000d8da6bf26964af9d7eed9e03e53415d37aa96045
                0000000000000000000000000000000000000000000000000000000000989680
signing hash    8dc101862496cff061242db4ac37b5a86ae65d3573461691edd1e86ba23cb3e2
request id      e4977a74aa16bea9a70ff1c9d0112b682c273406e1a8c3fd4f92917b04af7500
```

Its unsigned bytes, and the whole signed transaction of both, are in the files named above.

### Attestation signature byte order

For the 25 USDT, as Sig Network would post it and as `mint` takes it:

```text
posted    r     9356df5b854d6298b5d5b7f49922f9e079faac715f04f3e29b4d596f182df8f5
          s     1abc2f41c05e51b981d7f54405fdd1c3d9fea52cc0ba5976667579cd67bcd7a9
in mint   r     f5f82d186f594d9be2f3045f71acfa79e0f92299f4b7d5b598624d855bdf5693
          s     a9d7bc67cd7975667659bac02ca5fed9c3d1fd0544f5d781b9515ec0412fbc1a
```

### Deposit of 25 USDT on Tron

With `refBlockBytes` `1a2b`, `refBlockHash` `0102030405060708`, `timestamp` 1800000000000, `expiration` 1800003600 and `feeLimit` 30,000,000 sun:

```text
raw             0a021a2b 22080102030405060708 4080fdccc4b134
                5aae01081f12a9010a31747970652e676f6f676c65617069732e636f6d2f
                70726f746f636f6c2e54726967676572536d617274436f6e7472616374
                12740a154198a82f31c2751ce718ff4db8917f98026e645ba2
                121541a614f803b6fd780986a42c78ec9c7f77e6ded13c
                2244a9059cbb000000000000000000000000e67d6449662f5ab91aa49283eee49f1fb3d97fbe
                00000000000000000000000000000000000000000000000000000000017d7840
                7080a0f1c2b134 90018087a70e
transaction id  2176d088aa9a8766588e67255beb1e6c28b93cc8952ace64ec0322c5c6b50fcf
request id      c2117f027a65efeed06d57dc4747e3809b6356d5058d7fd39c310f2d3a3a1900
attestation     executed, block 21000000, output 32 zero bytes
digest          8c112647ae6ceb90e28a17f8b40ef959d523a1b6ce27a34082bbcfbcbc57f100
token type      97e6707c59fa77c9f04ba60b37d475b398a0785061ca1c122fd9b1c03ceb8766
```

### Withdrawal of 10 USDT on Tron

With the same fields:

```text
transaction id  18fa0504d77338e961dc2752a346195478fae92d576c4ab60a05cd241fad7d0b
request id      1c263d90f7015b05e1bcd9e2a1b4a0da8d383ac87c2fedb5d2233ce1bbbc3800
```

### A ticket

For the same user, to the same destination address, with deadline 1800000600: domain `36c758d7ab570fbea556119b9d4c437fae187fdf2a3b2aa4b89cbe6e7d70b904`.

## Not verified

The real Signer, a real signature by several nodes together, and a transaction accepted by Ethereum or Tron. The Ethereum transactions were built and signed locally, and an independent library read the right sender back from them. Nothing checked the Tron bytes against a Tron node.

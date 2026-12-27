# lockbox: message formats

The paths, ids, token types and calls of this design, and [one worked example](#worked-example) for each external chain whose every number is printed by [the experiment](../../../experiments/lockbox-contracts/).

How bytes are written, how keys and addresses are derived, and the form of a transaction, a request, a signature and an attestation are the same in both designs: [shared.md](../shared.md#byte-conventions).

## Paths

A path is 32 bytes that name one address of the bridge. Every address here is a one-time address, made from a secret of 32 random bytes:

```text
commitment = SHA-256("one-time:" || secret)        of 41 bytes. In Compact: persistentHash<[Bytes<9>, Bytes<32>]>(["one-time:", secret])
```

| Path | Bytes | Its address may order |
|---|---|---|
| credit path | `01 \|\| first31(commitment)` | `credit` |
| pay path | `02 \|\| first31(commitment)` | `pay` |

**A withdrawal's id** is the pay path of the secret it was made with. When someone resubmits the payment, the id stays, and the path is that of the helper's own secret.

One secret for each deposit and each withdrawal. A second withdrawal with a used secret is rejected. A second deposit with a used secret works, and shares the first one's address, its gas funds and, on Ethereum, its nonces.

**What a secret protects** is the gas funds at its address, and who may have a deposit credited the first time. Whoever learns it can waste the gas funds, and can have the deposit credited, which its owner wanted anyway. It gives no one a right to any token. **If it is lost,** a deposit that is not credited can still be refunded with `refund`, and a withdrawal proceeds without it.

## Token types

The formula is [shared](../shared.md#token-types). The domains are:

| Token type | `domain` |
|---|---|
| the bridged token for a token on the external chain | `"bridge:1" \|\| 4 zero bytes \|\| token`, 32 bytes in all |
| a ticket | `SHA-256("change:" \|\| id)` |

### Domain tags

| Tag | Where | Hash |
|---|---|---|
| `01`, `02` | first byte of a credit path and of a pay path. A withdrawal's id begins with `02` | none |
| `"one-time:"` | commitment | SHA-256 |
| `"change:"` | a ticket's domain | SHA-256 |
| `"bridge:1"` | first bytes of a token's domain. A ticket's domain is a hash, and would have to begin with these 8 bytes, 4 zeros and a token's address | none |
| 0 and 1 | Sig Network's: a request's id, an attestation's digest | Poseidon |

## Calls to the lockbox

The user's own calls, from the external wallet:

| Call | Selector | Arguments |
|---|---|---|
| `approve(address,uint256)`, on the token | `095ea7b3` | the lockbox, the amount |
| `deposit(address,uint256,bytes32,bytes32)` | `7dcc9f07` | token, amount, Midnight address, credit path. The gas funds are sent along as ETH or TRX |
| `refund(uint64,address)` | `d6a17e50` | deposit id, destination address |

The bridge's orders, from a one-time address:

| Order | From | Selector | Words |
|---|---|---|---|
| `requestCredit` | credit address | `9672d1c4` credit(address,uint64,bytes32,uint64,uint64) | token, amount, Midnight address, deposit id, `deadline` |
| `withdraw`, `resubmitWithdrawal` | pay address | `aa9bcf81` pay(address,uint64,address,bytes32,bytes32) | token, amount, `destination`, id, path |

The Midnight address is the 32 bytes of the decoded `UserAddress`, not a public key.

**The declared return** of both is one `uint256` ([which always fits](../shared.md#request-format)), and both return true, the word 1.

## Worked example

Made with Sig Network's published test key ([epsilon-derivation.test.ts:27-107](https://github.com/sig-net/midnight-integration/blob/9f7aae02a4d880b6d947bd551c96bf68fac9dbdb/packages/signet-midnight/tests/epsilon-derivation.test.ts#L27-L107)), whose secret everybody knows. **Never send anything to these addresses.** The whole of it, for both chains, is in [vectors/](../../../experiments/lockbox-contracts/vectors/).

| What is given | |
|---|---|
| root public key, `x \|\| y` | `4f355bdcb7cc0af728ef3cceb9615d90684bb5b2ca5f859ab0f0b704075871aa` `385b6b1b8ead809ca67454d9683fcf2ba03456d6fe2c4abe2b07f0fbdbb2f1c1`. `rootV` is 28 |
| requester | `abf32e141d471192a834779b0a8960aa05a7f94534564f477420eef80f588c48` |
| token contract | `5b` 32 times |
| user | `33` 32 times |
| destination address | `d8da6bf26964af9d7eed9e03e53415d37aa96045` |
| lockbox | `89eb5891179fb8c2dbd1bb2d7167306aab3a7cd3`, where the local EVM deployed it |
| the deposit's secret | `5e` 32 times |
| the withdrawal's secret | `5f` 32 times |
| the helper's secret | `60` 32 times |
| the deposit id | 1: it is the lockbox's second deposit |
| `deadline` | 1800003600, on both chains |
| token | USDT: `dac17f958d2ee523a2206206994597c13d831ec7` on Ethereum, `a614f803b6fd780986a42c78ec9c7f77e6ded13c` on Tron |

| What follows, on both chains | |
|---|---|
| the deposit's commitment | `a4e6ad8786de96b35152dc6e06d2455ce03473ddb1e0c18034ab65b706466ee7` |
| its credit path | `01a4e6ad8786de96b35152dc6e06d2455ce03473ddb1e0c18034ab65b706466e` |
| its credit address | `01304e5be33e6037d28cf0f792bbd5e1745757eb` |
| the withdrawal's id, and its pay path | `02ce371ad59ecfa67d308b287b095a652ef9a635ce2fcdb0ea87421c3b756570` |
| its pay address | `0b80aa7bc0ef6c8d2fd329a39da94469ee12b6ec` |
| the helper's pay path | `027bcb6d35882bbc4d2667b08afd8b8c47a844f1a2b86936f571ab4600629546` |
| the helper's pay address | `65f49d14d427f6aa600dd5a62d3f9652d9edd118` |
| the withdrawal's ticket, its domain | `9e877e083ae676fe244edc11b856ecf410575577df3448f41721d91a02f0915a` |

The response key, `x || y`, depends on the requester alone:
`a54b896fdab847390fa4fa6f30cd1a55d3913e60fa7e904e85efc21296e150c8` `7d586a3697da37a18ff8a0b0acd793eb852d48f5d0faa5d2c9842f8365e6cfd1`

### Deposit of 25 USDT on Ethereum

The user's call, after `approve`:

```text
deposit         7dcc9f07
                000000000000000000000000dac17f958d2ee523a2206206994597c13d831ec7
                00000000000000000000000000000000000000000000000000000000017d7840
                3333333333333333333333333333333333333333333333333333333333333333
                01a4e6ad8786de96b35152dc6e06d2455ce03473ddb1e0c18034ab65b706466e
```

The order, with `nonce` 0, `maxPriorityFeePerGas` 1 gwei, `maxFeePerGas` 20 gwei, `gasLimit` 200,000 and chain id 1:

```text
calldata        9672d1c4
                000000000000000000000000dac17f958d2ee523a2206206994597c13d831ec7
                00000000000000000000000000000000000000000000000000000000017d7840
                3333333333333333333333333333333333333333333333333333333333333333
                0000000000000000000000000000000000000000000000000000000000000001
                000000000000000000000000000000000000000000000000000000006b49e010
unsigned        02f8ce0180843b9aca008504a817c80083030d409489eb5891179fb8c2dbd1bb2d7167306aab3a7cd380b8a4
                9672d1c4000000000000000000000000dac17f958d2ee523a2206206994597c13d831ec7
                00000000000000000000000000000000000000000000000000000000017d7840
                3333333333333333333333333333333333333333333333333333333333333333
                0000000000000000000000000000000000000000000000000000000000000001
                000000000000000000000000000000000000000000000000000000006b49e010c0
signing hash    a823f763c3d667524e0a04ebec9ab82f4ef6233ea492f26770a003580ce99c8b
request id      6bda48f71d06bdb87af7310861319853075990af43d5c35a4cf5178788ebbf00

attestation     executed, block 21000000, output length 32
output hash     3520874a421507c990e6938f0e64f21fabb0cba52a21acf893507ffc89285a00
digest          18b20c4522f7bbf5f6bb3eec4bf03d5238f0deee4347b6f1dbb013f6291ed400
token domain    6272696467653a3100000000dac17f958d2ee523a2206206994597c13d831ec7
token type      f2e91521523690d421753bca7d2adb05a2443e205160ba46896d23be95aa773c
```

### Withdrawal of 10 USDT on Ethereum

With the same fees:

```text
calldata        aa9bcf81
                000000000000000000000000dac17f958d2ee523a2206206994597c13d831ec7
                0000000000000000000000000000000000000000000000000000000000989680
                000000000000000000000000d8da6bf26964af9d7eed9e03e53415d37aa96045
                02ce371ad59ecfa67d308b287b095a652ef9a635ce2fcdb0ea87421c3b756570
                02ce371ad59ecfa67d308b287b095a652ef9a635ce2fcdb0ea87421c3b756570
signing hash    1264b7b5dda60e652898ecdc51f7ed1b65caff311acbdc310d3ee3b8e82aaa1c
request id      6e9b1f18a41eaa28a19d3d0252d0ff9f85fca9f5c39c6f6c84521f6b9ac25300
```

When a helper resubmits it, only the last word differs: it is the helper's path. (The `resubmitWithdrawal` example in the vectors was made after the destination had been changed, so its destination word differs too.)

### Deposit of 25 USDT on Tron

With `refBlockBytes` `1a2b`, `refBlockHash` `0102030405060708`, `timestamp` 1800000000000, `expiration` 1800003600 and `feeLimit` 30,000,000 sun:

```text
raw             0a021a2b 22080102030405060708 4080fdccc4b134
                5a9002081f128b020a31747970652e676f6f676c65617069732e636f6d2f70726f746f63
                6f6c2e54726967676572536d617274436f6e7472616374
                12d5010a154101304e5be33e6037d28cf0f792bbd5e1745757eb
                12154189eb5891179fb8c2dbd1bb2d7167306aab3a7cd3
                22a4019672d1c4000000000000000000000000a614f803b6fd780986a42c78ec9c7f77e6ded13c
                00000000000000000000000000000000000000000000000000000000017d7840
                3333333333333333333333333333333333333333333333333333333333333333
                0000000000000000000000000000000000000000000000000000000000000001
                000000000000000000000000000000000000000000000000000000006b49e010
                7080a0f1c2b13490018087a70e
transaction id  7d2f332acfd5905924bf71cbf8a822411ab536553c365c645bbcda928d92f231
request id      6bd794b402f3b3798d1d42a98c5baa547aeaf03e841003215c943f962aca5400
attestation     executed, block 21000000, output length 32
digest          92053938a1b70a25fafae6266637747245a5022b75681fe0b88a644244f38900
token type      f8d7ccad70060961ba4faaf4144a2bcfff0d3810eef94b0ac0314c9f38794d5d
```

### Withdrawal of 10 USDT on Tron

With the same fields:

```text
transaction id  8c5f360e718ab9858d9bc78c343fa53313a1a27d65809d046457a25e7f509b77
request id      79303e6bd63876b7cd62bfe2cd0aea218984eb7bc5131a3bae17ad058a395c00
```

## Not verified

The real Signer, a real signature by several MPC nodes together, and a transaction accepted by Ethereum or Tron. The two signed Ethereum transactions were executed by a local EVM, against the lockbox itself. The Tron transactions were only built and signed, and nothing checked their bytes against a Tron node.

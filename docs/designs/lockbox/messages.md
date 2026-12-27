# lockbox: messages, byte by byte

The paths, ids, kinds and calls of this design, and [one worked example](#the-worked-example) for each network whose every number is printed by [the experiment](../../../experiments/lockbox-contracts/).

How bytes are written, how keys and addresses are derived, and the form of a transaction, a request, a signature and an answer are the same in both designs: [shared.md](../shared.md#how-bytes-are-written-here).

## Paths

A path is 32 bytes that name one address of the bridge. Every address here is a one-time address, made from a secret of 32 random bytes:

```text
commitment = SHA-256("one-time:" || secret)        41 bytes in; in Compact persistentHash<[Bytes<9>, Bytes<32>]>(["one-time:", secret])
```

| Path | Bytes | Its address may order |
|---|---|---|
| take path | `01 \|\| first31(commitment)` | `take` |
| pay path | `02 \|\| first31(commitment)` | `pay` |

**A withdrawal's id** is the pay path of the secret it was made with. When somebody sends the payment again, the id stays, and the path is that of the helper's own secret.

One secret for each deposit and each withdrawal. A second withdrawal with a used secret is refused. A second deposit with a used secret works, and shares the first one's address, its fee money and on Ethereum its nonces.

**What a secret protects** is the fee money at its address, and who may have a deposit counted the first time. Whoever learns it can waste the first and can do the second, which its owner wanted. It gives nobody a right to any token. **If it is lost,** a deposit that is not counted goes back by `refund`, and a withdrawal goes on without it.

## The kinds of token

The formula is [shared](../shared.md#the-kinds-of-token). The domains are:

| Kind | `domain` |
|---|---|
| the token for an outside token | `"bridge:1" \|\| 4 zero bytes \|\| asset`, 32 bytes in all |
| a ticket | `SHA-256("change:" \|\| id)` |

### Every tag in one place

| Tag | Where | Hash |
|---|---|---|
| `01`, `02` | first byte of a take path and of a pay path. A withdrawal's id begins with `02` | none |
| `"one-time:"` | commitment | SHA-256 |
| `"change:"` | a ticket's domain | SHA-256 |
| `"bridge:1"` | first bytes of a token's domain. A ticket's domain is a hash, and would have to begin with these 8 bytes, 4 zeros and a token's address | none |
| 0 and 1 | Sig Network's: a request's id, an answer's digest | Poseidon |

## Calls to the lockbox

The person's own calls, from the outside wallet:

| Call | Selector | Arguments |
|---|---|---|
| `approve(address,uint256)`, on the token | `095ea7b3` | the lockbox, the amount |
| `deposit(address,uint256,bytes32,bytes32)` | `7dcc9f07` | token, amount, Midnight address, take path. The fee money goes along as coin |
| `refund(uint64,address)` | `d6a17e50` | number, where to |

The bridge's orders, from a one-time address:

| Order | From | Selector | Words |
|---|---|---|---|
| `ask` | take address | `5cc1902f` take(address,uint64,bytes32,uint64,uint64) | token, amount, Midnight address, number, `until` |
| `withdraw`, `sendAgain` | pay address | `aa9bcf81` pay(address,uint64,address,bytes32,bytes32) | token, amount, `dest`, id, path |

The Midnight address is the 32 bytes of the decoded `UserAddress`, not a public key.

**The declared return** of both is one `uint256` ([which always fits](../shared.md#a-request)), and both answer "true", the word 1.

## The worked example

Made with Sig Network's published test key ([epsilon-derivation.test.ts:27-107](https://github.com/sig-net/midnight-integration/blob/9f7aae02a4d880b6d947bd551c96bf68fac9dbdb/packages/signet-midnight/tests/epsilon-derivation.test.ts#L27-L107)), whose secret everybody knows. **Never send anything to these addresses.** The whole of it, for both networks, is in [vectors/](../../../experiments/lockbox-contracts/vectors/).

| What is given | |
|---|---|
| root public key, `x \|\| y` | `4f355bdcb7cc0af728ef3cceb9615d90684bb5b2ca5f859ab0f0b704075871aa` `385b6b1b8ead809ca67454d9683fcf2ba03456d6fe2c4abe2b07f0fbdbb2f1c1`. `rootV` is 28 |
| asker | `abf32e141d471192a834779b0a8960aa05a7f94534564f477420eef80f588c48` |
| token contract | `5b` 32 times |
| person | `33` 32 times |
| outside address | `d8da6bf26964af9d7eed9e03e53415d37aa96045` |
| lockbox | `89eb5891179fb8c2dbd1bb2d7167306aab3a7cd3`, where the local machine put it |
| the deposit's secret | `5e` 32 times |
| the withdrawal's secret | `5f` 32 times |
| the helper's secret | `60` 32 times |
| the deposit's number | 1: it is the lockbox's second |
| `until` | 1800003600, on both networks |
| token | USDT: `dac17f958d2ee523a2206206994597c13d831ec7` on Ethereum, `a614f803b6fd780986a42c78ec9c7f77e6ded13c` on Tron |

| What follows, on both networks | |
|---|---|
| the deposit's commitment | `a4e6ad8786de96b35152dc6e06d2455ce03473ddb1e0c18034ab65b706466ee7` |
| its take path | `01a4e6ad8786de96b35152dc6e06d2455ce03473ddb1e0c18034ab65b706466e` |
| its take address | `01304e5be33e6037d28cf0f792bbd5e1745757eb` |
| the withdrawal's id, and its pay path | `02ce371ad59ecfa67d308b287b095a652ef9a635ce2fcdb0ea87421c3b756570` |
| its pay address | `0b80aa7bc0ef6c8d2fd329a39da94469ee12b6ec` |
| the helper's pay path | `027bcb6d35882bbc4d2667b08afd8b8c47a844f1a2b86936f571ab4600629546` |
| the helper's pay address | `65f49d14d427f6aa600dd5a62d3f9652d9edd118` |
| the withdrawal's ticket, its domain | `9e877e083ae676fe244edc11b856ecf410575577df3448f41721d91a02f0915a` |

The answer key, `x || y`, depends on the asker alone:
`a54b896fdab847390fa4fa6f30cd1a55d3913e60fa7e904e85efc21296e150c8` `7d586a3697da37a18ff8a0b0acd793eb852d48f5d0faa5d2c9842f8365e6cfd1`

### 25 USDT in, on Ethereum

The person's call, after `approve`:

```text
deposit         7dcc9f07
                000000000000000000000000dac17f958d2ee523a2206206994597c13d831ec7
                00000000000000000000000000000000000000000000000000000000017d7840
                3333333333333333333333333333333333333333333333333333333333333333
                01a4e6ad8786de96b35152dc6e06d2455ce03473ddb1e0c18034ab65b706466e
```

The order, with `nonce` 0, `tip` 1 gwei, `cap` 20 gwei, `gas` 200,000 and chain id 1:

```text
calldata        5cc1902f
                000000000000000000000000dac17f958d2ee523a2206206994597c13d831ec7
                00000000000000000000000000000000000000000000000000000000017d7840
                3333333333333333333333333333333333333333333333333333333333333333
                0000000000000000000000000000000000000000000000000000000000000001
                000000000000000000000000000000000000000000000000000000006b49e010
unsigned        02f8ce0180843b9aca008504a817c80083030d409489eb5891179fb8c2dbd1bb2d7167306aab3a7cd380b8a4
                5cc1902f000000000000000000000000dac17f958d2ee523a2206206994597c13d831ec7
                00000000000000000000000000000000000000000000000000000000017d7840
                3333333333333333333333333333333333333333333333333333333333333333
                0000000000000000000000000000000000000000000000000000000000000001
                000000000000000000000000000000000000000000000000000000006b49e010c0
signing hash    6ae75dca2da440b12dccf3c34a17cfea99f1b60f5bde5f79b3a2a70dc36129a5
request id      89590c7b908baa7cda291190f92758b9ae5d3959917b6fe3b875710aacf22c00

answer          executed, block 21000000, output length 32
output hash     3520874a421507c990e6938f0e64f21fabb0cba52a21acf893507ffc89285a00
digest          924fda645865c41572e844c69d188e3e261d3517f7fb4b8fe0fc7a30c1914100
token domain    6272696467653a3100000000dac17f958d2ee523a2206206994597c13d831ec7
token kind      f2e91521523690d421753bca7d2adb05a2443e205160ba46896d23be95aa773c
```

### 10 USDT out, on Ethereum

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

When a helper sends it again, only the last word differs: it is the helper's path.

### 25 USDT in, on Tron

With `refBytes` `1a2b`, `refHash` `0102030405060708`, `made` 1800000000000, `ends` 1800003600 and `limit` 30,000,000 sun:

```text
raw             0a021a2b 22080102030405060708 4080fdccc4b134
                5a9002081f128b020a31747970652e676f6f676c65617069732e636f6d2f70726f746f63
                6f6c2e54726967676572536d617274436f6e7472616374
                12d5010a154101304e5be33e6037d28cf0f792bbd5e1745757eb
                12154189eb5891179fb8c2dbd1bb2d7167306aab3a7cd3
                22a4015cc1902f000000000000000000000000a614f803b6fd780986a42c78ec9c7f77e6ded13c
                00000000000000000000000000000000000000000000000000000000017d7840
                3333333333333333333333333333333333333333333333333333333333333333
                0000000000000000000000000000000000000000000000000000000000000001
                000000000000000000000000000000000000000000000000000000006b49e010
                7080a0f1c2b13490018087a70e
transaction id  84b92d5665f87b5f2c0fc4f8d40f189d921799a57e794d8f6c7fdc4a0d92e0c4
request id      3db4d8add69146a99f54aa97f8663988eb72469cf9415ed41187a81d5246f500
answer          executed, block 21000000, output length 32
digest          ffc48691ee8f9fe63ba2e4e0c08c2a66e1fae320c5c4a77e683dcd65757dfc00
token kind      f8d7ccad70060961ba4faaf4144a2bcfff0d3810eef94b0ac0314c9f38794d5d
```

### 10 USDT out, on Tron

With the same fields:

```text
transaction id  8c5f360e718ab9858d9bc78c343fa53313a1a27d65809d046457a25e7f509b77
request id      79303e6bd63876b7cd62bfe2cd0aea218984eb7bc5131a3bae17ad058a395c00
```

## What is not shown here

The real Signer, a real signature by several signers together, and a transaction accepted by Ethereum or Tron. The two signed Ethereum transactions were executed by a local Ethereum machine, against the lockbox itself. The Tron transactions were only built and signed, and nothing checked their bytes against a Tron node.

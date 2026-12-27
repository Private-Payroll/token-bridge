# 0003: Outside addresses are derived, never registered

Status: **proposed**, 27 December 2026

## The situation

The bridge needs many outside addresses: for deposits, for payments, one apart from the other. Somebody has to know which address is whose, and no key may exist that somebody holds.

## The decision

Every address is worked out from the messenger's root key, the asker's address and a 32 byte path ([kdf.rs:122-155](https://github.com/sig-net/mpc/blob/bacdc5473790b499ef2ed9f7a217acfaa1e892a1/signet-crypto/src/kdf.rs#L122-L155)). The path's first byte says what the address is for, and the rest is a hash of what it belongs to. In mpc-custody the circuits do this calculation themselves ([standard-library.compact:498-505](https://github.com/LFDT-Minokawa/compact/blob/60d8bf03033698ffcad47d905f861fcfae639859/compiler/standard-library.compact#L498-L505)). In the lockbox design the lockbox does, with the network's own `ecrecover`: [how](../designs/lockbox/contracts.md#derived).

## What follows

- No registration, no list that grows, no setup by a privileged person.
- An address can be found again from public facts, or from the one secret that names it.
- The lockbox recognises every address of its bridge from the asker's address alone. So it can be created before the token contract, and nobody has to tell it anything later.
- Two uses can never share an address, because the first byte differs.
- The whole bridge depends on the derivation staying as it is ([N1](../open-questions.md#for-sig-network)).

## What was refused

| Instead | Why not |
|---|---|
| One outside address for everything | on Ethereum everybody would wait behind one queue of nonces, and fee money would be shared with strangers. Sig Network's example hands such nonces out without collisions ([the erc20-vault's two counters](https://github.com/sig-net/midnight-examples/blob/fe064a6d59a191c7265af1ca4aab357e2d0a4bc8/examples/erc20-vault/docs/contention-handling.md?plain=1#L26-L50)), but a payment that cannot land still holds up all behind it until its deployer steps in ([nonce replacement](https://github.com/sig-net/midnight-examples/blob/fe064a6d59a191c7265af1ca4aab357e2d0a4bc8/examples/erc20-vault/docs/contention-handling.md?plain=1#L318-L349)) |
| A list of addresses kept by an operator | somebody would hold a right to change it |
| Addresses worked out by the application and handed to the contract | the contract would have to believe them |

## What shows it

The answer key and an address equal values that Sig Network publishes for a test key: [experiments/mpc-custody-contracts](../../experiments/mpc-custody-contracts/). The lockbox's own calculation equals an independent library's for 52 paths: [experiments/lockbox-contracts](../../experiments/lockbox-contracts/).

# 0003: External addresses are derived from paths

Status: **proposed**, 27 December 2026

## Context

The bridge needs many external addresses, for deposits and for payments, each separate from the others. It must be possible to tell which address belongs to whom, and no one may hold a key to any of them.

## Decision

Every address is derived from Sig Network's root key, the requester's address and a 32 byte path ([kdf.rs:122-155](https://github.com/sig-net/mpc/blob/bacdc5473790b499ef2ed9f7a217acfaa1e892a1/signet-crypto/src/kdf.rs#L122-L155)). The first byte of the path says what the address is for, and the rest is a hash of what it belongs to. In mpc-custody the circuits perform this calculation themselves ([standard-library.compact:498-505](https://github.com/LFDT-Minokawa/compact/blob/60d8bf03033698ffcad47d905f861fcfae639859/compiler/standard-library.compact#L498-L505)). In the lockbox design the lockbox does it, with the external chain's own `ecrecover`: [how](../designs/lockbox/contracts.md#deriveaddress).

## Consequences

- No registration, no list that grows, and no setup by a privileged user.
- An address can be found again from public facts, or from the one secret that names it.
- The lockbox recognises every address of its bridge from the requester's address alone. So it can be created before the token contract, and it does not need to be told anything later.
- Two uses can never share an address, because the first byte differs.
- The whole bridge depends on the derivation staying as it is ([N1](../open-questions.md#for-sig-network)).

## Alternatives considered

| Instead | Why not |
|---|---|
| One external address for everything | on Ethereum everybody would wait behind one queue of nonces, and gas funds would be shared with third parties. Sig Network's example hands out such nonces without collisions ([the erc20-vault's two counters](https://github.com/sig-net/midnight-examples/blob/fe064a6d59a191c7265af1ca4aab357e2d0a4bc8/examples/erc20-vault/docs/contention-handling.md?plain=1#L26-L50)), but a payment that cannot land still holds up all those behind it until the example's deployer steps in ([nonce replacement](https://github.com/sig-net/midnight-examples/blob/fe064a6d59a191c7265af1ca4aab357e2d0a4bc8/examples/erc20-vault/docs/contention-handling.md?plain=1#L318-L349)) |
| A list of addresses kept by an operator | someone would hold a right to change it |
| Addresses derived by the application and passed to the contract | the contract would have to trust them |

## Evidence

The response key and an address equal the values that Sig Network publishes for a test key: [experiments/mpc-custody-contracts](../../experiments/mpc-custody-contracts/). The lockbox's own calculation equals that of an independent library for 52 paths: [experiments/lockbox-contracts](../../experiments/lockbox-contracts/).

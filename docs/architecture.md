# Architecture

Two designs are proposed: [lockbox](designs/lockbox/README.md) and [mpc-custody](designs/mpc-custody/README.md). This page covers what they have in common. Their shared fields, circuits and byte formats are in [shared.md](designs/shared.md), and each design's own pages hold the rest. Words are explained in the [glossary](glossary.md).

**Nothing described here is deployed, and neither design is chosen.** What we say about other parties' systems was read in their public code at the commits linked beside each claim, on 26 December 2026. Code shows what a commit does. It does not show which release the live nodes run, or how they are set up. Where that matters there is an [open question](open-questions.md).

1. [Goals](#1-goals)
2. [Constraints](#2-constraints)
3. [System context and trust boundaries](#3-system-context-and-trust-boundaries)
4. [Components](#4-components)
5. [Request lifecycle](#5-request-lifecycle)
6. [Data flows](#6-data-flows)
7. [Deployment and verification](#7-deployment-and-verification)
8. [Invariants common to both designs](#8-invariants-common-to-both-designs)
9. [Risks](#9-risks)

## 1. Goals

In order of priority. The full list, including what is not required, is in the [requirements](requirements.md).

1. **No bridged token without USDC or USDT backing it,** and no withdrawal paid twice.
2. **No one holds a key.** Not the authors, the deployer or an operator.
3. **Funds are never locked** while Sig Network is available.
4. **Anyone can complete** every step from public information.
5. **What the design cannot do is documented.**

## 2. Constraints

| Constraint | Source | Consequence |
|---|---|---|
| A Midnight contract cannot read another chain | it runs on Midnight | another party has to report what happened there. Both designs use one signing network, [Sig Network](https://github.com/sig-net/mpc) |
| With one signing network, *funds are never locked*, *nothing is paid twice* and *Sig Network may stop permanently* cannot all hold | [an argument, not a source](requirements.md#a-limitation-common-to-every-design-here) | each design says what is lost |
| Sig Network's nodes read the **whole state** of the requester contract, and ignore it above 7 MiB | [transport.rs:18-22](https://github.com/sig-net/mpc/blob/bacdc5473790b499ef2ed9f7a217acfaa1e892a1/chain-signatures/chain-midnight/src/rpc/transport.rs#L18-L22), [indexer.rs:434-441](https://github.com/sig-net/mpc/blob/bacdc5473790b499ef2ed9f7a217acfaa1e892a1/chain-signatures/chain-midnight/src/indexer.rs#L434-L441) | the requester contract keeps nothing permanently: [decision 1](adr/0001-two-contracts-on-midnight.md) |
| A transaction that succeeded, and whose return value does not match what the request declared, is **never attested** | [ops.rs:667-687](https://github.com/sig-net/mpc/blob/bacdc5473790b499ef2ed9f7a217acfaa1e892a1/chain-signatures/node/src/stream/ops.rs#L667-L687), [integration guide](https://github.com/sig-net/midnight-integration/blob/9f7aae02a4d880b6d947bd551c96bf68fac9dbdb/README.md?plain=1#L106) | only calls whose return value always matches: [decision 4](adr/0004-act-on-outcomes-not-return-data.md) |
| A contract without a maintenance authority can never change | [state.rs:975-980](https://github.com/midnightntwrk/midnight-ledger/blob/80cdb4c8ef8fd392e805aacd6c8c8e1e61e907cd/onchain-state/src/state.rs#L975-L980), [verify.rs:1922-1949](https://github.com/midnightntwrk/midnight-ledger/blob/80cdb4c8ef8fd392e805aacd6c8c8e1e61e907cd/ledger/src/verify.rs#L1922-L1949); what an upgrade may do to it: [Midnight docs, contract updatability](https://docs.midnight.network/guides/making-decision-on-contract-updatability) | no repair, and the bridge stops if Midnight stops accepting its circuits. New contracts cannot take over, because the external addresses are derived from the old requester |
| A circuit called by another contract may not use a witness | [compact-reference.mdx:820-827](https://github.com/LFDT-Minokawa/compact/blob/60d8bf03033698ffcad47d905f861fcfae639859/doc/compact-reference.mdx?plain=1#L820-L827), [contract.ts:545-556](https://github.com/LFDT-Minokawa/compact/blob/60d8bf03033698ffcad47d905f861fcfae639859/runtime/src/contract.ts#L545-L556) | everything a called circuit needs is an argument |
| One proof for each call, all in one transaction | [Passport, findings 1, 2 and 4](https://github.com/midnightntwrk/passport/blob/49e4173acfd71750f61d322b181ccaa89b56edb2/experiments/cross-contract-calls/FINDINGS.md?plain=1#L36-L77) | a request costs three proofs |

## 3. System context and trust boundaries

```mermaid
flowchart TB
    subgraph outside["Outside the system"]
        P["User"]
        App["Any application"]
        Iss["Token issuers"]
    end
    subgraph mid["Midnight"]
        A["Requester"]
        T["Token contract"]
        SG["Sig Network's Signer and Responder"]
    end
    MPC["MPC network"]
    subgraph ext["Ethereum or Tron"]
        TK["USDC or USDT contract"]
        AD["The bridge's addresses"]
        LB["Lockbox (one design only)"]
    end
    P -->|"uses"| App
    App -->|"calls"| A
    App -->|"calls"| T
    A -->|"calls"| T
    A -->|"calls"| SG
    SG -->|"events"| MPC
    MPC -->|"signatures and attestations"| SG
    App -->|"broadcasts signed transactions"| AD
    AD -->|"transfer"| TK
    AD -->|"credit, pay"| LB
    LB -->|"transfer"| TK
    MPC -->|"observes"| ext
    Iss -->|"may freeze or change"| TK
```

**Inside the system:** the requester, the token contract, the addresses derived for them, and in one design the lockbox. **Outside, and trusted for something:** Sig Network, Midnight, the external chain, the tokens' issuers. **Outside, and trusted for nothing:** applications, the deployer, the authors. The [threat model](threat-model.md#trust-assumptions) says what each trust assumption means.

The nodes never broadcast the external transaction ([integration guide](https://github.com/sig-net/midnight-integration/blob/9f7aae02a4d880b6d947bd551c96bf68fac9dbdb/README.md?plain=1#L52)). They sign and watch. Anyone can submit it to the external chain and pay the gas there.

## 4. Components

| Component | May | May never |
|---|---|---|
| **Requester** (Compact) | take an order from its one token contract, store it as a request, have it signed, let it be pruned after an hour | decide anything; mint or hold a token; keep a permanent record |
| **Token contract** (Compact) | mint the bridged token on a signed attestation, receive tokens, return orders, keep the permanent records | call another contract; request a signature itself |
| **The bridge's addresses** (external chain) | do exactly what an order says | act without a request the requester announced |
| **Lockbox** (Solidity, [lockbox](designs/lockbox/README.md) only) | hold deposits, refund what is not credited, pay each withdrawal once | act for anyone but a depositor or the bridge's addresses |

One pair of Midnight contracts serves one external chain ([decision 7](adr/0007-one-bridge-per-external-chain.md)). The bridged token is an ordinary public token that any contract can use ([decision 6](adr/0006-an-ordinary-public-token.md)).

**What Midnight provides.** A token type is fixed by the contract that mints it and 32 bytes that the contract chooses, so no other contract can mint the same type ([standard-library.compact:118-120](https://github.com/LFDT-Minokawa/compact/blob/60d8bf03033698ffcad47d905f861fcfae639859/compiler/standard-library.compact#L118-L120), [standard-library.compact:298-311](https://github.com/LFDT-Minokawa/compact/blob/60d8bf03033698ffcad47d905f861fcfae639859/compiler/standard-library.compact#L298-L311)). External chain addresses can be computed inside a circuit ([standard-library.compact:498-505](https://github.com/LFDT-Minokawa/compact/blob/60d8bf03033698ffcad47d905f861fcfae639859/compiler/standard-library.compact#L498-L505)).

**What Sig Network provides.** Any contract may request a signature: the Signer keeps nothing and checks no one ([signet-signer.compact:30-43](https://github.com/sig-net/midnight-integration/blob/9f7aae02a4d880b6d947bd551c96bf68fac9dbdb/packages/signet-signer/src/signet-signer.compact#L30-L43)). For each pair of contract and path there is one key ([kdf.rs:122-155](https://github.com/sig-net/mpc/blob/bacdc5473790b499ef2ed9f7a217acfaa1e892a1/signet-crypto/src/kdf.rs#L122-L155)), and only that contract can have it used: the nodes determine which contract called, and drop a request that names another ([indexer.rs:391-409](https://github.com/sig-net/mpc/blob/bacdc5473790b499ef2ed9f7a217acfaa1e892a1/chain-signatures/chain-midnight/src/indexer.rs#L391-L409), [convert.rs:34-41](https://github.com/sig-net/mpc/blob/bacdc5473790b499ef2ed9f7a217acfaa1e892a1/chain-signatures/chain-midnight/src/convert.rs#L34-L41)). The Signer's address and the root key are published for each Midnight network ([constants.ts:92-152](https://github.com/sig-net/midnight-integration/blob/9f7aae02a4d880b6d947bd551c96bf68fac9dbdb/packages/signet-midnight/src/constants.ts#L92-L152)).

## 5. Request lifecycle

Every request in both designs takes this path. The designs differ in what the order says and in what the attestation is used for.

```mermaid
%%{init: {"sequence": {"width": 130, "actorMargin": 24}}}%%
sequenceDiagram
    autonumber
    participant X as Anyone
    participant A as Requester
    participant T as Token contract
    participant SG as Signer contract
    participant N as MPC network
    participant R as Responder contract
    participant O as External chain
    rect rgb(128, 128, 128, 0.08)
        Note over X,SG: one Midnight transaction, three proofs
        X->>A: request
        A->>T: the circuit of the same name
        T-->>A: an order
        A->>A: stores the request<br/>#160;
        A->>SG: signBidirectional(id, notification)
        SG-->>N: event
    end
    Note over N: when final<br/>on Midnight
    N->>A: reads the requester's whole state at that block
    N->>R: signature
    R-->>X: event
    X->>O: signed transaction and gas funds
    N->>O: watches
    Note over N,O: when final on the external chain
    N->>R: attestation: executed,<br/>failed or unviable
    R-->>X: event
    X->>T: attestation
    T->>T: verifies the<br/>signature, then acts<br/>#160;
```

- **The nodes look only at final blocks,** on Midnight ([indexer.rs:787](https://github.com/sig-net/mpc/blob/bacdc5473790b499ef2ed9f7a217acfaa1e892a1/chain-signatures/chain-midnight/src/indexer.rs#L787)), Ethereum ([finalized_head.rs:224-228](https://github.com/sig-net/mpc/blob/bacdc5473790b499ef2ed9f7a217acfaa1e892a1/chain-signatures/chain-ethereum/src/finalized_head.rs#L224-L228)) and Tron ([client.rs:98-113](https://github.com/sig-net/mpc/blob/bacdc5473790b499ef2ed9f7a217acfaa1e892a1/chain-signatures/chain-tron/src/client.rs#L98-L113)).
- **The request is read at the block it was announced in** ([indexer.rs:411-416](https://github.com/sig-net/mpc/blob/bacdc5473790b499ef2ed9f7a217acfaa1e892a1/chain-signatures/chain-midnight/src/indexer.rs#L411-L416)), so pruning it later has no effect on the signature or the attestation.
- **Three outcomes** ([attestation.rs:6-13](https://github.com/sig-net/mpc/blob/bacdc5473790b499ef2ed9f7a217acfaa1e892a1/chain-signatures/primitives/src/attestation.rs#L6-L13)). *Unviable* means it can never land: on Ethereum because another request's transaction took its nonce ([ops.rs:546-570](https://github.com/sig-net/mpc/blob/bacdc5473790b499ef2ed9f7a217acfaa1e892a1/chain-signatures/node/src/stream/ops.rs#L546-L570); if a transaction unknown to the nodes took it, they attest nothing), on Tron because it expired and was not found ([expiry.rs:57-66](https://github.com/sig-net/mpc/blob/bacdc5473790b499ef2ed9f7a217acfaa1e892a1/chain-signatures/chain-tron/src/expiry.rs#L57-L66), [expiry.rs:446-461](https://github.com/sig-net/mpc/blob/bacdc5473790b499ef2ed9f7a217acfaa1e892a1/chain-signatures/chain-tron/src/expiry.rs#L446-L461)).
- **An attestation is verified by its signature alone,** over the id, the block, the outcome and the length and hash of the output ([Signet.compact:420-465](https://github.com/sig-net/midnight-integration/blob/9f7aae02a4d880b6d947bd551c96bf68fac9dbdb/packages/signet-midnight/src/Signet.compact#L420-L465)). Anyone may post one, and a false one fails the check.

## 6. Data flows

| From | To | What | Who can read it | Who can stop it |
|---|---|---|---|---|
| User | Requester, token contract | amounts, external addresses, Midnight addresses | everyone | only Midnight |
| Requester | Token contract | the same, between the two calls | only a commitment is published ([Passport, finding 7](https://github.com/midnightntwrk/passport/blob/49e4173acfd71750f61d322b181ccaa89b56edb2/experiments/cross-contract-calls/FINDINGS.md?plain=1#L111-L121)); the values appear in the request anyway | |
| Requester | Signer, then the nodes | the request | everyone | the nodes, by not responding |
| Nodes | Responder, then anyone | signatures and attestations | everyone | the nodes |
| Anyone | External chain | signed transactions, gas funds | everyone | the external chain |
| External chain | Nodes | final blocks | everyone | whoever runs the endpoint a node uses ([N2](open-questions.md#for-sig-network)) |

**Nothing here is private.** Both designs show the external address, the amount and the Midnight address together. Making the token private is a later, separate step.

## 7. Deployment and verification

The requester comes first, because the external addresses are derived from its address. In the lockbox design the lockbox is next, made with that address. Then the token contract, made with the addresses of the contracts that already exist. Last, `pair` sets the requester's one token contract, once. No key is generated, no address has to be predicted, and no one keeps any special right. The steps are in each design: [mpc-custody](designs/mpc-custody/contracts.md#deployment), [lockbox](designs/lockbox/contracts.md#deployment).

**Which networks.** A node set up for Ethereum serves one Ethereum network and rejects requests for another ([config.rs:192-227](https://github.com/sig-net/mpc/blob/bacdc5473790b499ef2ed9f7a217acfaa1e892a1/chain-signatures/chain-ethereum/src/config.rs#L192-L227), [ops.rs:57-63](https://github.com/sig-net/mpc/blob/bacdc5473790b499ef2ed9f7a217acfaa1e892a1/chain-signatures/node/src/stream/ops.rs#L57-L63)). One that is not set up for Ethereum does not check ([mod.rs:914-919](https://github.com/sig-net/mpc/blob/bacdc5473790b499ef2ed9f7a217acfaa1e892a1/chain-signatures/node/src/cli/mod.rs#L914-L919)). For Tron it can be set to mainnet, Nile or a local network ([config.rs:10-31](https://github.com/sig-net/mpc/blob/bacdc5473790b499ef2ed9f7a217acfaa1e892a1/chain-signatures/chain-tron/src/config.rs#L10-L31)). A node with no Tron connection still signs Tron requests, and cannot attest them until it has one ([mod.rs:922-928](https://github.com/sig-net/mpc/blob/bacdc5473790b499ef2ed9f7a217acfaa1e892a1/chain-signatures/node/src/cli/mod.rs#L922-L928)). Which networks the live nodes serve is [N2](open-questions.md#for-sig-network). USDC is not made on Tron any more ([Circle](https://www.circle.com/blog/circle-is-discontinuing-support-for-usdc-on-the-tron-blockchain)), so on Tron the supported token is USDT.

### Verifying a bridge before use

Midnight accepts any initial state for a contract, whoever made it. A dishonest deployer can combine the right circuits with a state in which every published value is right and one more thing is there: their own response key, or a withdrawal that no one made. Such a bridge passes a check of its values, and its deployer can take the funds at any time. **But a contract's address is a hash** of its whole initial state and a nonce, and that state includes every circuit's verifier key and the maintenance authority ([structure.rs:3024-3028](https://github.com/midnightntwrk/midnight-ledger/blob/80cdb4c8ef8fd392e805aacd6c8c8e1e61e907cd/ledger/src/structure.rs#L3024-L3028), [state.rs:975-980](https://github.com/midnightntwrk/midnight-ledger/blob/80cdb4c8ef8fd392e805aacd6c8c8e1e61e907cd/onchain-state/src/state.rs#L975-L980)). So one calculation finds all of this at once.

Anyone can verify this. Every user should do it once, or an application should do it for them:

1. **Compute the address of each contract on Midnight,** and compare it with the bridge's. Build the contract from the published source, run its constructor on the published values, with no maintenance authority, add the deployment's published nonce, and hash. If the address is the same, the circuits, the initial state and the missing authority are all as published. If not, do not use it. Midnight's own tools add an authority unless told not to ([Midnight docs, contract updatability](https://docs.midnight.network/guides/making-decision-on-contract-updatability)), and this shows it.
2. **The published values are right:** the root key is the one Sig Network publishes for this Midnight network; the chain id; in mpc-custody the token list, with what each token returns and its smallest amount; in the lockbox design the lockbox's address.
3. **They belong together:** the requester names this token contract, **and** the token contract names this requester.
4. **In the lockbox design, the lockbox too:** see [below](#verifying-the-lockbox).

We found this calculation in the ledger's code. We have no tool for it yet, and have not run it ([M8](open-questions.md#for-midnight)).

Both directions of the third point matter. A wrong pair cannot have anything signed. But a second token contract that names a real bridge's requester accepts the real attestations and mints look-alike tokens: a different token type, with no backing.

### Verifying the lockbox

The same risk exists on Ethereum and Tron in another form. The code at an address can be read and compared, and that is **not enough:** a contract is made by running other code first, and that code can leave anything in its storage. A dishonest deployer could leave a deposit that no one made, with themselves as the depositor, under code that is correct to the last byte. Later they refund it out of other users' funds.

So compare the **transaction that created it**:

1. **It created this very address,** and an ordinary account sent it. On Ethereum its `to` is empty ([ethereum.org](https://ethereum.org/en/developers/docs/transactions/)) and its receipt names the address ([receipt.yaml](https://github.com/ethereum/execution-apis/blob/main/src/schemas/receipt.yaml)). On Tron it is a `CreateSmartContract` transaction ([smart_contract.proto:48-72](https://github.com/tronprotocol/java-tron/blob/d0c6f76fc811345e82d0567b61f4528156345ab5/protocol/src/main/protos/core/contract/smart_contract.proto#L48-L72)).
2. **Its data is the published creation code, followed by the published values,** byte for byte, and nothing else. Build the code from the published source with the published compiler and settings. On Tron the values are at the end of `bytecode` ([TransactionBuilder.ts:858-859](https://github.com/tronprotocol/tronweb/blob/v6.0.0/src/lib/TransactionBuilder/TransactionBuilder.ts#L858-L859)).
3. **The values are right:** the root key is the one the token contract was made with, `requester` is this requester, and the limits are what was announced. If inactivity recovery was built in, also the committee, and that the inactivity period and the notice period are 180 and 30 days, in seconds.
4. **The token contract names it:** its `lockbox` is this address.

If all of this holds, the code, the fixed values, the limits and the empty balances are as published, and since the lockbox has no way to change its code, they stay so. A lockbox that was created by another contract can be honest, but it is harder to check. We propose not to use one.

The [local tests](../experiments/lockbox-contracts/README.md) create the lockbox from the published source. No real creation transaction has been checked, and no tool for it is written.

## 8. Invariants common to both designs

Each design proves its own rules on its own page. These are shared:

- **Each minted deposit is recorded permanently** ([decision 8](adr/0008-record-every-minted-deposit.md)).
- **The requester can always become small enough to be read, and no called circuit uses a witness:** [common invariants](designs/shared.md#common-invariants).
- **The Signer is an argument, never fixed,** so a new address for Sig Network's Signer ([N6](open-questions.md#for-sig-network)) cannot end a bridge.

## 9. Risks

In order of concern. The [threat model](threat-model.md) has all of them.

| Risk | Both designs | What would lower it |
|---|---|---|
| Sig Network stops, or stops signing for **key version 2**, the only one it accepts for requests like these ([kdf.rs:79-89](https://github.com/sig-net/mpc/blob/bacdc5473790b499ef2ed9f7a217acfaa1e892a1/signet-crypto/src/kdf.rs#L79-L89), [lib.rs:21-30](https://github.com/sig-net/mpc/blob/bacdc5473790b499ef2ed9f7a217acfaa1e892a1/signet-primitives/src/lib.rs#L21-L30)) | credited funds are lost; in mpc-custody, pending deposits too | a promise with a notice period ([N1](open-questions.md#for-sig-network)); a second signing network ([A1](open-questions.md#for-anyone)) |
| Sig Network's key is stolen | all the funds | knowing how many nodes sign, and who runs them ([N3](open-questions.md#for-sig-network)) |
| Midnight stops accepting old circuits | bridged funds are locked | an answer to [M1](open-questions.md#for-midnight) |
| A fault in contracts no one can change | up to all the funds | audits; low limits at first |
| Three proofs in one transaction turn out impractical in a wallet | no one can use it | trying it early ([M2, M3](open-questions.md#for-midnight)) |

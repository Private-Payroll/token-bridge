# Architecture: what both designs share

Two designs are proposed: [lockbox](designs/lockbox/README.md) and [mpc-custody](designs/mpc-custody/README.md). This page holds what is the same in both. Fields, circuits and bytes that are the same in both are in [shared.md](designs/shared.md), and each design's own pages hold the rest. Words are explained in the [glossary](glossary.md).

**Nothing described here is deployed, and neither design is chosen.** What we say about other people's systems was read in their public code at the commits linked beside each claim, on 26 December 2026. Code shows what a commit does. It does not show which release somebody's nodes run, or how they are set up. Where that matters there is an [open question](open-questions.md).

1. [Goals](#1-goals)
2. [Limits we have to live with](#2-limits-we-have-to-live-with)
3. [Who is outside, who is inside](#3-who-is-outside-who-is-inside)
4. [The parts](#4-the-parts)
5. [How a request travels](#5-how-a-request-travels)
6. [What crosses every border](#6-what-crosses-every-border)
7. [How a bridge is deployed and paired](#7-how-a-bridge-is-deployed-and-paired)
8. [What must stay true in both designs](#8-what-must-stay-true-in-both-designs)
9. [Risks](#9-risks)

## 1. Goals

In this order. The full list, with what is not asked, is in the [requirements](requirements.md).

1. **No token without a dollar behind it,** and no withdrawal paid twice.
2. **Nobody holds a key.** Not whoever wrote, deployed or runs it.
3. **Never stuck** while the messenger works.
4. **Anyone can finish** every step from public information.
5. **What the design cannot do is written down.**

## 2. Limits we have to live with

| Limit | Where it comes from | What it forces |
|---|---|---|
| A Midnight contract cannot see another network | it runs on Midnight | somebody has to report. Both designs use one messenger, [Sig Network](https://github.com/sig-net/mpc) |
| With one messenger, *never stuck*, *never paid twice* and *the messenger may fall silent* cannot all hold | [an argument, not a source](requirements.md#a-limit-no-design-here-escapes) | each design says what is lost |
| The messenger's nodes read the **whole state** of the contract that asks, and ignore it above 7 MiB | [transport.rs:18-22](https://github.com/sig-net/mpc/blob/bacdc5473790b499ef2ed9f7a217acfaa1e892a1/chain-signatures/chain-midnight/src/rpc/transport.rs#L18-L22), [indexer.rs:434-441](https://github.com/sig-net/mpc/blob/bacdc5473790b499ef2ed9f7a217acfaa1e892a1/chain-signatures/chain-midnight/src/indexer.rs#L434-L441) | the contract that asks keeps nothing for ever: [decision 1](adr/0001-two-contracts-on-midnight.md) |
| A transaction that worked, and whose return does not fit what the request declared, is **never answered** | [ops.rs:667-687](https://github.com/sig-net/mpc/blob/bacdc5473790b499ef2ed9f7a217acfaa1e892a1/chain-signatures/node/src/stream/ops.rs#L667-L687), [integration guide](https://github.com/sig-net/midnight-integration/blob/9f7aae02a4d880b6d947bd551c96bf68fac9dbdb/README.md?plain=1#L106) | only calls whose return always fits: [decision 4](adr/0004-act-on-the-outcome-never-on-returned-data.md) |
| A contract without a maintenance authority can never change | [state.rs:975-980](https://github.com/midnightntwrk/midnight-ledger/blob/80cdb4c8ef8fd392e805aacd6c8c8e1e61e907cd/onchain-state/src/state.rs#L975-L980), [verify.rs:1922-1949](https://github.com/midnightntwrk/midnight-ledger/blob/80cdb4c8ef8fd392e805aacd6c8c8e1e61e907cd/ledger/src/verify.rs#L1922-L1949); what an upgrade may do to it: [Midnight docs, contract updatability](https://docs.midnight.network/guides/making-decision-on-contract-updatability) | no repair, and an end if Midnight stops accepting its circuits. New contracts cannot take over, because the outside addresses come from the old one |
| A circuit called by another contract may not use a witness | [compact-reference.mdx:820-827](https://github.com/LFDT-Minokawa/compact/blob/60d8bf03033698ffcad47d905f861fcfae639859/doc/compact-reference.mdx?plain=1#L820-L827), [contract.ts:545-556](https://github.com/LFDT-Minokawa/compact/blob/60d8bf03033698ffcad47d905f861fcfae639859/runtime/src/contract.ts#L545-L556) | everything a called circuit needs is an argument |
| One proof for each call, all in one transaction | [Passport, findings 1, 2 and 4](https://github.com/midnightntwrk/passport/blob/49e4173acfd71750f61d322b181ccaa89b56edb2/experiments/cross-contract-calls/FINDINGS.md?plain=1#L36-L77) | a request costs three proofs |

## 3. Who is outside, who is inside

```mermaid
flowchart TB
    subgraph outside["Outside the system"]
        P["Person"]
        App["Any application"]
        Iss["Token issuers"]
    end
    subgraph mid["Midnight"]
        A["Asker"]
        T["Token contract"]
        SG["Sig Network's Signer and Responder"]
    end
    MPC["Sig Network's nodes"]
    subgraph out["Ethereum or Tron"]
        TK["USDC or USDT contract"]
        AD["The bridge's addresses"]
        LB["Lockbox (one design only)"]
    end
    P --> App
    App -->|"calls"| A
    App -->|"calls"| T
    A -->|"calls"| T
    A -->|"calls"| SG
    SG -->|"events"| MPC
    MPC -->|"signatures and answers"| SG
    App -->|"carries signed transactions"| AD
    AD --> TK
    AD --> LB
    LB --> TK
    MPC -->|"watches"| out
    Iss -->|"may freeze or change"| TK
```

**Inside:** the asker, the token contract, the addresses derived for them, and in one design the lockbox. **Outside, and trusted with something:** Sig Network, Midnight, the outside network, the tokens' issuers. **Outside, and trusted with nothing:** applications, whoever deploys, us. The [threat model](threat-model.md#who-is-trusted-and-with-what) says what each trust is worth.

The nodes never broadcast the outside transaction ([integration guide](https://github.com/sig-net/midnight-integration/blob/9f7aae02a4d880b6d947bd551c96bf68fac9dbdb/README.md?plain=1#L52)). They sign and watch, and anybody carries it to the outside network and pays for it there.

## 4. The parts

| Part | What it may do | What it may never do |
|---|---|---|
| **Asker** (Compact) | take an order from its one token contract, store it as a request, have it signed, forget it after an hour | decide anything; create or hold a token; keep a permanent record |
| **Token contract** (Compact) | create the token on a signed answer, take tokens in, give orders, keep the permanent records | call another contract; have anything signed itself |
| **The bridge's addresses** (outside) | exactly what an order says | act without a request the asker announced |
| **Lockbox** (Solidity, [lockbox](designs/lockbox/README.md) only) | hold deposits, give back what is not counted, pay each withdrawal once | act for anybody but a depositor or the bridge's addresses |

One pair of Midnight contracts serves one outside network ([decision 7](adr/0007-one-bridge-for-each-outside-network.md)). The token is an ordinary public token that any contract can use ([decision 6](adr/0006-an-ordinary-public-token.md)).

**What Midnight gives.** A token's kind is fixed by the contract that creates it and 32 bytes it chooses, so no other contract can create the same kind ([standard-library.compact:118-120](https://github.com/LFDT-Minokawa/compact/blob/60d8bf03033698ffcad47d905f861fcfae639859/compiler/standard-library.compact#L118-L120), [standard-library.compact:298-311](https://github.com/LFDT-Minokawa/compact/blob/60d8bf03033698ffcad47d905f861fcfae639859/compiler/standard-library.compact#L298-L311)). Outside addresses can be worked out inside a circuit ([standard-library.compact:498-505](https://github.com/LFDT-Minokawa/compact/blob/60d8bf03033698ffcad47d905f861fcfae639859/compiler/standard-library.compact#L498-L505)).

**What Sig Network gives.** Anybody's contract may ask: the Signer keeps nothing and checks nobody ([signet-signer.compact:30-43](https://github.com/sig-net/midnight-integration/blob/9f7aae02a4d880b6d947bd551c96bf68fac9dbdb/packages/signet-signer/src/signet-signer.compact#L30-L43)). For each pair of contract and path there is one key ([kdf.rs:122-155](https://github.com/sig-net/mpc/blob/bacdc5473790b499ef2ed9f7a217acfaa1e892a1/signet-crypto/src/kdf.rs#L122-L155)), and only that contract can have it used: the nodes work out who called, and drop a request that names another ([indexer.rs:391-409](https://github.com/sig-net/mpc/blob/bacdc5473790b499ef2ed9f7a217acfaa1e892a1/chain-signatures/chain-midnight/src/indexer.rs#L391-L409), [convert.rs:34-41](https://github.com/sig-net/mpc/blob/bacdc5473790b499ef2ed9f7a217acfaa1e892a1/chain-signatures/chain-midnight/src/convert.rs#L34-L41)). The Signer's address and the root key are published for each Midnight network ([constants.ts:92-152](https://github.com/sig-net/midnight-integration/blob/9f7aae02a4d880b6d947bd551c96bf68fac9dbdb/packages/signet-midnight/src/constants.ts#L92-L152)).

## 5. How a request travels

Every request in both designs takes this path. Where the designs differ is what the order says and what the answer is used for.

```mermaid
sequenceDiagram
    autonumber
    participant X as Anyone
    participant A as Asker
    participant T as Token contract
    participant SG as Signer contract
    participant N as Sig Network's nodes
    participant R as Responder contract
    participant O as Outside network
    rect rgb(128, 128, 128, 0.08)
        Note over X,SG: one Midnight transaction, three proofs
        X->>A: ask
        A->>T: the circuit of the same name
        T-->>A: an order
        A->>A: stores the request
        A->>SG: signBidirectional(id, where to look)
        SG-->>N: event
    end
    Note over N: when final on Midnight
    N->>A: reads the asker's whole state at that block
    N->>R: signature
    R-->>X: event
    X->>O: the signed transaction, and money for its fee
    N->>O: watches
    Note over N,O: when final outside
    N->>R: answer: executed, failed or unviable
    R-->>X: event
    X->>T: the answer
    T->>T: checks its signature, then acts
```

- **The nodes look only at final blocks,** on Midnight ([indexer.rs:787](https://github.com/sig-net/mpc/blob/bacdc5473790b499ef2ed9f7a217acfaa1e892a1/chain-signatures/chain-midnight/src/indexer.rs#L787)), Ethereum ([finalized_head.rs:224-228](https://github.com/sig-net/mpc/blob/bacdc5473790b499ef2ed9f7a217acfaa1e892a1/chain-signatures/chain-ethereum/src/finalized_head.rs#L224-L228)) and Tron ([client.rs:98-113](https://github.com/sig-net/mpc/blob/bacdc5473790b499ef2ed9f7a217acfaa1e892a1/chain-signatures/chain-tron/src/client.rs#L98-L113)).
- **The request is read at the block it was announced in** ([indexer.rs:411-416](https://github.com/sig-net/mpc/blob/bacdc5473790b499ef2ed9f7a217acfaa1e892a1/chain-signatures/chain-midnight/src/indexer.rs#L411-L416)), so removing it later takes nothing away.
- **Three outcomes** ([attestation.rs:6-13](https://github.com/sig-net/mpc/blob/bacdc5473790b499ef2ed9f7a217acfaa1e892a1/chain-signatures/primitives/src/attestation.rs#L6-L13)). *Unviable* means it can never land: on Ethereum because another request's transaction took its nonce ([ops.rs:546-570](https://github.com/sig-net/mpc/blob/bacdc5473790b499ef2ed9f7a217acfaa1e892a1/chain-signatures/node/src/stream/ops.rs#L546-L570); if a transaction the nodes do not know took it, they answer nothing), on Tron because it expired unseen ([expiry.rs:57-66](https://github.com/sig-net/mpc/blob/bacdc5473790b499ef2ed9f7a217acfaa1e892a1/chain-signatures/chain-tron/src/expiry.rs#L57-L66), [expiry.rs:446-461](https://github.com/sig-net/mpc/blob/bacdc5473790b499ef2ed9f7a217acfaa1e892a1/chain-signatures/chain-tron/src/expiry.rs#L446-L461)).
- **An answer is checked by its signature alone,** over the id, the block, the outcome and the length and hash of the output ([Signet.compact:420-465](https://github.com/sig-net/midnight-integration/blob/9f7aae02a4d880b6d947bd551c96bf68fac9dbdb/packages/signet-midnight/src/Signet.compact#L420-L465)). Anyone may post one, and a false one fails the check.

## 6. What crosses every border

| From | To | What | Who can read it | Who can stop it |
|---|---|---|---|---|
| Person | Asker, token contract | amounts, outside addresses, Midnight addresses | everybody | nobody but Midnight |
| Asker | Token contract | the same, between the two calls | only a commitment is published ([Passport, finding 7](https://github.com/midnightntwrk/passport/blob/49e4173acfd71750f61d322b181ccaa89b56edb2/experiments/cross-contract-calls/FINDINGS.md?plain=1#L111-L121)); the values appear in the request anyway | |
| Asker | Signer, then the nodes | the request | everybody | the nodes, by staying silent |
| Nodes | Responder, then anyone | signatures and answers | everybody | the nodes |
| Anyone | Outside network | signed transactions, fee money | everybody | the outside network |
| Outside network | Nodes | final blocks | everybody | whoever runs the endpoint a node uses ([N2](open-questions.md#for-sig-network)) |

**Nothing here is private.** Both designs show the outside address, the amount and the Midnight address together. Making the token private is a later, separate step.

## 7. How a bridge is deployed and paired

The asker comes first, because the outside addresses are worked out from its address. In the lockbox design the lockbox is next, made with that address. Then the token contract, made with the addresses of what is there already. Last, the asker is told its one token contract, once. No key is made, no address has to be guessed, and nobody keeps a right. The steps are in each design: [mpc-custody](designs/mpc-custody/contracts.md#how-the-pair-is-made), [lockbox](designs/lockbox/contracts.md#how-the-three-are-made).

**Which networks.** A node set up for Ethereum serves one Ethereum network and refuses requests for another ([config.rs:192-227](https://github.com/sig-net/mpc/blob/bacdc5473790b499ef2ed9f7a217acfaa1e892a1/chain-signatures/chain-ethereum/src/config.rs#L192-L227), [ops.rs:57-63](https://github.com/sig-net/mpc/blob/bacdc5473790b499ef2ed9f7a217acfaa1e892a1/chain-signatures/node/src/stream/ops.rs#L57-L63)). One that is not set up for Ethereum does not check ([mod.rs:914-919](https://github.com/sig-net/mpc/blob/bacdc5473790b499ef2ed9f7a217acfaa1e892a1/chain-signatures/node/src/cli/mod.rs#L914-L919)). For Tron it can be set to mainnet, Nile or a local network ([config.rs:10-31](https://github.com/sig-net/mpc/blob/bacdc5473790b499ef2ed9f7a217acfaa1e892a1/chain-signatures/chain-tron/src/config.rs#L10-L31)). A node with no Tron connection still signs Tron requests, and cannot answer them until it has one ([mod.rs:922-928](https://github.com/sig-net/mpc/blob/bacdc5473790b499ef2ed9f7a217acfaa1e892a1/chain-signatures/node/src/cli/mod.rs#L922-L928)). Which networks the live nodes serve is [N2](open-questions.md#for-sig-network). USDC is not made on Tron any more ([Circle](https://www.circle.com/blog/circle-is-discontinuing-support-for-usdc-on-the-tron-blockchain)), so there the token is USDT.

### Checking a bridge before using it

Midnight accepts any first state for a contract, whoever made it. A dishonest deployer can put the right circuits over a state in which every named value is right and one more thing is there: his own answer key, or a withdrawal nobody made. Everything looks right, and the money is his whenever he likes. **But a contract's address is a hash** of its whole first state and a nonce, and that state includes every circuit's verifier key and the maintenance authority ([structure.rs:3024-3028](https://github.com/midnightntwrk/midnight-ledger/blob/80cdb4c8ef8fd392e805aacd6c8c8e1e61e907cd/ledger/src/structure.rs#L3024-L3028), [state.rs:975-980](https://github.com/midnightntwrk/midnight-ledger/blob/80cdb4c8ef8fd392e805aacd6c8c8e1e61e907cd/onchain-state/src/state.rs#L975-L980)). So one calculation finds all of this at once.

Anybody can check, and everybody should once, or an application for them:

1. **Work out the address of each contract on Midnight,** and compare it with the bridge's. Build the contract from the published source, run its constructor on the published values, with no maintenance authority, add the deployment's published nonce, and hash. If the address is the same, the circuits, the first state and the missing authority are all as published. If not, do not use it. Midnight's own tools add an authority unless told not to ([Midnight docs, contract updatability](https://docs.midnight.network/guides/making-decision-on-contract-updatability)), and this shows it.
2. **The published values are right:** the root key is the one Sig Network publishes for this Midnight network; the chain id; in mpc-custody the token list, with what each token returns and its smallest amount; in the lockbox design the lockbox's address.
3. **They belong together:** the asker names this token contract, **and** the token contract names this asker.
4. **In the lockbox design, the lockbox too:** see [below](#checking-the-lockbox).

We read this calculation in the ledger's code. We have no tool for it yet, and have not run it ([M8](open-questions.md#for-midnight)).

Both directions of the third point matter. A wrong pair cannot have anything signed. But a second token contract that names a real bridge's asker accepts the real answers and creates look-alike tokens: another kind, with nothing behind them.

### Checking the lockbox

Ethereum and Tron have the same trap in another form. The code at an address can be read and compared, and that is **not enough:** a contract is made by running other code first, and that code can leave anything in its storage. A dishonest one would leave a deposit that nobody made, with himself as the depositor, under code that is right to the last byte. Later he refunds it out of other people's money.

So compare the **transaction that created it**:

1. **It created this very address,** and an ordinary account sent it. On Ethereum its `to` is empty ([ethereum.org](https://ethereum.org/en/developers/docs/transactions/)) and its receipt names the address ([receipt.yaml](https://github.com/ethereum/execution-apis/blob/main/src/schemas/receipt.yaml)). On Tron it is a `CreateSmartContract` transaction ([smart_contract.proto:48-72](https://github.com/tronprotocol/java-tron/blob/d0c6f76fc811345e82d0567b61f4528156345ab5/protocol/src/main/protos/core/contract/smart_contract.proto#L48-L72)).
2. **Its data is the published creation code, followed by the published values,** byte for byte, and nothing else. Build the code from the published source with the published compiler and settings. On Tron the values stand at the end of `bytecode` ([TransactionBuilder.ts:858-859](https://github.com/tronprotocol/tronweb/blob/v6.0.0/src/lib/TransactionBuilder/TransactionBuilder.ts#L858-L859)).
3. **The values are right:** the root key is the one the token contract was made with, `asker` is this asker, and the limits are what was announced. If the rescue was built in, also the committee, and that the two waits are 180 and 30 days, in seconds.
4. **The token contract names it:** its `lockbox` is this address.

If all of this holds, the code, the fixed values, the limits and the empty books are as published, and since the lockbox has no way to change its code, they stay so. A lockbox that was created by another contract can be honest and is harder to check. We propose not to use one.

The [local run](../experiments/lockbox-contracts/README.md) creates the lockbox from the published source. No check of a real creating transaction has been made, and no tool for it is written.

## 8. What must stay true in both designs

Each design proves its own rules on its own page. These are shared:

- **Each used deposit is remembered for ever** ([decision 8](adr/0008-remember-every-used-deposit.md)).
- **The asker can always become small enough to be read, and no called circuit uses a witness:** [two rules that both keep](designs/shared.md#two-rules-that-both-keep).
- **The Signer is an argument, never fixed,** so a new address of theirs ([N6](open-questions.md#for-sig-network)) cannot end a bridge.

## 9. Risks

In the order we would worry about them. The [threat model](threat-model.md) has all of them.

| Risk | Both designs | What would lower it |
|---|---|---|
| The messenger stops, or stops signing for **key version 2**, the only one it accepts for requests like these ([kdf.rs:79-89](https://github.com/sig-net/mpc/blob/bacdc5473790b499ef2ed9f7a217acfaa1e892a1/signet-crypto/src/kdf.rs#L79-L89), [lib.rs:21-30](https://github.com/sig-net/mpc/blob/bacdc5473790b499ef2ed9f7a217acfaa1e892a1/signet-primitives/src/lib.rs#L21-L30)) | counted money is lost; in mpc-custody what is not counted too | a promise with a notice period ([N1](open-questions.md#for-sig-network)); a second messenger ([A1](open-questions.md#for-anyone)) |
| The messenger's key is stolen | all the money | knowing how many nodes sign, and who runs them ([N3](open-questions.md#for-sig-network)) |
| Midnight stops accepting old circuits | what is across is stuck | an answer to [M1](open-questions.md#for-midnight) |
| A fault in contracts nobody can change | up to all the money | audits; a small start |
| Three proofs in one transaction turn out impractical in a wallet | nobody can use it | trying it early ([M2, M3](open-questions.md#for-midnight)) |

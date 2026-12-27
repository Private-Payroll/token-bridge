# lockbox: contracts

Two contracts in Compact on Midnight, and one in Solidity on the external chain: the **lockbox**. There is one set of three for each external chain. The Solidity source is the same for Ethereum and for Tron, and [what differs there](#differences-between-ethereum-and-tron) is about the network around it.

The code this page describes is in [experiments/lockbox-contracts](../../../experiments/lockbox-contracts/). All three contracts run together in local tests. They have never been proved, deployed or audited, and they are not ready for use. Where this page and that code differ, one of them is wrong: please open an issue.

**Read [what both designs share](../shared.md#table-conventions) first:** how to read the tables, the requester and its `pair`, request circuits and `prune`, the types `Order` and `TxFields`, and what to pass in them. This page has the rest.

- [Deployment](#deployment)
- [The lockbox](#the-lockbox)
- [Differences between Ethereum and Tron](#differences-between-ethereum-and-tron)
- [Non-standard tokens](#non-standard-tokens)
- [The requester](#the-requester)
- [The token contract](#the-token-contract)
- [Concurrent use](#concurrent-use)
- [The one-time addresses](#the-one-time-addresses)
- [Circuit sizes](#circuit-sizes) and [gas costs](#gas-costs)
- [**Option: inactivity recovery**](#option-inactivity-recovery). Not part of the design

## Deployment

| Step | Who | What | If it goes wrong |
|---|---|---|---|
| 1 | the deployer | deploys the requester, with no maintenance authority ([how](../../architecture.md#verifying-a-bridge-before-use)) | discard it |
| 2 | the deployer | creates the lockbox, in a plain transaction from an ordinary account, with the root key, the requester's address and the limits | discard both |
| 3 | the deployer | deploys the token contract, with no maintenance authority and with the requester's address, the root key, the chain id and the lockbox's address | discard it and deploy again |
| 4 | anyone | `requester.pair(token contract)` | if a third party paired another contract first, discard all three. No funds are at risk yet |
| 5 | the deployer | publishes the source with the compiler's version and settings, the values of steps 2 and 3, the nonces of steps 1 and 3, and the hash of the transaction of step 2 | without them no one can check, and no one should use it |
| 6 | everybody who will use it | checks the three, as [architecture.md](../../architecture.md#verifying-a-bridge-before-use) says | do not use it |

No key is made at any step, and no address has to be known before its contract exists. The lockbox needs only the requester's address, because the addresses that may order something from it are [derived from that](#deriveaddress). The deployer has no power afterwards **only if** step 6 was done.

The token contract has six verifier keys of at most 2,745 bytes, fewer than [mpc-custody's nine](../mpc-custody/contracts.md#deployment), so one deployment should hold it. It has never been deployed.

## The lockbox

Solidity 0.8.30, optimizer on with 200 runs, EVM version `paris`, so that the code has no instruction newer than that. No owner, no upgrade, no pause, no delegate call, and no function except `deposit` accepts ETH or TRX.

### State

| Slot | Field | Type | Size | Written by |
|---|---|---|---|---|
| code | `rootX`, `rootV` | `uint256`, `uint8`, immutable: the root key's `x`, and 27 if its `y` is even or 28 if odd | in the code | the constructor |
| code | `requester` | `bytes32`, immutable: the requester's address on Midnight. Its 64 hexadecimal characters are kept beside it | in the code | the constructor |
| code | `defaultLimit` | `uint256`, immutable: the limit of every token that has none of its own | in the code | the constructor |
| 0, bytes 0 to 7 | `nextDepositId` | `uint64`: the deposit id of the next deposit | 8 | `deposit` |
| 0, byte 8 | `entered` | `bool`, private: a function is running | 1 | `deposit`, `refund`, `credit` and `pay` |
| 1 | `tokenLimit` | `mapping(address => uint256)`: a token's own limit on its credited funds | 32 for each | the constructor |
| 2 | `deposits` | `mapping(uint64 => Deposit)`, below | 128 for each | `deposit`, `credit`; `refund` removes |
| 3 | `totalPending` | `mapping(address => uint256)`: for each token, the amount that is pending: deposited and not yet credited | 32 for each token | `deposit`, `refund`, `credit` |
| 4 | `totalCredited` | `mapping(address => uint256)`: for each token, the amount that is credited and still in the lockbox | 32 for each token | `credit`, `pay` |
| 5 | `withdrawalPaid` | `mapping(bytes32 => bool)`: the withdrawals that were paid | 32 for each | `pay`. **Never removed** |

```solidity
enum State { None, Pending, Credited }

struct Deposit {        // four slots
    address token;      // slot 0, bytes 0 to 19
    uint64 amount;      // slot 0, bytes 20 to 27: the amount received, not the amount sent
    State state;        // slot 0, byte 28
    address depositor;  // slot 1: the only one who can refund it
    address creditAddress; // slot 2: the bridge's one-time address that has to send the first credit
    bytes32 to;         // slot 3: a Midnight address
}
```

Every field but `entered` can be read by name. `State.None` stands for a deposit that was never made and for one that was refunded.

### Lockbox interface

```solidity
constructor(uint256 x, uint8 v, bytes32 requester_, address[] memory tokens, uint256[] memory limits, uint256 defaultLimit_)

function deposit(address token, uint256 amount, bytes32 to, bytes32 path) external payable returns (uint64 depositId);
function refund(uint64 depositId, address destination) external;
function credit(address token, uint64 amount, bytes32 to, uint64 depositId, uint64 deadline) external returns (bool);
function pay(address token, uint64 amount, address destination, bytes32 withdrawalId, bytes32 path) external returns (bool);

function deriveAddress(bytes32 path) public view returns (address);
function limitOf(address token) public view returns (uint256);
// and a reader for each public field: nextDepositId, tokenLimit, deposits, totalPending, totalCredited, withdrawalPaid, rootX, rootV, requester, defaultLimit

event Deposited(uint64 indexed depositId, address indexed token, uint64 amount, bytes32 to, address depositor, address creditAddress);
event Refunded(uint64 indexed depositId, address destination);
event Credited(uint64 indexed depositId);
event WithdrawalPaid(bytes32 indexed withdrawalId, address indexed token, uint64 amount, address destination);
```

**Three rules for all four functions that write.** First, check 0 of each is that none of them is already running: `reentrant call`. Second, a revert undoes everything, including any ETH or TRX sent. Third, what a token **returns** is never looked at, only whether its call failed: USDT returns nothing on Ethereum ([Etherscan, verified source](https://etherscan.io/token/0xdac17f958d2ee523a2206206994597c13d831ec7#code)) and "false" on Tron after a transfer that worked ([Sig Network's Tron example](https://github.com/sig-net/midnight-examples/blob/fe064a6d59a191c7265af1ca4aab357e2d0a4bc8/examples/tron-vault/docs/deposit.md?plain=1#L54-L61)). What really happened is read from the lockbox's own balance.

### Lockbox constructor

| | |
|---|---|
| 1 | the requester's address is not empty: `requester not set` |
| 2 | as many limits as tokens: `length mismatch` |
| 3 | no named token is the zero address, is named twice or has a limit of 0: `zero or duplicate token` |
| 4 | the root key is a point of the curve, tried with one derivation: `invalid root key` |
| Writes | the four values in the code, and `tokenLimit` |

**Constructor values,** as we propose them. None of them can ever be changed:

| Value | |
|---|---|
| root key | the published one for the Midnight network the requester is on ([both](../shared.md#sig-networks-keys-and-contracts)), **never** the one of the worked example |
| named tokens | USDC `a0b86991c6218b36c1d19d4a2e9eb0ce3606eb48` and USDT `dac17f958d2ee523a2206206994597c13d831ec7` on Ethereum, USDT `a614f803b6fd780986a42c78ec9c7f77e6ded13c` on Tron (`TR7NHqjeKQxGTCi8q8ZY4pL8otSzgjLj6t`), as [Circle](https://developers.circle.com/stablecoins/usdc-contract-addresses) and [Tether](https://tether.to/en/supported-protocols/) publish them |
| their limits | the loss that those who start a bridge are ready to accept, in the token's smallest unit |
| the default limit | 0, if only the named tokens are to be accepted: `deposit` then reverts for every other token |

**What it cannot check, and users must:** that the root key and the requester are the right ones. With a wrong one no one can order anything, and every deposit can only be refunded.

### `deposit`

| | |
|---|---|
| Who | anyone. They first let the lockbox spend `amount` of the token, with the token's own `approve` |
| 1 | `to` is not empty: `recipient not set` |
| 2 | the token has a [limit](#lockbox-constructor) above 0: `unsupported token` |
| 3 | the lockbox holds at least all that is pending and credited of this token: `insufficient backing` |
| 4 | the token's `transferFrom(caller, lockbox, amount)` does not fail: `token call failed` |
| 5 | the lockbox's balance rose: `no tokens received` |
| 6 | by at most 2^64 - 1: `amount exceeds uint64` |
| 7 | the ETH or TRX sent along, if any, was accepted by the one-time address: `gas transfer failed` |
| Writes | `nextDepositId`, `deposits[depositId]` with the amount **received** and with `creditAddress = deriveAddress(path)`, `totalPending` |
| Returns | the deposit id. The first is 0 |
| Event | `Deposited`. A wallet reads the deposit id and the received amount from it, or later from `deposits(depositId)`, and passes exactly these to `requestCredit` and `mint` |

- **`to` is not checked further.** With a wrong Midnight address, the funds are lost once the bridged token is minted to it. Until the deposit is credited, the depositor can refund it.
- **`path`** is the [credit path](messages.md#paths) of the secret that will be used in [`requestCredit`](#requestcredit). The lockbox works its address out, so it is always an address of the bridge, and no deposit can be credited without Sig Network. With a wrong path no one can have the deposit credited, and the depositor refunds it. The ETH or TRX sent along is then lost.
- **How much ETH or TRX to send along:** the fee of one order, [`gasLimit * maxFeePerGas`](../shared.md#choosing-the-transaction-fields) on Ethereum and `feeLimit` on Tron. Later orders of the same address use what is left.
- **Checks 2 and 3 protect the depositor,** whose deposit could never be credited, or would pay for an old loss.
- **An address with no contract as `token`** fails with no message.
- **An NFT is not a supported token.** Its `transferFrom` has the same name and form, so one could be deposited, but the `transfer` that a refund needs does not exist there. With a default limit above 0 such a deposit would be lost, so a bridge like that needs an application that offers only tokens it knows.

### `refund`

| | |
|---|---|
| Who | the address that made the deposit |
| 1 | the deposit is pending: `deposit not pending` |
| 2 | the caller made it: `caller is not the depositor` |
| 3 | `destination` is neither the zero address nor the lockbox: `invalid destination` |
| 4 | the token's `transfer(destination, amount)` does not fail: `token call failed` |
| 5 | the lockbox's balance fell by exactly the amount: `transfer amount mismatch` |
| Writes | removes the deposit, `totalPending`. Its deposit id is never used again |
| Returns | nothing |
| Event | `Refunded` |

A refund needs no one else and has no deadline. If the token refuses one address, the depositor names another.

### `credit`

Credits a deposit: from then on it backs the bridged token.

| | |
|---|---|
| Who | the first time, the deposit's own one-time address. After that anyone |
| 1 | there is such a deposit: `unknown deposit` |
| 2 | token, amount and Midnight address are the deposit's: `deposit mismatch` |
| 3 | if it is credited already, it returns "true" here and changes nothing. The rest is only for the first time |
| 4 | the caller is the deposit's `creditAddress`: `caller is not the credit address` |
| 5 | the block's time is at most `deadline`, in seconds: `order expired` |
| 6 | the lockbox holds at least all that is pending and credited of this token: `insufficient backing` |
| 7 | the token's credited funds, including this deposit, are at most its limit: `limit exceeded` |
| Writes | the deposit's state, `totalPending`, `totalCredited` |
| Returns | true |
| Event | `Credited`, the first time |

- **Why it can be called again.** A lost attestation is replaced by requesting the credit again, from any address, with new fees. The second call succeeds because it stops after checks 1 to 3, so there is a new attestation to give.
- **The call names the token, the amount, the Midnight address and the deposit id,** so the attestation for it says which deposit was credited.
- **Why it has a deadline.** A signed order is public, and anyone can send it. Without a deadline, one that never landed could credit a deposit years later, when Sig Network is gone and the depositor meant to refund it. The token contract lets no one order a deadline [more than a day ahead](#requestcredit). An expired order is requested again.
- **Why it looks at the balance.** If an issuer destroyed part of the funds in the lockbox, newly deposited funds would pay for that loss. So while any funds are missing, nothing new is credited and no deposit is accepted. Pending deposits can be refunded, and lost attestations can still be replaced. Anyone can end this state by sending the missing amount.

### `pay`

| | |
|---|---|
| Who | any address of the bridge: the one that `path` leads to |
| 1 | the caller is `deriveAddress(path)`: `caller is not the bridge` |
| 2 | this withdrawal id was not paid: `already paid` |
| 3 | the amount is above 0 and at most what is credited of this token: `amount exceeds credited balance` |
| 4 | `destination` is neither the zero address nor the lockbox: `invalid destination` |
| 5 | the token's `transfer(destination, amount)` does not fail: `token call failed` |
| 6 | the lockbox's balance fell by exactly the amount: `transfer amount mismatch` |
| 7 | at least all that is pending of this token is still there: `would use pending funds` |
| Writes | `withdrawalPaid[withdrawalId]`, `totalCredited` |
| Returns | true |
| Event | `WithdrawalPaid` |

The lockbox knows nothing of Midnight. It pays whatever an address of the bridge orders, and the bridge orders only what is [on record](#withdraw).

### `deriveAddress`

The address that Sig Network derives for the requester and a path ([the formula](../shared.md#addresses-and-keys)), computed with the chain's own `ecrecover`. That function computes `(s * R - h * G) / r`. Given `r = s = Root.x` and `h = -Root.x * e`, it returns the address of `Root + e * G`, which is the wanted key. So the lockbox needs no list of addresses, and no one has to register one.

It returns the zero address if there is no such key. No transaction comes from there, so `pay` reverts.

## Differences between Ethereum and Tron

The source and the bytecode are the same. The following differ around them:

| | Ethereum | Tron |
|---|---|---|
| the native currency sent with `deposit` | ETH, in wei | TRX, in sun |
| a one-time address that never held anything | needs nothing | the TRX that `deposit` sends creates the account ([Program.java:1149-1151](https://github.com/tronprotocol/java-tron/blob/d0c6f76fc811345e82d0567b61f4528156345ab5/actuator/src/main/java/org/tron/core/vm/program/Program.java#L1149-L1151), [Program.java:1965-1973](https://github.com/tronprotocol/java-tron/blob/d0c6f76fc811345e82d0567b61f4528156345ab5/actuator/src/main/java/org/tron/core/vm/program/Program.java#L1965-L1973)), which it needs before it can send. Without it the address stays unusable until someone sends it some TRX |
| `ecrecover` | returns 20 bytes | returns the same 20 with a byte `41` in front ([Hash.java:194-199](https://github.com/tronprotocol/java-tron/blob/d0c6f76fc811345e82d0567b61f4528156345ab5/crypto/src/main/java/org/tron/common/crypto/Hash.java#L194-L199), [PrecompiledContracts.java:706-737](https://github.com/tronprotocol/java-tron/blob/d0c6f76fc811345e82d0567b61f4528156345ab5/actuator/src/main/java/org/tron/core/vm/PrecompiledContracts.java#L706-L737)). Solidity cuts off what is above 20 bytes before it compares or returns an address. The local tests give `ecrecover` Tron's form |
| the signature that `deriveAddress` makes up | accepted: `r` and `s` only have to be between 1 and the curve's order | the same, also with Tron's strict check switched on ([ECKey.java:515-534](https://github.com/tronprotocol/java-tron/blob/d0c6f76fc811345e82d0567b61f4528156345ab5/crypto/src/main/java/org/tron/common/crypto/ECKey.java#L515-L534)) |
| ETH or TRX sent to the lockbox itself | rejected: no function accepts it | rejected when it comes with a call. **A plain transfer of TRX reaches it, and is lost.** Tron's code has a rule against that ([TransferActuator.java:132-156](https://github.com/tronprotocol/java-tron/blob/d0c6f76fc811345e82d0567b61f4528156345ab5/actuator/src/main/java/org/tron/core/actuator/TransferActuator.java#L132-L156)), which is [switched off](https://api.trongrid.io/wallet/getchainparameters): neither `getForbidTransferToContract` nor `getAllowTvmCompatibleEvm` was set on 27 December 2026 |
| the block's time, for `deadline` | seconds | seconds as well ([ProgramInvokeFactory.java:105-106](https://github.com/tronprotocol/java-tron/blob/d0c6f76fc811345e82d0567b61f4528156345ab5/actuator/src/main/java/org/tron/core/vm/program/invoke/ProgramInvokeFactory.java#L105-L106)) |
| what the creator keeps | nothing | three settings of the contract: who pays which part of a call's energy ([UpdateSettingContractActuator.java:107-113](https://github.com/tronprotocol/java-tron/blob/d0c6f76fc811345e82d0567b61f4528156345ab5/actuator/src/main/java/org/tron/core/actuator/UpdateSettingContractActuator.java#L107-L113)), the most of it that the creator pays ([UpdateEnergyLimitContractActuator.java](https://github.com/tronprotocol/java-tron/blob/d0c6f76fc811345e82d0567b61f4528156345ab5/actuator/src/main/java/org/tron/core/actuator/UpdateEnergyLimitContractActuator.java)), and the published interface, which the creator can clear ([ClearABIContractActuator.java](https://github.com/tronprotocol/java-tron/blob/d0c6f76fc811345e82d0567b61f4528156345ab5/actuator/src/main/java/org/tron/core/actuator/ClearABIContractActuator.java)). None touches the code, the state or the funds, and a caller's own energy always counts in full ([VMActuator.java:732-800](https://github.com/tronprotocol/java-tron/blob/d0c6f76fc811345e82d0567b61f4528156345ab5/actuator/src/main/java/org/tron/core/actuator/VMActuator.java#L732-L800)) |
| a call that runs out of what it may use | reverts; the attestation says "failed" | the same |
| a signed `pay` that no one sends | stays valid until its nonce is used | is void after its expiration |
| a signed `credit` that no one sends | fails after `deadline`. If someone sends it, it still uses a fee and the nonce | is void after its expiration or after `deadline` |
| tokens | USDC and USDT, and any other | USDT, and any other. Circle does not issue USDC there any more ([Circle](https://www.circle.com/blog/circle-is-discontinuing-support-for-usdc-on-the-tron-blockchain)) |

**Not tried on Tron:** all of it. The lockbox has run in an Ethereum virtual machine only, once with `ecrecover` changed to Tron's form and once without. That its bytecode runs on Tron, what it costs there, and that the TRX sent as gas funds activates an address, are open ([A6](../../open-questions.md#for-anyone)).

## Non-standard tokens

Any token with a limit above 0 can be deposited. The lockbox cannot tell a standard token from a non-standard one, but keeps the accounting of each token separate, so a non-standard token can harm **its own holders and no one else.**

| The token | What happens |
|---|---|
| returns nothing, or "false" although it worked | nothing: returns are not read |
| says "false" and moves nothing | `deposit`: `no tokens received`. `refund`, `pay`: `transfer amount mismatch` |
| takes a transfer fee | `deposit` records the amount received, so the bridged token is backed. `pay` and `refund` send the full amount, and the user receives it less the fee |
| takes from the sender more than the amount, or a little less, as tokens kept in shares do by rounding | `refund` and `pay` revert: `transfer amount mismatch`. Its funds cannot leave while the token does that, so an application never offers such a token |
| lowers the lockbox's balance: a fee charged over time, or an issuer who destroys funds it has frozen | `totalCredited` is then too high. Payments go on until only the pending funds are left, and the last users to withdraw are not paid. No deposit is accepted or credited any more: `insufficient backing`. Pending deposits are refunded in full. If the issuer took even from those, those who refund first are paid |
| raises the balance | the surplus belongs to no one and stays in the lockbox |
| refuses an address | that payment or refund fails. Another address can be named |
| freezes the lockbox | nothing of that token can leave, not even as a refund |
| calls back during a transfer | `reentrant call` |
| lies about balances | anything can happen to the accounting of its own holders |
| moves more than 2^64 - 1 units at once | `amount exceeds uint64`: send less. A token with 18 decimals fits 18.4 of its units in one deposit |

## The requester

As [both designs have it](../shared.md#the-requester). `requestedAt: Map<RequestId, Uint<64>>` keeps the time and nothing more, because a request here says in plain words whose deposit it is about.

```compact
constructor()

circuit pair(contractRef: TokenContract): [];
circuit requestCredit(
  signer: SignetSigner, now: Uint<64>, token: Bytes<20>, amount: Uint<64>,
  to: UserAddress, depositId: Uint<64>, deadline: Uint<64>, secret: Bytes<32>, fields: TxFields
): RequestId;
circuit withdraw(
  signer: SignetSigner, now: Uint<64>, token: Bytes<20>, amount: Uint<64>,
  destination: Bytes<20>, owner: UserAddress, secret: Bytes<32>, fields: TxFields
): RequestId;
circuit resubmitWithdrawal(
  signer: SignetSigner, now: Uint<64>, withdrawalId: Bytes<32>, secret: Bytes<32>, fields: TxFields
): RequestId;
circuit prune(ids: Vector<4, RequestId>): [];
```

- **There are no bounds on the caller's fees,** unlike in [mpc-custody](../mpc-custody/contracts.md#bounds-on-the-transaction-fields). There a careless or hostile choice could hold up another user's payment. Here every order comes from the caller's own one-time address, so it can waste only the caller's own gas funds, and anyone can order again. A bound could also do harm: any token may be deposited, and a payment that needs more gas than a bound allows could never be made.
- **Everything but the secret is public.** This includes the path, which is derived from the secret. The secret passes to the token contract as in [decision 2](../../adr/0002-the-requester-calls-the-token-contract.md).

## The token contract

It decides what may be ordered from the lockbox, mints the bridged token, and keeps the permanent records.

### Ledger state

| Index | Field | Type | Size | Written by |
|---|---|---|---|---|
| 0 | `requester` | `ContractAddress`, sealed | 32 | the constructor |
| 1 | `responseKey` | `Secp256k1Point`, sealed | 65 | the constructor |
| 2 | `lockbox` | `Bytes<20>`, sealed | 20 | the constructor |
| 3 | `chainId` (Ethereum only) | `Uint<64>`, sealed | 8 | the constructor |
| 4 | `minted` | `Set<Uint<64>>`, by deposit id | 63 for each deposit | `mint`. **Never removed** |
| 5 | `withdrawals` | `Map<Bytes<32>, Withdrawal>`, by the withdrawal's id | 102 for each | `withdraw`; `changeDestination` changes one. **Never removed** |

On Tron, with no chain id, the last two are at 3 and 4. Sig Network never reads this contract, so its size blocks nothing that we know of ([M6](../../open-questions.md#for-midnight)). Sizes are of the state as the runtime writes it.

```compact
struct Withdrawal { token: Bytes<20>; amount: Uint<64>; destination: Bytes<20>; owner: UserAddress; }
```

**A withdrawal's id** is the [path](messages.md#paths) of its first one-time address. It never changes, and the lockbox remembers it permanently. That is why the record is never removed: if the id became free again, someone could withdraw under it a second time, and the lockbox would never pay that withdrawal.

### Interface

```compact
// Ethereum
constructor(requesterAddress: ContractAddress, root: Secp256k1Point, chain: Uint<64>, lockboxAddress: Bytes<20>)
// Tron
constructor(requesterAddress: ContractAddress, root: Secp256k1Point, lockboxAddress: Bytes<20>)

circuit mint(
  attestation: RespondBidirectionalEventV1, token: Bytes<20>, amount: Uint<64>,
  to: UserAddress, depositId: Uint<64>, deadline: Uint<64>, path: Bytes<32>, fields: TxFields
): [];
circuit issueTicket(withdrawalId: Bytes<32>): [];
circuit changeDestination(withdrawalId: Bytes<32>, destination: Bytes<20>): [];

// Called by the requester
circuit requestCredit(
  token: Bytes<20>, amount: Uint<64>, to: UserAddress, depositId: Uint<64>, deadline: Uint<64>, secret: Bytes<32>
): Order<5>;
circuit withdraw(
  token: Bytes<20>, amount: Uint<64>, destination: Bytes<20>, owner: UserAddress, secret: Bytes<32>
): Order<5>;
circuit resubmitWithdrawal(withdrawalId: Bytes<32>, secret: Bytes<32>): Order<5>;
```

**The two forms differ** in the field `chainId`, the matching argument of the constructor, `TxFields`, and the way the request is built. On Tron an order's `chainId` is 0.

The contract never calls another, and does not look at who calls it ([decision 2](../../adr/0002-the-requester-calls-the-token-contract.md)). Called without the requester, nothing is signed: `requestCredit` and `resubmitWithdrawal` then have no effect at all, and `withdraw` takes in the bridged token and records the withdrawal, which anyone can have paid afterwards with `resubmitWithdrawal`. The circuits are the same for both external chains.

### `constructor`

| | |
|---|---|
| 1 | the root key is not the point at infinity: `root key not set` |
| 2 | the lockbox's address is not empty: `lockbox not set` |
| 3 | the response key is not the point at infinity: `response key not set`. It could only be so with a root key chosen for that, and nothing could then be proved |
| Writes | every sealed field. `responseKey` is [derived](../shared.md#addresses-and-keys) from the root key and the requester's address |

**What it cannot check, and users must:** that the lockbox is there, is the published one, names this requester and has the same root key; and that `chain` is the chain that the MPC network watches. **If there is no contract at that address,** nothing can be minted: a call to it succeeds and returns nothing although a one-word return value was declared, and so [no attestation is ever given](../shared.md#request-format). **If there is another contract,** it can return "true" to anything, and the bridged token has nothing behind it.

### `requestCredit`

Orders the lockbox to credit a deposit.

| | |
|---|---|
| Who | the first time, whoever has the deposit's secret, because the lockbox accepts only its one-time address. Once it is credited, anyone, with a secret of their own |
| 1 | `deadline` is at most 86,400 seconds after the block time: `deadline more than a day ahead` |
| Writes | nothing |
| Returns | an order from the credit path of `secret`: `credit(token, amount, to, depositId, deadline)` |

- **It cannot see the deposit.** `token`, `amount`, `to` and `depositId` have to be what the lockbox [recorded](#deposit), or the order fails on the external chain.
- **`deadline`:** pass the present time plus an hour or two, long enough for Midnight to reach finality, Sig Network to sign and the order to land. On Tron, pass the same value as `expiration`. A second order for a credited deposit succeeds even after the deadline. If an order expired before it landed, request a new one.

### `mint`

Mints the bridged token for a credited deposit.

| | |
|---|---|
| Who | anyone, at any time |
| 1 | on Tron, the fields given fit ([Signet.compact:767-779](https://github.com/sig-net/midnight-integration/blob/9f7aae02a4d880b6d947bd551c96bf68fac9dbdb/packages/signet-midnight/src/Signet.compact#L767-L779)) |
| 2 | the request rebuilt from the arguments has the attestation's id: `request id mismatch` |
| 3 | the attestation is signed under `responseKey`: `invalid attestation signature` |
| 4 | the outcome is `executed`: `deposit not credited` |
| 5 | the deposit id is not in `minted`: `already minted` |
| Writes | the deposit id into `minted` |
| Mints | `amount` units of the token's [type](messages.md#token-types), for `to` |

The caller gives the exact fields of the request that landed, its path among them. They are in the requester until someone prunes the request, and in Midnight's history after that. `deadline` is the last word of the request. If they cannot be found, anyone requests the credit again and uses the new ones. **The deposit id decides, not the request:** a deposit whose credit was requested five times is still minted once.

### `withdraw`

Takes bridged tokens out of circulation and orders the payment.

| | |
|---|---|
| Who | whoever holds `amount` of the bridged token |
| 1 | `amount` > 0: `amount is zero` |
| 2 | `destination` is neither the zero address nor the lockbox: `invalid destination` |
| 3 | no withdrawal has this secret's id: `secret already used` |
| 4 | takes in `amount` of the bridged token |
| Writes | `withdrawals[id]` |
| Returns | an order from the pay path of `secret`: `pay(token, amount, destination, id, path)`, where the path is the id |
| Public | everything but `secret` |

- **There is no way back.** A withdrawal stays owed until it is paid, and the bridged token is never returned. Returning it would need proof that no signed payment can still land, and the lockbox cannot revoke one. What helps instead is changing the destination address, below.
- **It cannot see whether the token's issuer has blocked `destination`,** and [not every token refuses such an address](../shared.md#destination-addresses-blocked-by-an-issuer).
- **`owner`** gets the ticket that can change the address, and nothing else. The contract cannot detect a wrong owner: if the destination then refuses the funds, no one can change it, and the withdrawal cannot be paid while it does. A wallet passes the user's own.
- **The bridged tokens taken in stay in this contract permanently.** No circuit sends them out. So the bridged tokens in users' hands are what was minted, less what this contract holds.

### `resubmitWithdrawal`

| | |
|---|---|
| Who | anyone |
| 1 | the withdrawal is recorded: `unknown withdrawal` |
| Writes | nothing |
| Returns | an order from the pay path of the caller's own `secret`, to pay what is on record |

There may be several signed payments for one withdrawal, from several addresses. The lockbox pays the first that lands, and the others revert.

### `issueTicket`

Mints a ticket, which only the owner of a withdrawal receives.

| | |
|---|---|
| Who | **anyone, for anyone** |
| 1 | the withdrawal is recorded: `unknown withdrawal` |
| Writes | nothing |
| Mints | one unit of a token type that belongs to this id, to the withdrawal's `owner` |

### `changeDestination`

| | |
|---|---|
| Who | whoever holds a ticket of this withdrawal |
| 1 | the withdrawal is recorded: `unknown withdrawal` |
| 2 | `destination` is neither the zero address nor the lockbox: `invalid destination` |
| 3 | takes in one ticket of this id. Without it the transaction does not balance, and Midnight rejects it |
| Writes | the withdrawal's `destination`, and nothing else in it |

- **It orders nothing.** `resubmitWithdrawal` comes after it.
- **A payment already signed for the old address stays valid.** So the old address may still be paid if it begins to accept. An owner should change the address when the old one has refused the payment, or is the owner's own.
- **After the payment it changes only the record,** because the lockbox pays an id once.
- **Why a ticket and not a secret:** [decision 11](../../adr/0011-a-withdrawal-is-paid-never-returned.md). For the risks of a ticket, see [a ticket](states.md#ticket).

## Concurrent use

In addition to [the cases common to both designs](../shared.md#concurrent-use):

| Two concurrent calls | What happens |
|---|---|
| `mint` for one deposit, with two different attestations | one lands, the other is rejected, and the deposit is minted |
| `changeDestination` twice for one withdrawal | the second is rejected, and is made again with the same ticket |
| `resubmitWithdrawal` while the address is changed | whichever is proven against the old record is rejected, and is made again |
| two orders for one deposit or one withdrawal, on the external chain | the first takes effect. A second `credit` changes nothing, a second `pay` reverts and costs its sender one fee |
| `credit` of two deposits, near the limit | the first fits. The second reverts, its fee is spent, and the deposit can still be refunded |

## The one-time addresses

One for each secret and use. What such addresses are, and why no one holds their key: [shared.md](../shared.md#addresses-and-keys).

| | Credit address | Pay address |
|---|---|---|
| Path tag | 1 | 2 |
| Can be ordered to | call the lockbox's `credit` (`requestCredit`) | call the lockbox's `pay`, for a recorded withdrawal (`withdraw`, `resubmitWithdrawal`) |
| Cannot | hold tokens usefully, send ETH or TRX, call anything else | the same |
| Ordered by | whoever has its secret | the same |
| Holds | gas funds for one order, or a few | the same |
| If tokens are sent there by mistake | **lost** | **lost** |

**Leftover ETH or TRX** at any of them can only be spent on fees, by whoever has the secret. No order sends it anywhere.

**The lockbox's own address:** tokens that reach it by a plain transfer, not through `deposit`, belong to no one and are lost. An application must never show it as an address to send to.

## Circuit sizes

Rows, then `k`, the power of two that a proof needs. Printed by [the experiment](../../../experiments/lockbox-contracts/README.md).

| Contract | Circuit | Ethereum | Tron |
|---|---|---|---|
| requester | `pair` | 147 (8) | 147 (8) |
| requester | `requestCredit` | 11,347 (14) | 19,797 (15) |
| requester | `withdraw` | 11,352 (14) | 19,782 (15) |
| requester | `resubmitWithdrawal` | 11,167 (14) | 19,617 (15) |
| requester | `prune` | 746 (10) | 746 (10) |
| token | `requestCredit` | 50,779 (16) | 50,768 (16) |
| token | `mint` | 82,474 (17) | 90,951 (17) |
| token | `withdraw` | 53,000 (16) | 52,989 (16) |
| token | `resubmitWithdrawal` | 44,696 (16) | 44,685 (16) |
| token | `issueTicket` | 5,894 (13) | 5,894 (13) |
| token | `changeDestination` | 5,941 (13) | 5,941 (13) |

The lockbox is 140 lines of Solidity without comments and empty lines, and 7,416 bytes of code.

## Gas costs

Gas on Ethereum, of whole signed transactions in a local EVM, with the plain token that OpenZeppelin publishes. **A real token's own work comes on top,** in `approve`, `deposit`, `refund` and `pay`: USDC is reached through a proxy ([FiatTokenProxy.sol](https://github.com/circlefin/stablecoin-evm/blob/master/contracts/v1/FiatTokenProxy.sol)). That has not been measured.

| Step | Gas |
|---|---|
| `approve` | 46,347 |
| `deposit`, with gas funds to a new address | 213,369 to 264,702 |
| `credit`, the first time | 51,036 to 68,124 |
| `credit`, again | 30,655 |
| `refund` | 58,847 |
| gas funds sent on its own | 21,000 |
| `pay`, to an address that holds none of the token | 119,018 |
| `pay`, to one that holds some | 101,951 |

The higher figure of `deposit` and `credit` is for the first of a token in a new lockbox. Pass 200,000 as `gasLimit` in an order. `credit` only reads the token's balance and stays well below it, and so does `pay` with the plain token. With USDC and USDT `pay` has not been measured; one that ran out would only cost its sender a fee. On Tron nothing has been measured.

## Option: inactivity recovery

**This is not part of the design.** It is something that a bridge could be created with, and no one can add it later. **No one has been asked to be a member of the committee it needs.**

**What it is for.** If Sig Network stops permanently, all credited funds are lost, because the lockbox obeys no one else. With this option it obeys one other party, a committee, and only after seven months in which no deposit was credited.

**How it works.** The lockbox records when it last **credited a deposit**. After **180 days** without one, the committee may announce, in public, that recovery will open. After **30 more days** in which still none is credited, recovery is open: the lockbox rejects the bridge's orders from then on, and pays what the committee orders. One deposit credited before then cancels the announcement, and the 180 days begin again. **Opening is permanent.** If Sig Network comes back a day later, it is too late.

**Why only a credited deposit is activity.** Its order [expires within a day](#requestcredit), so it shows that Sig Network signed recently. An order to pay has no deadline on Ethereum. If a payment counted as activity, someone could keep old orders and send one every few months, and recovery would never open.

### Changes to the lockbox

`LockboxWithRecovery` inherits the lockbox and changes no function's form, so **the two contracts on Midnight stay as they are.** It has three more values in the code, `committee`, `inactivityPeriod` and `noticePeriod`, and two slots:

| Slot | Field | Type | Written by |
|---|---|---|---|
| 6 | `lastActivity` | `uint256`, a time in seconds. It begins with the creation of the lockbox | `credit`, when it credits a deposit |
| 7 | `announcedAt` | `uint256`, a time in seconds, 0 at first | `announceRecovery` |

```solidity
constructor(
    uint256 x, uint8 v, bytes32 requester_, address[] memory tokens, uint256[] memory limits, uint256 defaultLimit_,
    address committee_, uint256 inactivityPeriod_, uint256 noticePeriod_
)
function announceRecovery() external;
function recoveryOpen() public view returns (bool);
function recover(address token, uint64 amount, address destination, bytes32 id) external;
event RecoveryAnnounced(uint256 opensAfter);
```

| Function | What changes |
|---|---|
| constructor | after the lockbox's own checks: there is a committee, and neither period is 0: `invalid recovery settings` |
| `credit`, `pay` | a check before all others but `reentrant call`: recovery is not open: `recovery is open`. Also for a deposit that is credited already |
| `announceRecovery` | 1. the caller is the committee: `caller is not the committee`. 2. now > `lastActivity + inactivityPeriod`: `still active`. 3. `announcedAt` <= `lastActivity + inactivityPeriod`: `already announced` |
| `recoveryOpen` | `announcedAt > lastActivity + inactivityPeriod`, and now > `announcedAt + noticePeriod` |
| `recover` | 1. the caller is the committee: `caller is not the committee`. 2. `recoveryOpen()`: `recovery is not open`. Then [`pay`](#pay) from its check 2 on, with the event `WithdrawalPaid`: once for each id, only credited funds, never pending funds |
| `deposit`, `refund` | nothing. Pending deposits can be refunded at any time, also when recovery is open |

### Committee powers and limits

| It can, once open | It cannot |
|---|---|
| pay any amount of credited funds, to anyone, under any id not paid yet | touch a pending deposit |
| pay no one at all | pay one id twice |
| pay too little under an id, or pay it in a worthless token, and the id then counts as paid. That cannot be undone. The event `WithdrawalPaid` says what was really sent, `withdrawalPaid(id)` does not | do anything in the first 210 days after a deposit was credited |
| | stop, delay or reject an order of the bridge before it opens |
| | be replaced, or change either period |

**Who is owed is not in the lockbox.** It is on Midnight: `withdrawals` names each amount and address. After the opening, holders call `withdraw`, which needs no attestation from anyone, and the committee pays each id that is recorded and that `withdrawalPaid` does not know.

**A credited deposit that never got its token** needs care. For each one the committee first looks for an attestation "executed" in the Responder's events. If there is one, anyone mints the bridged token with it, and it is then withdrawn and paid like any other. Only a deposit with no such attestation is paid back to its depositor, under its own deposit id as the withdrawal id, and these come last, after a closing day that was announced long before. From then on no withdrawal is paid any more, because an attestation may still appear and mint the token for a deposit that was already paid back. Without this order of steps, a deposit could be paid back and its token still be minted and withdrawn, out of another user's funds, and nothing would show which token it was.

### Trust assumptions

1. **"No one holds a key" becomes "no one, while it works".** After seven months of inactivity, enough members together can take all credited funds. Nothing in the contract makes them pay only what Midnight records.
2. **False inactivity.** A bridge into which no one deposits for seven months looks the same to the lockbox as one for which Sig Network has stopped, even if users are withdrawing from it all the time. So does one where no deposit **can** be credited: its limit is full, or funds of its only token are missing. One deposit of the smallest amount, credited in every 180 days or in the month after an announcement, prevents the opening. Anyone can make it, and someone has to. If the limit is full, a holder first withdraws a little, and one deposit is credited in the room that makes. Anyone with enough funds can fill the limit on purpose, a member of the committee too. If the token is frozen or funds are missing as well, nothing prevents the opening. A bridge that Midnight can no longer run also becomes inactive. Then the opening is no mistake, but no one can call `withdraw` any more: the committee could only go by who holds the bridged token on Midnight, which is public, and nothing in the lockbox ties a payment to that.
3. **It helps against one failure only.** An attacker with Sig Network's key empties the lockbox long before recovery opens, and an issuer's freeze stops the committee too.
4. **It needs committed members for years:** members who are independent of each other and of whoever built the bridge, who keep their keys, watch, and know the procedure. We think of five, any three of whom can act, behind one address: a multi-signature contract on Ethereum, an account with several keys on Tron. What the law makes of such members has not been asked either.

**A committee that can act while things work** was refused. The lockbox cannot see Midnight, so it cannot tell an attacker's order from an honest one, nor can a rule in it. Whoever could stop a theft could also hold or take the funds of honest users.

It adds 36 lines, and makes 8,797 bytes of code in place of 7,416. The [experiment](../../../experiments/lockbox-contracts/README.md) puts the Solidity contract through 35 checks, with plain calls from the bridge's addresses.

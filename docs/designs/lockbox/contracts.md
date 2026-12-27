# lockbox: the contracts

Two contracts in Compact on Midnight, and one in Solidity on the outside network: the **lockbox**. There is one set of three for each outside network. The Solidity source is the same for Ethereum and for Tron, and [what differs there](#where-ethereum-and-tron-differ) is about the network around it.

The code this page describes is in [experiments/lockbox-contracts](../../../experiments/lockbox-contracts/). All three contracts run together in a local machine. They have never been proved, deployed or audited, and they are not ready for use. Where this page and that code differ, one of them is wrong: please open an issue.

**Read [what both designs share](../shared.md#how-to-read-the-tables) first:** how to read the tables, the asker and its `pair`, asking circuits and `clear`, the types `Order` and `Fees`, and what to pass in them. This page has the rest.

- [How the three are made](#how-the-three-are-made)
- [The lockbox](#the-lockbox)
- [Where Ethereum and Tron differ](#where-ethereum-and-tron-differ)
- [What an odd token does to it](#what-an-odd-token-does-to-it)
- [The asker](#the-asker)
- [The token contract](#the-token-contract)
- [Two people at once](#two-people-at-once)
- [The one-time addresses](#the-one-time-addresses)
- [Sizes](#sizes), and [what each step costs outside](#what-each-step-costs-outside)
- [**Option: a rescue that sleeps**](#option-a-rescue-that-sleeps). Not part of the design

## How the three are made

| Step | Who | What | If it goes wrong |
|---|---|---|---|
| 1 | whoever deploys | deploys the asker, with no maintenance authority ([how](../../architecture.md#checking-a-bridge-before-using-it)) | throw it away |
| 2 | whoever deploys | creates the lockbox, in a plain transaction from an ordinary account, with the root key, the asker's address and the limits | throw both away |
| 3 | whoever deploys | deploys the token contract, with no maintenance authority and with the asker's address, the root key, the chain id and the lockbox's address | throw it away, and make it again |
| 4 | anyone | `asker.pair(token contract)` | if a stranger named another contract first, throw all three away. Nothing is at stake yet |
| 5 | whoever deploys | publishes the source with the compiler's version and settings, the values of steps 2 and 3, the nonces of steps 1 and 3, and the hash of the transaction of step 2 | without them nobody can check, and nobody should use it |
| 6 | everybody who will use it | checks the three, as [architecture.md](../../architecture.md#checking-a-bridge-before-using-it) says | do not use it |

No key is made at any step, and no address has to be known before its contract exists. The lockbox needs only the asker's address, because the addresses that may order something from it are [derived from that](#derived). Whoever deploys has no power afterwards **only if** step 6 was done.

The token contract has six verifier keys of at most 2,745 bytes, fewer than [mpc-custody's nine](../mpc-custody/contracts.md#how-the-pair-is-made), so one deployment should hold it. It has never been deployed.

## The lockbox

Solidity 0.8.30, optimizer on with 200 runs, EVM version `paris`, so that the code has no instruction newer than that. No owner, no upgrade, no pause, no delegate call, and no function that takes coin except `deposit`.

### Its state

| Slot | Field | Type | Size | Written by |
|---|---|---|---|---|
| code | `rootX`, `rootV` | `uint256`, `uint8`, immutable: the root key's `x`, and 27 if its `y` is even or 28 if odd | in the code | the constructor |
| code | `asker` | `bytes32`, immutable: the asker's address on Midnight. Its 64 hexadecimal characters are kept beside it | in the code | the constructor |
| code | `otherLimit` | `uint256`, immutable: the limit of every token that has none of its own | in the code | the constructor |
| 0, bytes 0 to 7 | `next` | `uint64`: the number of the next deposit | 8 | `deposit` |
| 0, byte 8 | `busy` | `bool`, private: a function is running | 1 | every function that writes |
| 1 | `namedLimit` | `mapping(address => uint256)`: a token's own limit on counted money | 32 for each | the constructor |
| 2 | `deposits` | `mapping(uint64 => Deposit)`, below | 128 for each | `deposit`, `take`; `refund` removes |
| 3 | `waiting` | `mapping(address => uint256)`: of each token, how much is not counted | 32 for each token | `deposit`, `refund`, `take` |
| 4 | `counted` | `mapping(address => uint256)`: how much is counted and still here | 32 for each token | `take`, `pay` |
| 5 | `paid` | `mapping(bytes32 => bool)`: the withdrawals that were paid | 32 for each | `pay`. **Never removed** |

```solidity
enum State { none, waiting, counted }

struct Deposit {        // four slots
    address token;      // slot 0, bytes 0 to 19
    uint64 amount;      // slot 0, bytes 20 to 27: what arrived, not what was sent
    State state;        // slot 0, byte 28
    address from;       // slot 1: the only one who can refund it
    address taker;      // slot 2: the bridge's one-time address that has to take it first
    bytes32 to;         // slot 3: a Midnight address
}
```

Every field but `busy` can be read by name. `State.none` stands for a deposit that was never made and for one that went back.

### Its interface

```solidity
constructor(uint256 x, uint8 v, bytes32 asker_, address[] memory tokens, uint256[] memory limits, uint256 other)

function deposit(address token, uint256 amount, bytes32 to, bytes32 path) external payable returns (uint64 number);
function refund(uint64 number, address back) external;
function take(address token, uint64 amount, bytes32 to, uint64 number, uint64 until) external returns (bool);
function pay(address token, uint64 amount, address to, bytes32 id, bytes32 path) external returns (bool);

function derived(bytes32 path) public view returns (address);
function limitOf(address token) public view returns (uint256);
// and a reader for each public field: next, namedLimit, deposits, waiting, counted, paid, rootX, rootV, asker, otherLimit

event Deposited(uint64 indexed number, address indexed token, uint64 amount, bytes32 to, address from, address taker);
event Refunded(uint64 indexed number, address back);
event Counted(uint64 indexed number);
event Paid(bytes32 indexed id, address indexed token, uint64 amount, address to);
```

**Three rules for all four functions that write.** Check 0 of each is that none of them is running: `busy`. A refusal undoes everything, coin included. And what a token **returns** is never looked at, only whether its call failed: USDT returns nothing on Ethereum ([Etherscan, verified source](https://etherscan.io/token/0xdac17f958d2ee523a2206206994597c13d831ec7#code)) and "false" on Tron after a transfer that worked ([Sig Network's Tron example](https://github.com/sig-net/midnight-examples/blob/fe064a6d59a191c7265af1ca4aab357e2d0a4bc8/examples/tron-vault/docs/deposit.md?plain=1#L54-L61)). What really happened is read from the lockbox's own balance.

### The lockbox's constructor

| | |
|---|---|
| 1 | the asker's address is not empty: `no asker` |
| 2 | as many limits as tokens: `tokens and limits differ` |
| 3 | no named token is the empty address, is named twice or has a limit of 0: `empty or repeated token` |
| 4 | the root key is a point of the curve, tried with one derivation: `bad root key` |
| Writes | the four values in the code, and `namedLimit` |

**What it is given,** as we propose it. None of it can ever be changed:

| Value | |
|---|---|
| root key | the published one for the Midnight network the asker is on ([both](../shared.md#sig-networks-keys-and-contracts)), **never** the one of the worked example |
| named tokens | USDC `a0b86991c6218b36c1d19d4a2e9eb0ce3606eb48` and USDT `dac17f958d2ee523a2206206994597c13d831ec7` on Ethereum, USDT `a614f803b6fd780986a42c78ec9c7f77e6ded13c` on Tron (`TR7NHqjeKQxGTCi8q8ZY4pL8otSzgjLj6t`), as [Circle](https://developers.circle.com/stablecoins/usdc-contract-addresses) and [Tether](https://tether.to/en/supported-protocols/) publish them |
| their limits | what those who start a bridge are ready to see lost, in the token's smallest unit |
| the common limit | 0, if only the named tokens should come in: `deposit` then refuses every other token |

**What it cannot check, and people must:** that the root key and the asker are the right ones. With a wrong one nobody can order anything, and every deposit goes back.

### `deposit`

| | |
|---|---|
| Who | anyone. They first let the lockbox spend `amount` of the token, with the token's own `approve` |
| 1 | `to` is not empty: `no Midnight address` |
| 2 | the token has a [limit](#the-lockboxs-constructor) above 0: `this token is never counted` |
| 3 | the lockbox holds at least all that is waiting and counted of this token: `money is missing` |
| 4 | the token's `transferFrom(caller, lockbox, amount)` does not fail: `the token refused` |
| 5 | the lockbox's balance rose: `nothing arrived` |
| 6 | by at most 2^64 - 1: `too much for one deposit` |
| 7 | the coin sent along, if there is any, was accepted by the one-time address: `the fee money was refused` |
| Writes | `next`, `deposits[number]` with what **arrived** and with `taker = derived(path)`, `waiting` |
| Returns | the deposit's number. The first is 0 |
| Event | `Deposited`. A wallet reads the number and the amount that arrived from it, or later from `deposits(number)`, and gives exactly these to `ask` and `mint` |

- **`to` is not checked further.** A wrong Midnight address loses the money once the token was created for it. Until it is counted, the depositor takes it back.
- **`path`** is the [take path](messages.md#paths) of the secret that will be used in [`ask`](#ask). The lockbox works its address out, so it is always an address of the bridge, and no deposit can be counted without the messenger. With a wrong path nobody can have it counted, and the depositor takes it back. The coin sent along is then lost.
- **How much coin to send along:** the fee of one order, [`gas * cap`](../shared.md#choosing-the-outside-transactions-fields) on Ethereum and `limit` on Tron. Later orders of the same address use what is left.
- **Checks 2 and 3 protect the depositor,** whose deposit could never be counted, or would pay for an old loss.
- **An address with no contract as `token`** fails with no message.
- **An NFT is not a token here.** Its `transferFrom` has the same name and form, so one could be deposited, and `transfer`, which would give it back, does not exist there. With a common limit above 0 it would be lost, so such a bridge needs an application that offers only tokens it knows.

### `refund`

| | |
|---|---|
| Who | the address that made the deposit |
| 1 | the deposit is waiting: `not waiting` |
| 2 | the caller made it: `not the depositor` |
| 3 | `back` is neither the empty address nor the lockbox: `address not allowed` |
| 4 | the token's `transfer(back, amount)` does not fail: `the token refused` |
| 5 | the lockbox's balance fell by exactly the amount: `another amount left` |
| Writes | removes the deposit, `waiting`. Its number is never given again |
| Returns | nothing |
| Event | `Refunded` |

It needs nobody, and has no end date. If the token refuses one address, the depositor names another.

### `take`

Counts a deposit: from here on it stands behind the token.

| | |
|---|---|
| Who | the first time, the deposit's own one-time address. After that anyone |
| 1 | there is such a deposit: `no such deposit` |
| 2 | token, amount and Midnight address are the deposit's: `not this deposit` |
| 3 | if it is counted already, it returns "true" here and changes nothing. The rest is only for the first time |
| 4 | the caller is the deposit's `taker`: `not its one-time address` |
| 5 | the block's time is at most `until`, in seconds: `the order has ended` |
| 6 | the lockbox holds at least all that is waiting and counted of this token: `money is missing` |
| 7 | the token's counted money, with this, is at most its limit: `limit reached` |
| Writes | the deposit's state, `waiting`, `counted` |
| Returns | true |
| Event | `Counted`, the first time |

- **Why it can be called again.** An answer that was lost is replaced by asking again, from any address, with new fees. The second call works because of check 2 and what follows it, so there is a new answer to give.
- **All the words of the deposit are in the call,** so the signed answer to it says which deposit was counted.
- **Why it ends.** A signed order is public, and anyone can send it. Without an end, one that never landed could count a deposit years later, when the messenger is gone and its depositor meant to take it back. The token contract lets nobody order an end [more than a day ahead](#ask). An order that ended is asked for again.
- **Why it looks at the balance.** If an issuer destroyed part of what is here, money that comes in now would pay for that loss. So nothing new is counted while any is missing, and no deposit is taken in. What waits can go back, and lost answers can still be replaced. Anyone can end it by sending the missing amount.

### `pay`

| | |
|---|---|
| Who | any address of the bridge: the one that `path` leads to |
| 1 | the caller is `derived(path)`: `not the bridge` |
| 2 | this id was not paid: `already paid` |
| 3 | the amount is above 0 and at most what is counted of this token: `not that much is counted` |
| 4 | `to` is neither the empty address nor the lockbox: `address not allowed` |
| 5 | the token's `transfer(to, amount)` does not fail: `the token refused` |
| 6 | the lockbox's balance fell by exactly the amount: `another amount left` |
| 7 | at least everything that is waiting of this token is still there: `this would use waiting money` |
| Writes | `paid[id]`, `counted` |
| Returns | true |
| Event | `Paid` |

The lockbox knows nothing of Midnight. It pays whatever an address of the bridge orders, and the bridge orders only what is [on record](#withdraw).

### `derived`

The address that Sig Network derives for the asker and a path ([the formula](../shared.md#addresses-and-keys)), worked out with the network's own `ecrecover`. That function computes `(s * R - h * G) / r`. Given `r = s = Root.x` and `h = -Root.x * e`, it returns the address of `Root + e * G`, which is the key wanted. So the lockbox needs no list of addresses, and nobody has to register one.

It returns the empty address if there is no such key. No transaction comes from there, so `pay` is refused.

## Where Ethereum and Tron differ

One source and the same bytecode. These differ around it:

| | Ethereum | Tron |
|---|---|---|
| the coin sent with `deposit` | ETH, in wei | TRX, in sun |
| a one-time address that never held anything | needs nothing | the coin that `deposit` sends creates the account ([Program.java:1149-1151](https://github.com/tronprotocol/java-tron/blob/d0c6f76fc811345e82d0567b61f4528156345ab5/actuator/src/main/java/org/tron/core/vm/program/Program.java#L1149-L1151), [Program.java:1965-1973](https://github.com/tronprotocol/java-tron/blob/d0c6f76fc811345e82d0567b61f4528156345ab5/actuator/src/main/java/org/tron/core/vm/program/Program.java#L1965-L1973)), which it needs before it can send. With no coin it stays unusable until somebody sends it some |
| `ecrecover` | returns 20 bytes | returns the same 20 with a byte `41` in front ([Hash.java:194-199](https://github.com/tronprotocol/java-tron/blob/d0c6f76fc811345e82d0567b61f4528156345ab5/crypto/src/main/java/org/tron/common/crypto/Hash.java#L194-L199), [PrecompiledContracts.java:706-737](https://github.com/tronprotocol/java-tron/blob/d0c6f76fc811345e82d0567b61f4528156345ab5/actuator/src/main/java/org/tron/core/vm/PrecompiledContracts.java#L706-L737)). Solidity cuts off what is above 20 bytes before it compares or returns an address. The local run gives `ecrecover` Tron's form |
| the signature that `derived` makes up | accepted: `r` and `s` only have to be between 1 and the curve's order | the same, also with Tron's strict check switched on ([ECKey.java:515-534](https://github.com/tronprotocol/java-tron/blob/d0c6f76fc811345e82d0567b61f4528156345ab5/crypto/src/main/java/org/tron/common/crypto/ECKey.java#L515-L534)) |
| coin sent to the lockbox itself | refused: no function takes it | refused when it comes with a call. **A plain transfer of TRX reaches it, and is lost.** Tron's code has a rule against that ([TransferActuator.java:132-156](https://github.com/tronprotocol/java-tron/blob/d0c6f76fc811345e82d0567b61f4528156345ab5/actuator/src/main/java/org/tron/core/actuator/TransferActuator.java#L132-L156)), which is [switched off](https://api.trongrid.io/wallet/getchainparameters): neither `getForbidTransferToContract` nor `getAllowTvmCompatibleEvm` was set on 27 December 2026 |
| the block's time, for `until` | seconds | seconds as well ([ProgramInvokeFactory.java:105-106](https://github.com/tronprotocol/java-tron/blob/d0c6f76fc811345e82d0567b61f4528156345ab5/actuator/src/main/java/org/tron/core/vm/program/invoke/ProgramInvokeFactory.java#L105-L106)) |
| what the creator keeps | nothing | three settings of the contract: who pays which part of a call's energy ([UpdateSettingContractActuator.java:107-113](https://github.com/tronprotocol/java-tron/blob/d0c6f76fc811345e82d0567b61f4528156345ab5/actuator/src/main/java/org/tron/core/actuator/UpdateSettingContractActuator.java#L107-L113)), the most of it that the creator pays ([UpdateEnergyLimitContractActuator.java](https://github.com/tronprotocol/java-tron/blob/d0c6f76fc811345e82d0567b61f4528156345ab5/actuator/src/main/java/org/tron/core/actuator/UpdateEnergyLimitContractActuator.java)), and the published interface, which he can clear ([ClearABIContractActuator.java](https://github.com/tronprotocol/java-tron/blob/d0c6f76fc811345e82d0567b61f4528156345ab5/actuator/src/main/java/org/tron/core/actuator/ClearABIContractActuator.java)). None touches the code, the state or the money, and a caller's own energy always counts in full ([VMActuator.java:732-800](https://github.com/tronprotocol/java-tron/blob/d0c6f76fc811345e82d0567b61f4528156345ab5/actuator/src/main/java/org/tron/core/actuator/VMActuator.java#L732-L800)) |
| a call that runs out of what it may use | reverts; the order is answered "failed" | the same |
| a signed `pay` that nobody sends | stays valid until its nonce is used | dies at its expiry |
| a signed `take` that nobody sends | fails after `until`. If somebody sends it, it still uses a fee and the nonce | dies at its expiry, or at `until` |
| tokens | USDC and USDT, and any other | USDT, and any other. Circle does not issue USDC there any more ([Circle](https://www.circle.com/blog/circle-is-discontinuing-support-for-usdc-on-the-tron-blockchain)) |

**Not tried on Tron:** all of it. The lockbox has run in an Ethereum machine only, once with `ecrecover` changed to Tron's form and once without. That its bytecode runs on Tron, what it costs there, and that the fee money activates an address, are open ([A6](../../open-questions.md#for-anyone)).

## What an odd token does to it

Any token with a limit above 0 can be deposited. The lockbox does not know which is which, and keeps each one's books apart, so an odd token can hurt **its own holders and nobody else.**

| The token | What happens |
|---|---|
| returns nothing, or "false" although it worked | nothing: returns are not read |
| says "false" and moves nothing | `deposit`: `nothing arrived`. `refund`, `pay`: `another amount left` |
| takes a cut of what is sent | `deposit` records what arrived, so the token on Midnight is backed. `pay` and `refund` send the full amount, and the person receives it less the cut |
| takes from the sender more than the amount, or a little less, as tokens kept in shares do by rounding | `refund` and `pay` are refused: `another amount left`. Its money cannot leave while it does that, so an application never offers such a token |
| lowers the lockbox's balance: a cut over time, or an issuer who destroys what he froze | `counted` is then too high. Payments go on until only the waiting money is left, and the last people out are not paid. No deposit is taken in or counted any more: `money is missing`. Waiting deposits come back whole. If the issuer took even from those, whoever refunds first is paid |
| raises the balance | the surplus belongs to nobody and stays |
| refuses an address | that payment or refund fails. Another address can be named |
| freezes the lockbox | nothing of that token leaves, also no refund |
| calls back during a transfer | `busy` |
| lies about balances | whatever it likes, with its own holders' books |
| moves more than 2^64 - 1 units at once | `too much for one deposit`: send less. A token with 18 decimals fits 18.4 of its units in one deposit |

## The asker

As [both designs have it](../shared.md#the-asker). `asked: Map<RequestId, Uint<64>>` keeps the time and nothing more, because a request here says in plain words whose deposit it is about.

```compact
constructor()

circuit pair(t: TokenContract): [];
circuit ask(
  signer: SignetSigner, now: Uint<64>, asset: Bytes<20>, amount: Uint<64>,
  to: UserAddress, number: Uint<64>, until: Uint<64>, secret: Bytes<32>, f: Fees
): RequestId;
circuit withdraw(
  signer: SignetSigner, now: Uint<64>, asset: Bytes<20>, amount: Uint<64>,
  dest: Bytes<20>, owner: UserAddress, secret: Bytes<32>, f: Fees
): RequestId;
circuit sendAgain(
  signer: SignetSigner, now: Uint<64>, id: Bytes<32>, secret: Bytes<32>, f: Fees
): RequestId;
circuit clear(ids: Vector<4, RequestId>): [];
```

- **There are no bounds on the caller's fees,** unlike in [mpc-custody](../mpc-custody/contracts.md#the-bounds-on-the-callers-fields). There a careless or hostile choice could hold up somebody else's payment. Here every order comes from the caller's own one-time address, so it can waste only the caller's own fee money, and anyone can order again. And a bound could do harm: any token may come in, and a payment that needs more gas than a bound allows could never be made.
- **Public is everything but the secret.** What it leads to, the path, is public. The secret passes to the token contract as in [decision 2](../../adr/0002-the-asker-calls-the-token-contract.md).

## The token contract

It decides what may be ordered from the lockbox, creates the token, and keeps everything permanent.

### Its fields

| Index | Field | Type | Size | Written by |
|---|---|---|---|---|
| 0 | `asker` | `ContractAddress`, sealed | 32 | the constructor |
| 1 | `answerKey` | `Secp256k1Point`, sealed | 65 | the constructor |
| 2 | `lockbox` | `Bytes<20>`, sealed | 20 | the constructor |
| 3 | `chainId` (Ethereum only) | `Uint<64>`, sealed | 8 | the constructor |
| 4 | `created` | `Set<Uint<64>>`, by the deposit's number | 63 for each deposit | `mint`. **Never removed** |
| 5 | `withdrawals` | `Map<Bytes<32>, Withdrawal>`, by the withdrawal's id | 102 for each | `withdraw`; `changeAddress` changes one. **Never removed** |

On Tron, with no chain id, the last two are at 3 and 4. The signers never read this contract, so its size stops nothing we know of ([M6](../../open-questions.md#for-midnight)). Sizes are of the state as the runtime writes it.

```compact
struct Withdrawal { asset: Bytes<20>; amount: Uint<64>; dest: Bytes<20>; owner: UserAddress; }
```

**A withdrawal's id** is the [path](messages.md#paths) of its first one-time address. It never changes, and the lockbox remembers it for ever. That is why the record is never removed: with the id free again, somebody could withdraw under it a second time, and the lockbox would never pay that.

### Interface

```compact
// Ethereum
constructor(askerAddress: ContractAddress, root: Secp256k1Point, chain: Uint<64>, lockboxAddress: Bytes<20>)
// Tron
constructor(askerAddress: ContractAddress, root: Secp256k1Point, lockboxAddress: Bytes<20>)

circuit mint(
  answer: RespondBidirectionalEventV1, asset: Bytes<20>, amount: Uint<64>,
  to: UserAddress, number: Uint<64>, until: Uint<64>, path: Bytes<32>, f: Fees
): [];
circuit ticket(id: Bytes<32>): [];
circuit changeAddress(id: Bytes<32>, dest: Bytes<20>): [];

// Called by the asker
circuit ask(
  asset: Bytes<20>, amount: Uint<64>, to: UserAddress, number: Uint<64>, until: Uint<64>, secret: Bytes<32>
): Order<5>;
circuit withdraw(
  asset: Bytes<20>, amount: Uint<64>, dest: Bytes<20>, owner: UserAddress, secret: Bytes<32>
): Order<5>;
circuit sendAgain(id: Bytes<32>, secret: Bytes<32>): Order<5>;
```

**The two forms differ** in the field `chainId`, that argument of the constructor, `Fees`, and the way the request is built. On Tron an order's `chainId` is 0.

The contract never calls another, and does not look at who calls it ([decision 2](../../adr/0002-the-asker-calls-the-token-contract.md)). Called without the asker, nothing is signed: `ask` and `sendAgain` then have no effect at all, and `withdraw` takes the token in and records the withdrawal, which anyone can have paid afterwards with `sendAgain`. The circuits are the same on both networks.

### `constructor`

| | |
|---|---|
| 1 | the root key is not the empty point: `no root key` |
| 2 | the lockbox's address is not empty: `no lockbox` |
| 3 | the answer key is not the empty point: `no answer key`. It could only be with a root key chosen for it, and nothing could then be proved |
| Writes | every sealed field. `answerKey` is [derived](../shared.md#addresses-and-keys) from the root key and the asker's address |

**What it cannot check, and people must:** that the lockbox is there, is the published one, names this asker and has the same root key; and that `chain` is the network the signers watch. **If there is no contract at that address,** nothing can be created: a call to it works and returns nothing, a word was declared, and so [no answer is ever given](../shared.md#a-request). **If there is another contract,** it can answer "true" to anything, and the token has nothing behind it.

### `ask`

Orders the lockbox to take a deposit.

| | |
|---|---|
| Who | the first time, whoever has the deposit's secret, because the lockbox accepts only its one-time address. Once it is counted, anyone, with a secret of their own |
| 1 | `until` is at most 86,400 seconds after the block time: `ends more than a day ahead` |
| Writes | nothing |
| Returns | an order from the take path of `secret`: `take(asset, amount, to, number, until)` |

- **It cannot see the deposit.** `asset`, `amount`, `to` and `number` have to be what the lockbox [recorded](#deposit), or the order fails outside.
- **`until`:** pass the present time plus an hour or two, long enough for Midnight to be final, the signers to sign and the order to land. On Tron the same as `ends`. A second order for a counted deposit works also after it. Whoever has the order asks again for a new one if it ended.

### `mint`

Creates the token for a counted deposit.

| | |
|---|---|
| Who | anyone, at any time |
| 1 | on Tron, the fields given fit ([Signet.compact:767-779](https://github.com/sig-net/midnight-integration/blob/9f7aae02a4d880b6d947bd551c96bf68fac9dbdb/packages/signet-midnight/src/Signet.compact#L767-L779)) |
| 2 | the request rebuilt from the arguments has the answer's id: `answer to another request` |
| 3 | the answer is signed under `answerKey`: `answer not signed by the signers` |
| 4 | the outcome is `executed`: `the deposit was not counted` |
| 5 | the deposit's number is not in `created`: `already created` |
| Writes | the number into `created` |
| Creates | `amount` units of the token's [kind](messages.md#the-kinds-of-token), for `to` |

The caller gives the exact fields of the request that landed, its path among them. They are in the asker until somebody clears it, and in Midnight's history after that. `until` is the last word of the request. If they cannot be found, anyone asks again and uses the new ones. **The number decides, not the request:** a deposit that was asked for five times still creates one token.

### `withdraw`

Takes the token out of use and orders its payment.

| | |
|---|---|
| Who | whoever holds `amount` of the token |
| 1 | `amount` > 0: `nothing to pay` |
| 2 | `dest` is neither the empty address nor the lockbox: `address not allowed` |
| 3 | no withdrawal has this secret's id: `this secret was already used` |
| 4 | takes in `amount` of the token's kind |
| Writes | `withdrawals[id]` |
| Returns | an order from the pay path of `secret`: `pay(asset, amount, dest, id, path)`, where the path is the id |
| Public | everything but `secret` |

- **There is no way back.** A withdrawal is paid, sooner or later, and never returned. Returning it would need proof that no signed payment can still land, and the lockbox could not take one back. What helps instead is another address, below.
- **It cannot see whether the token's issuer has blocked `dest`,** and [not every token refuses such an address](../shared.md#an-outside-address-that-an-issuer-has-blocked).
- **`owner`** gets the ticket that can change the address, and nothing else. The contract cannot tell a wrong one: if the address then refuses the money, nobody can change it, and the withdrawal is stuck. A wallet passes its own.
- **The tokens taken in stay in this contract for good.** No circuit sends them out. So the token in people's hands is what was created, less what this contract holds.

### `sendAgain`

| | |
|---|---|
| Who | anyone |
| 1 | the withdrawal is recorded: `no such withdrawal` |
| Writes | nothing |
| Returns | an order from the pay path of the caller's own `secret`, to pay what is on record |

There may be several signed payments for one withdrawal, from several addresses. The lockbox makes the first and refuses the others.

### `ticket`

Makes the thing that only the owner of a withdrawal can spend.

| | |
|---|---|
| Who | **anyone, for anybody** |
| 1 | the withdrawal is recorded: `no such withdrawal` |
| Writes | nothing |
| Creates | one unit of a kind that belongs to this id, for the withdrawal's `owner` |

### `changeAddress`

| | |
|---|---|
| Who | whoever holds a ticket of this withdrawal |
| 1 | the withdrawal is recorded: `no such withdrawal` |
| 2 | `dest` is neither the empty address nor the lockbox: `address not allowed` |
| 3 | takes in one ticket of this id. Without it the transaction does not balance, and Midnight refuses it |
| Writes | the withdrawal's `dest`, and nothing else in it |

- **It orders nothing.** `sendAgain` comes after it.
- **A payment already signed for the old address stays good.** So the old address may still be paid if it begins to accept. An owner changes the address when the old one refused, or is his own.
- **After the payment it changes only the record,** because the lockbox pays an id once.
- **Why a ticket and not a secret:** [decision 11](../../adr/0011-a-withdrawal-is-paid-never-returned.md). What to beware of: [a ticket](states.md#a-ticket).

## Two people at once

Beside [what can meet in both designs](../shared.md#two-people-at-once):

| Two that do | What happens |
|---|---|
| `mint` for one deposit, with two different answers | one lands, the other is refused, and the work is done |
| `changeAddress` twice for one withdrawal | the second is refused, and is made again with the same ticket |
| `sendAgain` while the address is changed | whichever is proven against the old record is refused, and is made again |
| two orders for one deposit or one withdrawal, outside | the first does it. A second `take` changes nothing, a second `pay` fails and costs its sender one fee |
| `take` of two deposits, near the limit | the first fits. The second is refused, its fee is used, and it can still be refunded |

## The one-time addresses

One for each secret and use. What such addresses are, and why nobody holds their key: [shared.md](../shared.md#addresses-and-keys).

| | Take address | Pay address |
|---|---|---|
| Path tag | 1 | 2 |
| Can be ordered to | call the lockbox's `take` (`ask`) | call the lockbox's `pay`, for a recorded withdrawal (`withdraw`, `sendAgain`) |
| Can never | hold tokens usefully, send coin, call anything else | the same |
| Ordered by | whoever has its secret | the same |
| Holds | fee money for one order, or a few | the same |
| If tokens are sent there by mistake | **lost** | **lost** |

**Leftover ETH or TRX** at any of them can only be spent as fees, by whoever has the secret. No order sends it anywhere.

**The lockbox's own address:** tokens that reach it by a plain transfer, not through `deposit`, belong to nobody and are lost. An application must never show it as an address to send to.

## Sizes

Rows, then `k`, the power of two that a proof needs. Printed by [the experiment](../../../experiments/lockbox-contracts/README.md).

| Contract | Circuit | Ethereum | Tron |
|---|---|---|---|
| asker | `pair` | 147 (8) | 147 (8) |
| asker | `ask` | 11,347 (14) | 19,797 (15) |
| asker | `withdraw` | 11,352 (14) | 19,782 (15) |
| asker | `sendAgain` | 11,167 (14) | 19,617 (15) |
| asker | `clear` | 746 (10) | 746 (10) |
| token | `ask` | 50,779 (16) | 50,768 (16) |
| token | `mint` | 82,474 (17) | 90,951 (17) |
| token | `withdraw` | 53,000 (16) | 52,989 (16) |
| token | `sendAgain` | 44,696 (16) | 44,685 (16) |
| token | `ticket` | 5,894 (13) | 5,894 (13) |
| token | `changeAddress` | 5,941 (13) | 5,941 (13) |

The lockbox is 140 lines of Solidity without comments and empty lines, and 7,387 bytes of code.

## What each step costs outside

Gas on Ethereum, of whole signed transactions in a local machine, with the plain token that OpenZeppelin publishes. **A real token's own work comes on top,** in `approve`, `deposit`, `refund` and `pay`: USDC is reached through a proxy ([FiatTokenProxy.sol](https://github.com/circlefin/stablecoin-evm/blob/master/contracts/v1/FiatTokenProxy.sol)). That has not been measured.

| Step | Gas |
|---|---|
| `approve` | 46,347 |
| `deposit`, with fee money to a new address | 213,413 to 264,746 |
| `take`, the first time | 51,058 to 68,146 |
| `take`, again | 30,677 |
| `refund` | 58,847 |
| fee money sent on its own | 21,000 |
| `pay`, to an address that holds none of the token | 119,018 |
| `pay`, to one that holds some | 101,951 |

The higher figure of `deposit` and `take` is for the first of a token in a new lockbox. Pass 200,000 as `gas` in an order. `take` only reads the token's balance and stays well below it, and so does `pay` with the plain token. With USDC and USDT `pay` has not been measured; one that ran out would only cost its sender a fee. On Tron nothing has been measured.

## Option: a rescue that sleeps

**This is not part of the design.** It is one thing that a bridge could be created with, and nobody can add it later. **Nobody has been asked to be a member of the committee it needs.**

**What it is for.** If the messenger stops for good, everything counted is lost, because the lockbox obeys nobody else. With this option it obeys one other party, a committee, and only after seven months in which no deposit was counted.

**How it sleeps.** The lockbox remembers when it last **counted a deposit**. After **180 days** without one, the committee may announce, in public, that it will open the lockbox. After **30 more days** in which still none is counted, the lockbox is open: it refuses the bridge from then on, and pays what the committee orders. One deposit counted in the meantime puts it back to sleep, and the 180 days begin again. **Opening is for good.** If the messenger comes back a day later, it is too late.

**Why only a counted deposit is a sign of life.** Its order [ends within a day](#ask), so it shows that the messenger signed lately. An order to pay has no end on Ethereum. If it counted, somebody could keep old ones and send one every few months, and the lockbox would never open.

### What it adds to the lockbox

`LockboxWithRescue` inherits the lockbox and changes no function's form, so **the two contracts on Midnight stay as they are.** It has three more values in the code, `committee`, `silence` and `notice`, and two slots:

| Slot | Field | Type | Written by |
|---|---|---|---|
| 6 | `lastHeard` | `uint256`, a time in seconds. It begins with the creation of the lockbox | `take`, when it counts |
| 7 | `announced` | `uint256`, a time in seconds, 0 at first | `announce` |

```solidity
constructor(
    uint256 x, uint8 v, bytes32 asker_, address[] memory tokens, uint256[] memory limits, uint256 other,
    address committee_, uint256 silence_, uint256 notice_
)
function announce() external;
function opened() public view returns (bool);
function rescue(address token, uint64 amount, address to, bytes32 id) external;
event Announced(uint256 opensAfter);
```

| Function | What is new |
|---|---|
| constructor | after the lockbox's own checks: there is a committee, and neither wait is 0: `no committee or no wait` |
| `take`, `pay` | a check before all others but `busy`: the lockbox is not open: `the rescue has opened`. Also for a deposit that is counted already |
| `announce` | 1. the caller is the committee: `not the committee`. 2. now > `lastHeard + silence`: `heard from too recently`. 3. `announced` <= `lastHeard + silence`: `already announced` |
| `opened` | `announced > lastHeard + silence`, and now > `announced + notice` |
| `rescue` | 1. the caller is the committee: `not the committee`. 2. `opened()`: `still asleep`. Then [`pay`](#pay) from its check 2 on, with the event `Paid`: once for each id, only counted money, never waiting money |
| `deposit`, `refund` | nothing. Waiting deposits go back at any time, also when it is open |

### What the committee can and can never do

| It can, once open | It can never |
|---|---|
| pay any amount of counted money, to anybody, under any id not paid yet | touch a deposit that is waiting |
| pay nobody at all | pay one id twice |
| pay too little under an id, or pay it in a worthless token, and the id then counts as paid. That cannot be undone. The event `Paid` says what was really sent, `paid(id)` does not | do anything in the first 210 days after a deposit was counted |
| | stop, delay or refuse an order of the bridge before it opens |
| | be replaced, or change either wait |

**Who is owed is not in the lockbox.** It is on Midnight: `withdrawals` names each amount and address. After the opening, holders call `withdraw`, which needs no answer from anybody, and the committee pays each id that is recorded and that `paid` does not know.

**A counted deposit that never got its token** needs care. For each one the committee first looks for an answer "executed" in the Responder's events. If there is one, anyone creates the token with it, and it is paid like every other token, as a withdrawal. Only a deposit with no such answer is paid back to its depositor, under its own number as the id, and these come last, after a closing day that was announced long before. From then on no withdrawal is paid any more, because an answer may still turn up and create the token of a deposit that was paid back. The other way round, a deposit could be paid back and its token still be created and cashed, out of somebody else's money, and nothing would show which token it was.

### What it costs in trust

1. **"Nobody holds a key" becomes "nobody, while it works".** After seven months of silence, enough members together can take everything that is counted. Nothing in the contract makes them follow the list.
2. **A false silence.** A bridge into which nobody comes for seven months looks the same to the lockbox as a dead messenger, also if people are leaving it all the time. So does one where no deposit **can** be counted: its limit is full, or its only token is short. One deposit of the smallest amount, counted in every 180 days or in the month after an announcement, prevents it. Anyone can make it, and somebody has to. If the limit is full, a holder first withdraws a little, and one deposit is counted in the room that makes. Anybody rich can fill the limit on purpose, a member of the committee too. If the token is frozen or short as well, nothing prevents the opening. A bridge that Midnight can no longer run falls silent too. Then the opening is no mistake, but nobody can call `withdraw` any more: the committee could only go by who holds the token on Midnight, which is public, and nothing in the lockbox ties a payment to that.
3. **It helps against one thing only.** A thief with the messenger's key empties the lockbox long before it opens, and an issuer's freeze stops the committee too.
4. **It needs people for years:** members who are independent of each other and of whoever built the bridge, who keep their keys, watch, and know the procedure. We think of five, any three of whom can act, behind one address: a multi-signature contract on Ethereum, an account with several keys on Tron. What the law makes of such members has not been asked either.

**A committee that can act while things work** was refused. The lockbox cannot see Midnight, so it cannot tell a thief's order from an honest one, nor can a rule in it. Whoever could stop a theft could also hold or take honest money.

It adds 36 lines, and makes 8,758 bytes of code in place of 7,387. The [experiment](../../../experiments/lockbox-contracts/README.md) puts the outside contract through 35 checks, with plain calls from the bridge's addresses.

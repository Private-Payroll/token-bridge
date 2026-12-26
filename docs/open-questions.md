# Open questions

What we could not answer from public code and documents. One list for each team. An
answer with a link is ideal; "we don't know yet" is also useful.

## For Sig Network

| Id | Question | Why it matters | Design |
|---|---|---|---|
| N10 | Is a contract holding other people's money at addresses you sign for a use you want to support? | It is the whole of the direct design | direct |
| N1 | Will requests be signed for **key version 2**, and for each network's root key, without an end date? If not, how much notice would there be? | Neither design can change its keys. If signing for them stops, what is across can never be paid out ([E2](evidence.md#e2)) | both |
| N2 | Which Ethereum and Tron networks do the nodes serving Midnight **preprod** and **mainnet** watch today, and which release do they run? Do the nodes use Tron endpoints that are independent of each other? | The code allows one Ethereum network for each node, and a node with no Tron connection signs, but gives no answer until it has one ([E9](evidence.md#e9), [E12](evidence.md#e12)). Each node judges from its own endpoint whether a Tron payment ever landed | both |
| N3 | How many nodes sign, how many are needed, and who runs them? | Whoever controls enough of them controls the money in both designs | both |
| N4 | If a transaction landed but its return could not be read, could it be answered later, for example as "executed, return unreadable"? | Today it is not answered ([E6](evidence.md#e6)). Both designs avoid the case. An answer would make every other design on top simpler and safer | direct most |
| N5 | If an answer is lost **after** an Ethereum transaction has landed, is this the right cure: announce the same request again, then post the **original** signature to the Responder? And can a request be lost by the nodes at all, for example when they agree to reset a checkpoint? | A new signature gives a new transaction hash, so on its own it does not lead back to the one that landed. The direct design rests on this cure. The lockbox design does not: its lockbox can be asked again | direct most |
| N6 | Would the Signer contract move to a new address with a later release, and would the old one still be read? | Both designs take its address as an argument for this reason. We would like to know that this is enough | both |
| N7 | Do you want an agreement, or charge a fee, for use on mainnet? Is there a limit on how many requests a contract may make? | The documents we read name none | both |
| N8 | Can the **7 MiB** limit on the asking contract's state change, or could only the one request be read? | It is the reason both designs need a separate contract that only asks ([E18](evidence.md#e18)). Without it each would be one contract smaller, and a flood of requests could not make everybody wait | both |
| N9 | Is it safe to remove a request from the contract an hour after it was announced, answered or not? | The code reads it at the block of the announcement ([E19](evidence.md#e19)). Both designs need to clear old requests | both |

## For Midnight

| Id | Question | Why it matters | Design |
|---|---|---|---|
| M1 | Can circuits deployed with **no maintenance authority** stop being accepted after an upgrade? With what notice, and what could their users do? | Neither design has a maintenance authority. If the circuits stop, the money outside can no longer be asked for ([E21](evidence.md#e21)) | both |
| M2 | Is a k 17 proof practical in a browser and in a wallet today? | Both designs need it for `mint` and `withdraw` ([S1](evidence.md#s1), [S2](evidence.md#s2)) | both |
| M3 | Do ordinary wallets balance, prove and submit a transaction in which one contract calls another, and a third, when the last is not the application's own? | Every request calls the asker, the token contract and Sig Network's Signer in one transaction, with three proofs | both |
| M4 | Is there a better way for a contract to know that the caller controls a given **unshielded address** than sending that address a token and taking it back? | The direct design does exactly that, to let only the owner send a deposit back | direct |
| M5 | Two people who change the same ledger entry in one block collide, and one tries again. Is there a recommended pattern for a running total that many people change at once? | A bridge-wide limit needs such a total. The direct design has no limit for this reason | direct most |
| M6 | Does a contract whose state only grows, by about 100 to 250 bytes for each deposit or withdrawal, meet a limit or a rising cost? | The token contract's records are permanent | both |

## For anyone

| Id | Question |
|---|---|
| A1 | Is there a second, independent network that signs for a contract's own addresses and could serve as a check on the first? With two messengers, a different design becomes possible. |
| A2 | Which exchanges refuse, delay or change the amount of a withdrawal to an address that has never been used? |
| A3 | Our sketches and measurements ([evidence](evidence.md#our-own-measurements)) should be published as experiments that anyone can repeat. In what form would they help you most? |
| A4 | Do USDC, WETH, and USDT on both networks always **fail** when a transfer cannot move the full amount? Where is that shown for the contract in use today? The direct design may list only such tokens. |

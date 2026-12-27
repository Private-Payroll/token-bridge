# Glossary

One meaning for each word, in every document here.

| Word | Meaning |
|---|---|
| **answer** | the messenger's signed report on one request (its attestation): executed, failed or unviable |
| **answer key** | the public key an answer must be signed with, one for each asking contract |
| **asker** | the contract on Midnight that keeps requests and has them signed |
| **bundle** | several Ethereum transactions handed together to those who build blocks, through a private relay, to be included in order and all or none. No relay is chosen or tried here |
| **bridge** | one asker and one token contract, for one outside network, with the addresses derived for them, and the lockbox where there is one |
| **to clear** | to remove old requests from the asker |
| **to count a deposit** | to move it from "can go back" to "stands behind the token" |
| **decision** | a choice written down in [adr/](adr/), with what was refused |
| **deposit address** | mpc-custody: the outside address where one person's tokens arrive |
| **executed** | the transaction is in a final block and worked |
| **expiry** | the time after which a Tron transaction can no longer land |
| **failed** | the transaction is in a final block and had no effect: it reverted |
| **fee money** | ETH or TRX at an address, to pay for one transaction |
| **final block** | a block its network will not undo: finalized on Ethereum, solidified on Tron |
| **healthy** | the messenger signs, watches and answers. One answer may still be late, lost or impossible to give |
| **kind of token** | what makes a token on Midnight that token and no other (its token type, or color) |
| **lane** | mpc-custody: an address that belongs to one person and pays that person's withdrawals out of the main address |
| **limit** | lockbox: the most of one token that may be counted and still in the lockbox at one moment |
| **listed token** | mpc-custody: a token named when the bridge was created. No other can be counted |
| **lockbox** | the contract on the outside network that holds the money, in the design of that name |
| **main address** | mpc-custody: the one address that holds all counted money |
| **messenger** | the service that signs outside transactions and reports what happened. In both designs it is Sig Network's group of signers, meaning enough of its nodes together |
| **nonce** | the number each transaction of an Ethereum address carries. Ethereum accepts each number once, in order. Tron has none. (The nonce of a Midnight deployment is another thing: a random value that goes into the contract's address) |
| **one-time address** | lockbox: an address derived from one secret, that sends an order to the lockbox. A *take address* has deposits counted, a *pay address* has withdrawals paid |
| **order** | what the token contract tells the asker to have signed |
| **outside network** | Ethereum or Tron |
| **path** | 32 bytes that name one of the addresses derived for a contract |
| **request** | what the asker stores and the messenger signs: one outside transaction, and what it returns |
| **request id** | 32 bytes worked out from everything that matters in a request |
| **root key** | the messenger's published public key for one Midnight network. Every other key is derived from it |
| **rescue** | lockbox: an option in which a committee can pay out counted money after a long time in which no deposit was counted |
| **sealed** | set when the contract is created, and never changed |
| **sun** | a millionth of a TRX |
| **ticket** | a token that shows who the owner is. In mpc-custody its holder can send a deposit to one destination, before one time. In the lockbox design its holder can change where one withdrawal goes |
| **the token** | what a bridge creates on Midnight, one kind for each outside token. It is public (unshielded): holders and amounts can be seen |
| **unviable** | the transaction can never land |
| **waiting** | lockbox: said of a deposit that is not counted, and can be refunded |
| **witness** | a private input that a circuit asks the caller's own program for |

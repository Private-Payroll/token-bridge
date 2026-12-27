# Glossary

Each term has one meaning in each design. Where the two designs differ, the entry says so.

| Term | Meaning |
|---|---|
| **activity** | lockbox, with inactivity recovery: a credited deposit. Payments do not count as activity |
| **attestation** | Sig Network's signed report on the outcome of one request: executed, failed or unviable |
| **available** | Sig Network signs, watches and attests. One attestation may still be late, lost or impossible to give |
| **bridge** | one requester and one token contract, for one external chain, with the addresses derived for them, and the lockbox where there is one |
| **bridged funds** | the external tokens that back the bridged token |
| **bridged token** | what a bridge mints on Midnight, one token type for each external token. It is public (unshielded): holders and amounts can be seen |
| **bundle** | several Ethereum transactions handed together to those who build blocks, through a private relay, to be included in order and all or none. No relay is chosen or tried here |
| **committee** | lockbox, with inactivity recovery: the named account that can pay out credited funds once recovery is open |
| **credit** | lockbox: to mark a pending deposit as backing the bridged token. It can then no longer be refunded. mpc-custody: to move a deposit to the main address |
| **deadline** | the time until which an order to credit, or a ticket, is valid |
| **decision** | a choice written down in [adr/](adr/), with what was rejected |
| **default limit** | lockbox: the limit of every token that has none of its own |
| **deployer** | whoever creates the contracts of a bridge. In a bridge that passed the [checks](architecture.md#verifying-a-bridge-before-use) they keep no power over the funds. On Tron they keep three settings of the lockbox that touch no funds |
| **deposit address** | mpc-custody: the derived address where one user's deposit arrives |
| **deposit id** | lockbox: the number that identifies one deposit |
| **derived address** | an external chain address that Sig Network can sign for on behalf of one contract and one path |
| **destination address** | the external address that a withdrawal or a reclaim pays |
| **executed** | the transaction is in a final block and succeeded |
| **expiration** | the time after which a Tron transaction can no longer land |
| **external chain** | Ethereum or Tron |
| **external transaction** | a transaction on the external chain |
| **failed** | the transaction is in a final block and had no effect: it reverted |
| **final block** | a block that its chain will not undo: finalized on Ethereum, solidified on Tron |
| **gas funds** | ETH or TRX at an address, to pay for one transaction |
| **inactivity period** | lockbox, with inactivity recovery: the time without a credited deposit after which the committee may announce recovery |
| **inactivity recovery** | lockbox: an option in which a committee can pay out credited funds after a long time in which no deposit was credited |
| **limit** | lockbox: the most of one token that may be credited and still in the lockbox at one time |
| **lockbox** | the contract on the external chain that holds the funds, in the design of that name |
| **main address** | mpc-custody: the one address that holds all credited funds |
| **mint** | to create units of a token on Midnight |
| **mint back** | mpc-custody: to mint the bridged token again for a withdrawal whose payment did not happen |
| **MPC network** | Sig Network's nodes, which together sign external transactions and attest their outcomes. In both designs "Sig Network" means enough of them together |
| **non-standard token** | a token whose transfer does not do the usual thing, for example one that takes a transfer fee |
| **nonce** | the number that each transaction of an Ethereum account carries. Ethereum accepts each number once, in order. Tron has none. The nonce of a Midnight deployment is different: a random value that goes into the contract's address |
| **notice period** | lockbox, with inactivity recovery: the time between the committee's announcement and the opening of recovery |
| **notification** | the data that tells Sig Network where to find a request |
| **one-time address** | lockbox: a derived address made from one secret, which sends one kind of call to the lockbox. A *credit address* has deposits credited, a *pay address* has withdrawals paid, by the lockbox's `pay`. Not to be confused with the *payout address* of mpc-custody |
| **order** | what the token contract tells the requester to have signed: one call to one external contract, from one derived address |
| **path** | 32 bytes that name one of the addresses derived for a contract |
| **payout address** | mpc-custody: a derived address that belongs to one user and pays that user's withdrawals out of the main address |
| **pending** | said of a deposit that is not yet credited. It can still be refunded (lockbox) or reclaimed (mpc-custody) |
| **prune** | to remove old requests from the requester. In mpc-custody, also to remove an expired ticket |
| **reclaim** | mpc-custody: to send a pending deposit from its deposit address back out, with a ticket |
| **refund** | lockbox: to return a pending deposit to an address that its depositor chooses |
| **request** | what the requester stores and Sig Network signs: one external transaction, and what it returns |
| **request id** | 32 bytes computed from everything that identifies a request |
| **requester** | the contract on Midnight that stores requests and has them signed |
| **resubmit** | to have the payment of a recorded withdrawal requested again |
| **response key** | the public key that an attestation must be signed with, one for each requester contract |
| **root key** | Sig Network's published public key for one Midnight network. Every other key is derived from it |
| **sealed** | set when the contract is created, and never changed |
| **settle** | mpc-custody: to close a withdrawal with its attestation |
| **signature** | Sig Network's signature over one external transaction, posted so that anyone can send the transaction |
| **Signer, Responder** | Sig Network's two contracts on Midnight. Requests are announced through the Signer. Signatures and attestations are posted through the Responder |
| **sun** | a millionth of a TRX |
| **supported token** | a token that the bridge accepts. In mpc-custody, only the tokens named when the bridge was created can be credited |
| **ticket** | a token on Midnight that proves ownership. In mpc-custody its holder can send a deposit to one destination address, before its deadline. In the lockbox design its holder can change the destination address of one withdrawal |
| **token contract** | the contract on Midnight that mints and receives the bridged token and keeps the permanent records |
| **token type** | what makes a token on Midnight that token and no other, also called its color |
| **transfer fee** | a part of a transfer that the token itself keeps, so that the receiver gets less than was sent |
| **unviable** | the transaction can never land |
| **witness** | a private input that a circuit asks the caller's own program for |

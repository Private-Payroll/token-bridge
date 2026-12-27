#!/usr/bin/env python3
"""Randomised model test of the mpc-custody rules against an external chain. Python 3.9 or later, nothing to install.

    python3 model.py                   run both chains with every rule in place
    python3 model.py --break-each      leave out one rule at a time; every one must be caught
    python3 model.py --runs 20000      how many runs for each chain (2000 if not given)
"""
import argparse
import random

EXECUTED, FAILED, UNVIABLE = "executed", "failed", "unviable"

RULES = {
    "request-again": "a lost attestation can be recovered by requesting again",
    "mint-once": "an attested deposit is remembered, and minted once",
    "executed-only": "a deposit is minted only on the outcome executed",
    "one-nonce": "every attempt at a withdrawal uses the withdrawal's own nonce (Ethereum)",
    "next-nonce": "each withdrawal of a payout address uses its next nonce (Ethereum)",
    "match-nonce": "settling compares the nonce in the attestation with the withdrawal's (Ethereum)",
    "no-unviable": "on Ethereum an attempt attested unviable does not mint the token back",
    "attestation-first": "the token is minted back only on a signed attestation",
}


class InvariantViolation(Exception):
    """The run reached a state the design forbids."""


class Request:
    def __init__(self, kind, path, nonce, amount, expires, withdrawal=None):
        self.kind, self.path, self.nonce, self.amount = kind, path, nonce, amount
        self.expires, self.withdrawal = expires, withdrawal
        self.outcome, self.attested = None, False


class Withdrawal:
    def __init__(self, payout, nonce, amount):
        self.payout, self.nonce, self.amount = payout, nonce, amount
        self.attempts, self.payments = [], 0
        self.state = "open"  # then "paid" or "returned"


class Simulation:
    def __init__(self, seed, tron, left_out):
        self.r = random.Random(seed)
        self.seed, self.tron, self.left_out = seed, tron, left_out
        self.now = 0
        self.main = 0                 # external tokens at the main address
        self.at_deposit = {}          # external tokens at each deposit address
        self.used_nonces = {}        # the external chain's next nonce for each address
        self.requests, self.withdrawals = [], []
        self.payout_next = {}
        self.minted = set()
        self.supply = 0               # bridged tokens held by users

    def rule(self, name):
        return name != self.left_out

    # What the contracts do

    def request(self, kind, path, nonce, amount, withdrawal=None):
        q = Request(kind, path, nonce, amount, self.now + self.r.randint(1, 20), withdrawal)
        self.requests.append(q)
        return q

    def withdraw(self, payout, amount):
        self.supply -= amount
        nonce = self.payout_next.get(payout, 0)
        if self.rule("next-nonce") or self.r.random() < 0.5:
            self.payout_next[payout] = nonce + 1
        w = Withdrawal(payout, nonce, amount)
        self.withdrawals.append(w)
        w.attempts.append(self.request("pay", payout, nonce, amount, w))

    def resubmit(self, w):
        if self.tron:
            return
        nonce = w.nonce if self.rule("one-nonce") else self.used_nonces.get(w.payout, 0)
        w.attempts.append(self.request("pay", w.payout, nonce, w.amount, w))

    def mint(self, q):
        if not q.attested or q.kind != "credit":
            return
        if q.outcome != EXECUTED and self.rule("executed-only"):
            return
        if id(q) in self.minted and self.rule("mint-once"):
            return
        self.minted.add(id(q))
        self.supply += q.amount

    def fits(self, q, w):
        """Whether request q is what the contract rebuilds from the record of withdrawal w."""
        if self.tron:
            return q in w.attempts
        same = q.kind == "pay" and q.path == w.payout and q.amount == w.amount
        return same and (q.nonce == w.nonce or not (self.rule("match-nonce") and self.rule("one-nonce")))

    def settle(self, q, w):
        if w.state != "open" or not q.attested or not self.fits(q, w):
            return
        if q.outcome == EXECUTED:
            w.state = "paid"
        elif q.outcome == FAILED or self.tron or not self.rule("no-unviable"):
            w.state = "returned"
            self.supply += w.amount

    # What the external chain does

    def land(self, q, force_fail=False):
        if q.outcome:
            return
        if self.tron:
            if self.now >= q.expires:
                q.outcome = UNVIABLE
                return
        else:
            used = self.used_nonces.get(q.path, 0)
            if used > q.nonce:
                q.outcome = UNVIABLE
            if used != q.nonce:
                return
            self.used_nonces[q.path] = q.nonce + 1
        source = self.main if q.kind == "pay" else self.at_deposit.get(q.path, 0)
        if force_fail or source < q.amount:
            if q.kind == "pay" and not force_fail:
                raise InvariantViolation("the main address cannot pay")
            q.outcome = FAILED
            return
        q.outcome = EXECUTED
        if q.kind == "pay":
            self.main -= q.amount
            q.withdrawal.payments += 1
        else:
            self.at_deposit[q.path] -= q.amount
            if q.kind == "credit":
                self.main += q.amount

    # What must hold after every step

    def check(self):
        to_mint = sum(q.amount for q in self.requests
                      if q.kind == "credit" and q.outcome == EXECUTED and id(q) not in self.minted)
        owed = sum(w.amount for w in self.withdrawals if w.state != "returned" and not w.payments)
        if self.main != self.supply + to_mint + owed:
            raise InvariantViolation(f"backing: {self.main} at the main address, {self.supply} held by users, {to_mint} to mint, {owed} owed")
        for w in self.withdrawals:
            if w.payments > 1:
                raise InvariantViolation("a withdrawal was paid twice")
            if w.payments and w.state == "returned":
                raise InvariantViolation("a withdrawal was paid and returned")
            if w.state == "paid" and not w.payments:
                raise InvariantViolation("a withdrawal was settled and never paid")

    def step(self):
        r, self.now = self.r, self.now + 1
        a = r.random()
        deposit = ("deposit", r.randint(0, 3))
        near = self.used_nonces.get(deposit, 0) + r.randint(0, 2)
        if a < .12:
            self.at_deposit[deposit] = self.at_deposit.get(deposit, 0) + r.randint(1, 50)
        elif a < .32:
            self.request("credit", deposit, near, r.randint(1, 60))
        elif a < .36:
            self.request("reclaim", deposit, near, r.randint(1, 60))
        elif a < .50:
            if self.supply:
                self.withdraw(("payout", r.randint(0, 2)), min(self.supply, r.choice((5, 5, 5, r.randint(1, self.supply)))))
        elif a < .56 and self.requests:
            q = r.choice(self.requests)
            q.attested = q.outcome is not None and (q.attested or self.rule("request-again"))
        elif a < .60 and self.withdrawals:
            w = r.choice(self.withdrawals)
            if w.state == "open":
                self.resubmit(w)
        elif a < .80 and self.requests:
            q = r.choice(self.requests)
            self.land(q, force_fail=r.random() < .15)
            q.attested = q.outcome is not None and (q.attested or r.random() < .75)
        elif self.requests:
            q = r.choice(self.requests)
            self.mint(q)
            for w in self.withdrawals:
                if w.state == "open" and self.fits(q, w):
                    self.settle(q, w)
                    break
            if not self.rule("attestation-first") and self.withdrawals:
                w = r.choice(self.withdrawals)
                if w.state == "open":
                    w.state = "returned"
                    self.supply += w.amount

    def end(self):
        """Every honest user now finishes, from signed attestations alone."""
        def attested(q):
            if self.rule("request-again"):
                q.attested = q.outcome is not None
            return q.attested
        for _ in range(4000):
            self.now += 25
            unpaid = [w for w in self.withdrawals if w.state == "open" and not w.payments]
            unminted = [q for q in self.requests if q.kind == "credit" and q.outcome == EXECUTED and id(q) not in self.minted]
            if not unpaid and not unminted:
                break
            for w in sorted(unpaid, key=lambda x: x.nonce):
                over = [q for q in w.attempts if q.outcome == FAILED or self.tron and q.outcome == UNVIABLE]
                if over:
                    if attested(over[0]):
                        self.settle(over[0], w)
                else:
                    self.land(w.attempts[-1])
            for q in unminted:
                if attested(q):
                    self.mint(q)
            self.check()
        else:
            raise InvariantViolation("a deposit or withdrawal cannot progress")
        for path, amount in self.at_deposit.items():
            if amount:
                q = self.request("credit", path, self.used_nonces.get(path, 0), amount)
                self.land(q)
                q.attested = True
                self.mint(q)
        self.check()
        if self.main != self.supply:
            raise InvariantViolation("the backing does not equal the tokens at the end")

    def run(self, steps=400):
        for _ in range(steps):
            self.step()
            self.check()
        self.end()
        return len(self.withdrawals)


def main():
    p = argparse.ArgumentParser()
    p.add_argument("--runs", type=int, default=2000)
    p.add_argument("--break-each", action="store_true")
    a = p.parse_args()
    if not a.break_each:
        for tron in (False, True):
            total = sum(Simulation(seed, tron, None).run() for seed in range(a.runs))
            print(f"{'tron' if tron else 'ethereum'}: {a.runs} runs, {total} withdrawals, every rule held")
        return 0
    missed = 0
    for name, what in RULES.items():
        for tron in ((False,) if "Ethereum" in what else (False, True)):
            caught = None
            for seed in range(a.runs):
                try:
                    Simulation(seed, tron, name).run()
                except InvariantViolation as e:
                    caught = f"run {seed}: {e}"
                    break
            missed += caught is None
            print(f"{'tron' if tron else 'ethereum':8} without {name:18} {'caught, ' + caught if caught else 'NOT CAUGHT'}")
    return 1 if missed else 0


if __name__ == "__main__":
    raise SystemExit(main())

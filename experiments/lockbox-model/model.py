#!/usr/bin/env python3
"""Randomised model test of the lockbox rules against an external chain. Python 3.9 or later, nothing to install.

    python3 model.py                   run both chains with every rule in place
    python3 model.py --break-each      leave out one rule at a time; every one must be caught
    python3 model.py --runs 20000      how many runs for each chain (2000 if not given)
"""
import argparse
import random

EXECUTED, FAILED, UNVIABLE = "executed", "failed", "unviable"

RULES = {
    "refund-xor-credit": "a deposit that is credited cannot be refunded",
    "mint-once": "a minted deposit is remembered, whichever attestation is used",
    "executed-only": "a deposit is minted only on the outcome executed",
    "bind-to-deposit": "mint compares the attestation with the whole deposit",
    "idempotent-credit": "crediting a credited deposit again works, and changes nothing",
    "request-again": "anyone can request a credited deposit again, from another address",
    "paid-once": "the lockbox remembers every withdrawal it paid",
    "resubmit": "a payment that did not land can be resubmitted",
    "pay-as-recorded": "a resubmitted payment is the one on record",
    "change-destination": "the owner can change the destination of an unpaid withdrawal",
    "no-credit-when-short": "no deposit is credited while the backing is insufficient",
    "no-deposit-when-short": "no deposit is accepted while the backing is insufficient",
    "segregate-pending": "a payment leaves at least what is pending",
    "limit": "no more is credited than the limit",
}
LIMIT = 300


class InvariantViolation(Exception):
    """The run reached a state the design forbids."""


class Request:
    def __init__(self, kind, sender, nonce, expires, what, amount, good=True):
        self.kind, self.sender, self.nonce, self.expires = kind, sender, nonce, expires
        self.what, self.amount, self.good = what, amount, good
        self.deadline = expires + 60  # an order to credit has a deadline on both chains, a payment only expires on Tron
        self.outcome, self.attested = None, False


class Deposit:
    def __init__(self, id, amount):
        self.id, self.amount = id, amount
        self.state, self.refunds, self.tokens = "pending", 0, 0
        self.made_while_short = False  # accepted while the backing was insufficient


class Withdrawal:
    def __init__(self, amount, good):
        self.amount, self.good = amount, good  # good: the destination accepts funds
        self.payments = 0


class Simulation:
    def __init__(self, seed, tron, left_out):
        self.r = random.Random(seed)
        self.tron, self.left_out, self.now = tron, left_out, 0
        self.held = self.pending = self.credited = self.destroyed = self.supply = 0
        self.deposits, self.withdrawals, self.requests = [], [], []
        self.minted, self.paid = set(), set()
        self.used, self.senders = {}, 0
        self.paid_for_others = self.deep = False  # deep: the issuer destroyed pending funds too
        self.may_destroy = seed % 5 == 0  # in one run in five the issuer destroys part of what is credited

    def rule(self, name):
        return name != self.left_out

    # What the contracts on Midnight do

    def request(self, kind, what, amount, sender=None, good=True):
        if sender is None:
            self.senders += 1
            sender = self.senders
        nonce = self.used.get(sender, 0) + (self.r.random() < .1)
        q = Request(kind, sender, nonce, self.now + self.r.randint(1, 20), what, amount, good)
        self.requests.append(q)
        return q

    def withdraw(self, amount, good):
        self.supply -= amount
        w = Withdrawal(amount, good)
        self.withdrawals.append(w)
        self.request("pay", w, amount, good=good)

    def resubmit(self, w):
        amount = w.amount if self.rule("pay-as-recorded") else w.amount + 1
        return self.request("pay", w, amount, good=w.good)

    def mint(self, q, d):
        if q.kind != "credit" or not q.attested or (q.what is not d and self.rule("bind-to-deposit")):
            return
        if q.outcome != EXECUTED and self.rule("executed-only"):
            return
        if d.id in self.minted and self.rule("mint-once"):
            return
        self.minted.add(d.id)
        d.tokens += 1
        self.supply += d.amount

    # What the lockbox does

    def deposit(self, amount):
        missing = self.held < self.pending + self.credited
        if missing and self.rule("no-deposit-when-short"):
            return
        self.held += amount
        self.pending += amount
        self.deposits.append(Deposit(len(self.deposits), amount))
        self.deposits[-1].made_while_short = missing

    def refund(self, d):
        if d.state == "pending" or (d.state == "credited" and not self.rule("refund-xor-credit")):
            if self.held < d.amount:
                if self.deep and not d.made_while_short:
                    return
                raise InvariantViolation("a pending deposit cannot be refunded")
            if d.state == "pending":
                self.pending -= d.amount
            self.held -= d.amount
            d.state, d.refunds = "refunded", d.refunds + 1

    def credit(self, q):
        d = q.what
        if d.state == "credited":
            return self.rule("idempotent-credit")
        missing = self.held < self.pending + self.credited
        if d.state != "pending" or self.now > q.deadline or (missing and self.rule("no-credit-when-short")):
            return False
        if (self.credited + d.amount > LIMIT and self.rule("limit")):
            return False
        self.paid_for_others |= missing
        d.state = "credited"
        self.pending -= d.amount
        self.credited += d.amount
        return True

    def pay(self, q):
        w = q.what
        if (w in self.paid and self.rule("paid-once")) or not q.good or q.amount > self.credited or q.amount > self.held:
            return False
        if self.held - q.amount < self.pending and self.rule("segregate-pending"):
            return False
        self.paid.add(w)
        self.credited -= q.amount
        self.held -= q.amount
        w.payments += 1
        return True

    # What the external chain does with one signed order

    def land(self, q, force_fail=False):
        if q.outcome:
            return
        if self.tron:
            if self.now >= q.expires:
                q.outcome = UNVIABLE
                return
        else:
            used = self.used.get(q.sender, 0)
            if used > q.nonce:
                q.outcome = UNVIABLE
            if used != q.nonce:
                return
            self.used[q.sender] = used + 1
        worked = not force_fail and (self.credit(q) if q.kind == "credit" else self.pay(q))
        q.outcome = EXECUTED if worked else FAILED

    # What must hold after every step

    def check(self):
        to_mint = sum(d.amount for d in self.deposits if d.state == "credited" and not d.tokens)
        owed = sum(w.amount for w in self.withdrawals if not w.payments)
        if self.held + self.destroyed != self.pending + self.credited:
            raise InvariantViolation(f"accounting: {self.held} held, {self.pending} pending, {self.credited} credited")
        if self.credited != self.supply + to_mint + owed:
            raise InvariantViolation(f"backing: {self.credited} credited, {self.supply} held by users, {to_mint} to mint, {owed} owed")
        if self.paid_for_others:
            raise InvariantViolation("a new deposit was credited to cover an old loss")
        if self.held < self.pending and not self.deep:
            raise InvariantViolation("pending funds were used")
        if self.credited > LIMIT:
            raise InvariantViolation("above the limit")
        for d in self.deposits:
            if d.refunds + d.tokens > 1:
                raise InvariantViolation("a deposit was used twice")
        for w in self.withdrawals:
            if w.payments > 1:
                raise InvariantViolation("a withdrawal was paid twice")

    def step(self):
        r, self.now = self.r, self.now + 1
        a = r.random()
        if a < .12:
            self.deposit(r.randint(1, 60))
        elif a < .16 and self.deposits:
            self.refund(r.choice(self.deposits))
        elif a < .30 and self.deposits:
            d = r.choice(self.deposits)
            if d.state != "credited" or self.rule("request-again"):
                self.request("credit", d, d.amount, sender=("deposit", d.id) if d.state == "pending" else None)
        elif a < .42 and self.supply:
            self.withdraw(r.choice((min(5, self.supply), r.randint(1, self.supply))), r.random() < .85)
        elif a < .48 and self.withdrawals and self.rule("resubmit"):
            self.resubmit(r.choice(self.withdrawals))
        elif a < .51 and self.withdrawals and self.rule("change-destination"):
            r.choice(self.withdrawals).good = r.random() < .9
        elif a < .78 and self.requests:
            q = r.choice(self.requests[-30:])
            self.land(q, force_fail=r.random() < .1)
            q.attested = q.outcome is not None and (q.attested or r.random() < .75)
        elif a < .79 and self.may_destroy and self.held:
            loss = r.randint(1, self.held if r.random() < .3 else max(1, min(self.held, self.credited - self.destroyed)))
            self.held -= loss
            self.destroyed += loss
            self.deep |= self.held < self.pending
        elif self.requests and self.deposits:
            q = r.choice(self.requests)
            self.mint(q, q.what if q.kind == "credit" and r.random() < .9 else r.choice(self.deposits))

    def end(self):
        """Every honest user now finishes, with nothing but signed attestations and new requests."""
        for d in self.deposits:
            if d.state == "pending":
                self.refund(d)
        self.check()
        if self.pending and not self.deep:
            raise InvariantViolation("a pending deposit did not come back")
        for _ in range(60):
            unminted = [d for d in self.deposits if d.state == "credited" and not d.tokens]
            unpaid = [w for w in self.withdrawals if not w.payments]
            if not unminted and (not unpaid or self.destroyed):
                break
            for d in unminted:
                q = next((q for q in self.requests if q.kind == "credit" and q.what is d and q.outcome == EXECUTED and q.attested), None)
                if q is None and self.rule("request-again"):
                    q = self.request("credit", d, d.amount)
                    q.nonce = 0
                    self.land(q)
                    q.attested = self.r.random() < .75
                if q:
                    self.mint(q, d)
            for w in [] if self.destroyed else unpaid:
                if self.rule("change-destination"):
                    w.good = True
                if self.rule("resubmit"):
                    q = self.resubmit(w)
                    q.nonce = 0
                    self.land(q, force_fail=self.r.random() < .1)
            self.check()
        else:
            raise InvariantViolation("a deposit or withdrawal cannot progress")
        if not self.destroyed and self.credited != self.supply:
            raise InvariantViolation("the backing does not equal the tokens at the end")

    def run(self, steps=400):
        for _ in range(steps):
            self.step()
            self.check()
        self.end()
        return sum(d.state == "credited" for d in self.deposits), len(self.withdrawals)


def main():
    p = argparse.ArgumentParser()
    p.add_argument("--runs", type=int, default=2000)
    p.add_argument("--break-each", action="store_true")
    a = p.parse_args()
    if not a.break_each:
        for tron in (False, True):
            results = [Simulation(seed, tron, None).run() for seed in range(a.runs)]
            print(f"{'tron' if tron else 'ethereum'}: {a.runs} runs, {sum(x for x, _ in results)} deposits credited, "
                  f"{sum(y for _, y in results)} withdrawals, every rule held")
        return 0
    missed = 0
    for name in RULES:
        for tron in (False, True):
            caught = None
            for seed in range(a.runs):
                try:
                    Simulation(seed, tron, name).run()
                except InvariantViolation as e:
                    caught = f"run {seed}: {e}"
                    break
            missed += caught is None
            print(f"{'tron' if tron else 'ethereum':8} without {name:22} {'caught, ' + caught if caught else 'NOT CAUGHT'}")
    return 1 if missed else 0


if __name__ == "__main__":
    raise SystemExit(main())

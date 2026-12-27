#!/usr/bin/env python3
"""Random play of the lockbox rules against an outside network. Python 3.9 or later, nothing to install.

    python3 model.py                   play both networks with every rule in place
    python3 model.py --break-each      leave out one rule at a time; every one must be caught
    python3 model.py --games 20000     how many games for each network (2000 if not given)
"""
import argparse
import random

EXECUTED, FAILED, UNVIABLE = "executed", "failed", "unviable"

RULES = {
    "refund-or-count": "a deposit that is counted cannot be refunded",
    "created-once": "a deposit that got its token is remembered, whichever answer is used",
    "executed-only": "a deposit creates a token only on the answer executed",
    "same-deposit": "mint compares the answer with the whole deposit",
    "true-again": "taking a counted deposit again works, and changes nothing",
    "ask-again": "a deposit can be asked for again by anybody, from another address",
    "paid-once": "the lockbox remembers every withdrawal it paid",
    "send-again": "a payment that did not land can be ordered again",
    "on-record": "a payment ordered again is the one on record",
    "new-address": "the owner can change where an unpaid withdrawal goes",
    "nothing-missing": "nothing new is counted while money is missing",
    "no-deposit": "no deposit is taken in while money is missing",
    "keep-apart": "a payment leaves at least what is waiting",
    "limit": "no more is counted than the limit",
}
LIMIT = 300


class Broken(Exception):
    """The game reached a state the design forbids."""


class Request:
    def __init__(self, kind, sender, number, ends, what, amount, good=True):
        self.kind, self.sender, self.number, self.ends = kind, sender, number, ends
        self.what, self.amount, self.good = what, amount, good
        self.until = ends + 60  # an order to take ends on both networks, a payment only on Tron
        self.outcome, self.answered = None, False


class Deposit:
    def __init__(self, number, amount):
        self.number, self.amount = number, amount
        self.state, self.refunds, self.tokens = "waiting", 0, 0
        self.late = False  # made while money was missing


class Withdrawal:
    def __init__(self, amount, good):
        self.amount, self.good = amount, good  # good: the outside address accepts money
        self.payments = 0


class Game:
    def __init__(self, seed, tron, left_out):
        self.r = random.Random(seed)
        self.tron, self.left_out, self.now = tron, left_out, 0
        self.held = self.waiting = self.counted = self.destroyed = self.supply = 0
        self.deposits, self.withdrawals, self.requests = [], [], []
        self.created, self.paid = set(), set()
        self.used, self.senders = {}, 0
        self.paid_for_others = self.deep = False  # deep: the issuer destroyed waiting money too
        self.may_destroy = seed % 5 == 0  # in one game of five the issuer destroys part of what is counted

    def rule(self, name):
        return name != self.left_out

    # What the contracts on Midnight do

    def ask(self, kind, what, amount, sender=None, good=True):
        if sender is None:
            self.senders += 1
            sender = self.senders
        number = self.used.get(sender, 0) + (self.r.random() < .1)
        q = Request(kind, sender, number, self.now + self.r.randint(1, 20), what, amount, good)
        self.requests.append(q)
        return q

    def withdraw(self, amount, good):
        self.supply -= amount
        w = Withdrawal(amount, good)
        self.withdrawals.append(w)
        self.ask("pay", w, amount, good=good)

    def send_again(self, w):
        amount = w.amount if self.rule("on-record") else w.amount + 1
        return self.ask("pay", w, amount, good=w.good)

    def mint(self, q, d):
        if q.kind != "take" or not q.answered or (q.what is not d and self.rule("same-deposit")):
            return
        if q.outcome != EXECUTED and self.rule("executed-only"):
            return
        if d.number in self.created and self.rule("created-once"):
            return
        self.created.add(d.number)
        d.tokens += 1
        self.supply += d.amount

    # What the lockbox does

    def deposit(self, amount):
        missing = self.held < self.waiting + self.counted
        if missing and self.rule("no-deposit"):
            return
        self.held += amount
        self.waiting += amount
        self.deposits.append(Deposit(len(self.deposits), amount))
        self.deposits[-1].late = missing

    def refund(self, d):
        if d.state == "waiting" or (d.state == "counted" and not self.rule("refund-or-count")):
            if self.held < d.amount:
                if self.deep and not d.late:
                    return
                raise Broken("a waiting deposit cannot be paid back")
            if d.state == "waiting":
                self.waiting -= d.amount
            self.held -= d.amount
            d.state, d.refunds = "refunded", d.refunds + 1

    def take(self, q):
        d = q.what
        if d.state == "counted":
            return self.rule("true-again")
        missing = self.held < self.waiting + self.counted
        if d.state != "waiting" or self.now > q.until or (missing and self.rule("nothing-missing")):
            return False
        if (self.counted + d.amount > LIMIT and self.rule("limit")):
            return False
        self.paid_for_others |= missing
        d.state = "counted"
        self.waiting -= d.amount
        self.counted += d.amount
        return True

    def pay(self, q):
        w = q.what
        if (w in self.paid and self.rule("paid-once")) or not q.good or q.amount > self.counted or q.amount > self.held:
            return False
        if self.held - q.amount < self.waiting and self.rule("keep-apart"):
            return False
        self.paid.add(w)
        self.counted -= q.amount
        self.held -= q.amount
        w.payments += 1
        return True

    # What the outside network does with one signed order

    def land(self, q, burnt=False):
        if q.outcome:
            return
        if self.tron:
            if self.now >= q.ends:
                q.outcome = UNVIABLE
                return
        else:
            used = self.used.get(q.sender, 0)
            if used > q.number:
                q.outcome = UNVIABLE
            if used != q.number:
                return
            self.used[q.sender] = used + 1
        worked = not burnt and (self.take(q) if q.kind == "take" else self.pay(q))
        q.outcome = EXECUTED if worked else FAILED

    # What must hold after every step

    def check(self):
        to_create = sum(d.amount for d in self.deposits if d.state == "counted" and not d.tokens)
        owed = sum(w.amount for w in self.withdrawals if not w.payments)
        if self.held + self.destroyed != self.waiting + self.counted:
            raise Broken(f"books: {self.held} held, {self.waiting} waiting, {self.counted} counted")
        if self.counted != self.supply + to_create + owed:
            raise Broken(f"backing: {self.counted} counted, {self.supply} in hands, {to_create} to create, {owed} owed")
        if self.paid_for_others:
            raise Broken("new money was counted to cover an old loss")
        if self.held < self.waiting and not self.deep:
            raise Broken("waiting money was used")
        if self.counted > LIMIT:
            raise Broken("above the limit")
        for d in self.deposits:
            if d.refunds + d.tokens > 1:
                raise Broken("a deposit was used twice")
        for w in self.withdrawals:
            if w.payments > 1:
                raise Broken("a withdrawal was paid twice")

    def step(self):
        r, self.now = self.r, self.now + 1
        a = r.random()
        if a < .12:
            self.deposit(r.randint(1, 60))
        elif a < .16 and self.deposits:
            self.refund(r.choice(self.deposits))
        elif a < .30 and self.deposits:
            d = r.choice(self.deposits)
            if d.state != "counted" or self.rule("ask-again"):
                self.ask("take", d, d.amount, sender=("deposit", d.number) if d.state == "waiting" else None)
        elif a < .42 and self.supply:
            self.withdraw(r.choice((min(5, self.supply), r.randint(1, self.supply))), r.random() < .85)
        elif a < .48 and self.withdrawals and self.rule("send-again"):
            self.send_again(r.choice(self.withdrawals))
        elif a < .51 and self.withdrawals and self.rule("new-address"):
            r.choice(self.withdrawals).good = r.random() < .9
        elif a < .78 and self.requests:
            q = r.choice(self.requests[-30:])
            self.land(q, burnt=r.random() < .1)
            q.answered = q.outcome is not None and (q.answered or r.random() < .75)
        elif a < .79 and self.may_destroy and self.held:
            loss = r.randint(1, self.held if r.random() < .3 else max(1, min(self.held, self.counted - self.destroyed)))
            self.held -= loss
            self.destroyed += loss
            self.deep |= self.held < self.waiting
        elif self.requests and self.deposits:
            q = r.choice(self.requests)
            self.mint(q, q.what if q.kind == "take" and r.random() < .9 else r.choice(self.deposits))

    def end(self):
        """Every honest person now finishes, with nothing but signed answers and new requests."""
        for d in self.deposits:
            if d.state == "waiting":
                self.refund(d)
        self.check()
        if self.waiting and not self.deep:
            raise Broken("a waiting deposit did not come back")
        for _ in range(60):
            late = [d for d in self.deposits if d.state == "counted" and not d.tokens]
            unpaid = [w for w in self.withdrawals if not w.payments]
            if not late and (not unpaid or self.destroyed):
                break
            for d in late:
                q = next((q for q in self.requests if q.kind == "take" and q.what is d and q.outcome == EXECUTED and q.answered), None)
                if q is None and self.rule("ask-again"):
                    q = self.ask("take", d, d.amount)
                    q.number = 0
                    self.land(q)
                    q.answered = self.r.random() < .75
                if q:
                    self.mint(q, d)
            for w in [] if self.destroyed else unpaid:
                if self.rule("new-address"):
                    w.good = True
                if self.rule("send-again"):
                    q = self.send_again(w)
                    q.number = 0
                    self.land(q, burnt=self.r.random() < .1)
            self.check()
        else:
            raise Broken("somebody is stuck")
        if not self.destroyed and self.counted != self.supply:
            raise Broken("what is held does not equal the tokens at the end")

    def play(self, steps=400):
        for _ in range(steps):
            self.step()
            self.check()
        self.end()
        return sum(d.state == "counted" for d in self.deposits), len(self.withdrawals)


def main():
    p = argparse.ArgumentParser()
    p.add_argument("--games", type=int, default=2000)
    p.add_argument("--break-each", action="store_true")
    a = p.parse_args()
    if not a.break_each:
        for tron in (False, True):
            played = [Game(seed, tron, None).play() for seed in range(a.games)]
            print(f"{'tron' if tron else 'ethereum'}: {a.games} games, {sum(x for x, _ in played)} deposits counted, "
                  f"{sum(y for _, y in played)} withdrawals, every rule held")
        return 0
    missed = 0
    for name in RULES:
        for tron in (False, True):
            caught = None
            for seed in range(a.games):
                try:
                    Game(seed, tron, name).play()
                except Broken as e:
                    caught = f"game {seed}: {e}"
                    break
            missed += caught is None
            print(f"{'tron' if tron else 'ethereum':8} without {name:15} {'caught, ' + caught if caught else 'NOT CAUGHT'}")
    return 1 if missed else 0


if __name__ == "__main__":
    raise SystemExit(main())

#!/usr/bin/env python3
"""Random play of the mpc-custody rules against an outside network. Python 3.9 or later, nothing to install.

    python3 model.py                   play both networks with every rule in place
    python3 model.py --break-each      leave out one rule at a time; every one must be caught
    python3 model.py --games 20000     how many games for each network (2000 if not given)
"""
import argparse
import random

EXECUTED, FAILED, UNVIABLE = "executed", "failed", "unviable"

RULES = {
    "ask-again": "a lost answer can be brought back by asking again",
    "created-once": "an answered deposit is remembered, and creates its token once",
    "executed-only": "a deposit creates a token only on the answer executed",
    "one-number": "every attempt at a withdrawal uses the withdrawal's own account number (Ethereum)",
    "next-number": "each withdrawal of a lane takes the lane's next number (Ethereum)",
    "same-number": "finish compares the account number in the answer with the withdrawal's (Ethereum)",
    "no-unviable": "on Ethereum an attempt answered unviable does not return the token",
    "answer-first": "the token returns only on a signed answer",
}


class Broken(Exception):
    """The game reached a state the design forbids."""


class Request:
    def __init__(self, kind, path, number, amount, ends, withdrawal=None):
        self.kind, self.path, self.number, self.amount = kind, path, number, amount
        self.ends, self.withdrawal = ends, withdrawal
        self.outcome, self.answered = None, False


class Withdrawal:
    def __init__(self, lane, number, amount):
        self.lane, self.number, self.amount = lane, number, amount
        self.attempts, self.payments = [], 0
        self.state = "open"  # then "paid" or "returned"


class Game:
    def __init__(self, seed, tron, left_out):
        self.r = random.Random(seed)
        self.seed, self.tron, self.left_out = seed, tron, left_out
        self.now = 0
        self.main = 0                 # outside tokens at the main address
        self.at_deposit = {}          # outside tokens at each deposit address
        self.used_numbers = {}        # the outside network's next number for each address
        self.requests, self.withdrawals = [], []
        self.lane_next = {}
        self.created = set()
        self.supply = 0               # tokens in people's hands on Midnight

    def rule(self, name):
        return name != self.left_out

    # What the contracts do

    def ask(self, kind, path, number, amount, withdrawal=None):
        q = Request(kind, path, number, amount, self.now + self.r.randint(1, 20), withdrawal)
        self.requests.append(q)
        return q

    def withdraw(self, lane, amount):
        self.supply -= amount
        number = self.lane_next.get(lane, 0)
        if self.rule("next-number") or self.r.random() < 0.5:
            self.lane_next[lane] = number + 1
        w = Withdrawal(lane, number, amount)
        self.withdrawals.append(w)
        w.attempts.append(self.ask("pay", lane, number, amount, w))

    def send_again(self, w):
        if self.tron:
            return
        number = w.number if self.rule("one-number") else self.used_numbers.get(w.lane, 0)
        w.attempts.append(self.ask("pay", w.lane, number, w.amount, w))

    def mint(self, q):
        if not q.answered or q.kind != "collect":
            return
        if q.outcome != EXECUTED and self.rule("executed-only"):
            return
        if id(q) in self.created and self.rule("created-once"):
            return
        self.created.add(id(q))
        self.supply += q.amount

    def fits(self, q, w):
        """Whether request q is what the contract rebuilds from the record of withdrawal w."""
        if self.tron:
            return q in w.attempts
        same = q.kind == "pay" and q.path == w.lane and q.amount == w.amount
        return same and (q.number == w.number or not (self.rule("same-number") and self.rule("one-number")))

    def finish(self, q, w):
        if w.state != "open" or not q.answered or not self.fits(q, w):
            return
        if q.outcome == EXECUTED:
            w.state = "paid"
        elif q.outcome == FAILED or self.tron or not self.rule("no-unviable"):
            w.state = "returned"
            self.supply += w.amount

    # What the outside network does

    def land(self, q, fail=False):
        if q.outcome:
            return
        if self.tron:
            if self.now >= q.ends:
                q.outcome = UNVIABLE
                return
        else:
            used = self.used_numbers.get(q.path, 0)
            if used > q.number:
                q.outcome = UNVIABLE
            if used != q.number:
                return
            self.used_numbers[q.path] = q.number + 1
        source = self.main if q.kind == "pay" else self.at_deposit.get(q.path, 0)
        if fail or source < q.amount:
            if q.kind == "pay" and not fail:
                raise Broken("the main address cannot pay")
            q.outcome = FAILED
            return
        q.outcome = EXECUTED
        if q.kind == "pay":
            self.main -= q.amount
            q.withdrawal.payments += 1
        else:
            self.at_deposit[q.path] -= q.amount
            if q.kind == "collect":
                self.main += q.amount

    # What must hold after every step

    def check(self):
        waiting = sum(q.amount for q in self.requests
                      if q.kind == "collect" and q.outcome == EXECUTED and id(q) not in self.created)
        owed = sum(w.amount for w in self.withdrawals if w.state != "returned" and not w.payments)
        if self.main != self.supply + waiting + owed:
            raise Broken(f"backing: {self.main} held, {self.supply} in hands, {waiting} to create, {owed} owed")
        for w in self.withdrawals:
            if w.payments > 1:
                raise Broken("a withdrawal was paid twice")
            if w.payments and w.state == "returned":
                raise Broken("a withdrawal was paid and returned")
            if w.state == "paid" and not w.payments:
                raise Broken("a withdrawal was closed and never paid")

    def step(self):
        r, self.now = self.r, self.now + 1
        a = r.random()
        deposit = ("deposit", r.randint(0, 3))
        near = self.used_numbers.get(deposit, 0) + r.randint(0, 2)
        if a < .12:
            self.at_deposit[deposit] = self.at_deposit.get(deposit, 0) + r.randint(1, 50)
        elif a < .32:
            self.ask("collect", deposit, near, r.randint(1, 60))
        elif a < .36:
            self.ask("send out", deposit, near, r.randint(1, 60))
        elif a < .50:
            if self.supply:
                self.withdraw(("lane", r.randint(0, 2)), min(self.supply, r.choice((5, 5, 5, r.randint(1, self.supply)))))
        elif a < .56 and self.requests:
            q = r.choice(self.requests)
            q.answered = q.outcome is not None and (q.answered or self.rule("ask-again"))
        elif a < .60 and self.withdrawals:
            w = r.choice(self.withdrawals)
            if w.state == "open":
                self.send_again(w)
        elif a < .80 and self.requests:
            q = r.choice(self.requests)
            self.land(q, fail=r.random() < .15)
            q.answered = q.outcome is not None and (q.answered or r.random() < .75)
        elif self.requests:
            q = r.choice(self.requests)
            self.mint(q)
            for w in self.withdrawals:
                if w.state == "open" and self.fits(q, w):
                    self.finish(q, w)
                    break
            if not self.rule("answer-first") and self.withdrawals:
                w = r.choice(self.withdrawals)
                if w.state == "open":
                    w.state = "returned"
                    self.supply += w.amount

    def end(self):
        """Every honest person now finishes, from signed answers alone."""
        def answer(q):
            if self.rule("ask-again"):
                q.answered = q.outcome is not None
            return q.answered
        for _ in range(4000):
            self.now += 25
            pending = [w for w in self.withdrawals if w.state == "open" and not w.payments]
            late = [q for q in self.requests if q.kind == "collect" and q.outcome == EXECUTED and id(q) not in self.created]
            if not pending and not late:
                break
            for w in sorted(pending, key=lambda x: x.number):
                over = [q for q in w.attempts if q.outcome == FAILED or self.tron and q.outcome == UNVIABLE]
                if over:
                    if answer(over[0]):
                        self.finish(over[0], w)
                else:
                    self.land(w.attempts[-1])
            for q in late:
                if answer(q):
                    self.mint(q)
            self.check()
        else:
            raise Broken("somebody is stuck")
        for path, amount in self.at_deposit.items():
            if amount:
                q = self.ask("collect", path, self.used_numbers.get(path, 0), amount)
                self.land(q)
                q.answered = True
                self.mint(q)
        self.check()
        if self.main != self.supply:
            raise Broken("the backing does not equal the tokens at the end")

    def play(self, steps=400):
        for _ in range(steps):
            self.step()
            self.check()
        self.end()
        return len(self.withdrawals)


def main():
    p = argparse.ArgumentParser()
    p.add_argument("--games", type=int, default=2000)
    p.add_argument("--break-each", action="store_true")
    a = p.parse_args()
    if not a.break_each:
        for tron in (False, True):
            total = sum(Game(seed, tron, None).play() for seed in range(a.games))
            print(f"{'tron' if tron else 'ethereum'}: {a.games} games, {total} withdrawals, every rule held")
        return 0
    missed = 0
    for name, what in RULES.items():
        for tron in ((False,) if "Ethereum" in what else (False, True)):
            caught = None
            for seed in range(a.games):
                try:
                    Game(seed, tron, name).play()
                except Broken as e:
                    caught = f"game {seed}: {e}"
                    break
            missed += caught is None
            print(f"{'tron' if tron else 'ethereum':8} without {name:14} {'caught, ' + caught if caught else 'NOT CAUGHT'}")
    return 1 if missed else 0


if __name__ == "__main__":
    raise SystemExit(main())

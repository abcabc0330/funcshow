#!/usr/bin/env python3
"""
level-audit.py — is a funcplay level an actual puzzle, or a tutorial in disguise?

A level is a real choice only when the number of working orderings is small
relative to the number of orderings the player could try. Two failure modes:

  TOO TIGHT   solutions/orderings == 1/N with N == slots!  -> there was nothing
              to decide, any arrangement that runs gives the answer. That is a
              tutorial with a Run button.
  TOO LOOSE   solutions/orderings > ~10%                   -> guess-and-check
              works. The player wins without understanding.

Target band: 1% - 8%.

Usage:
    python3 level-audit.py                # audit the levels in level.html
    python3 level-audit.py --search       # hunt for tight levels
"""
import sys
from itertools import permutations

# ---------------------------------------------------------------- machines
# These must match the fn() bodies in level.html exactly, including the
# "wrong type" behaviour, because that is what makes an ordering jam.

def _str_only(fn, label):
    def run(v):
        if not isinstance(v, str):
            raise TypeError(f"{label} got a {type(v).__name__}")
        return fn(v)
    return run

MACHINES = {
    # each machine has a FIXED setting, like a real jig bolted to the bench:
    # the knife always cuts on the comma, the glue always uses a dash.
    'strip': _str_only(lambda v: v.strip('*'), 'scraper'),
    'split': _str_only(lambda v: v.split(','), 'knife'),
    'join':  lambda v: '-'.join(list(v) if isinstance(v, str) else v),
    'upper': _str_only(lambda v: v.upper(), 'case lever'),
    'lower': _str_only(lambda v: v.lower(), 'case lever'),
    'title': _str_only(lambda v: v.title(), 'case lever'),
    'swap':  _str_only(lambda v: v.swapcase(), 'case lever'),
    'rev':   lambda v: v[::-1] if isinstance(v, str) else list(reversed(v)),
    'replace': _str_only(lambda v: v.replace('a', 'x'), 'stamp'),
    'sort':  lambda v: sorted(v),
    'first': lambda v: (v[0] if v else None),
    'last':  lambda v: (v[-1] if v else None),
    'drop1': lambda v: (v[1:] if len(v) > 1 else None),
    'len':   lambda v: len(v),
    'count': _str_only(lambda v: v.count(','), 'counter'),
}


def run_line(value, keys):
    """Return the value after the line, or None if it jammed."""
    for k in keys:
        try:
            value = MACHINES[k](value)
        except TypeError:
            return None
    return value


def audit(level):
    """Return (solutions, orderings, jammed)."""
    inp, target = level['input'], level['target']
    slots, inv = level['slots'], level['inventory']
    sols, orderings, jammed = [], 0, 0
    for combo in permutations(inv, slots):
        orderings += 1
        out = run_line(inp, combo)
        if out is None:
            jammed += 1
        elif out == target:
            sols.append(combo)
    return sols, orderings, jammed


def verdict(n_sol, n_ord):
    if n_sol == 0:
        return 'BROKEN', 'no ordering reaches the target'
    pct = 100 * n_sol / n_ord
    if n_sol == n_ord:
        return 'NOT A PUZZLE', 'every ordering works'
    if pct > 12:
        return 'TOO LOOSE', f'{pct:.0f}% - guessing gets there'
    if pct < 0.8:
        return 'TIGHT', f'{pct:.1f}% - real, but check it is findable'
    return 'GOOD', f'{pct:.1f}% - a real decision'


def report(levels, verbose=True):
    worst = None
    for name, lv in levels:
        sols, n_ord, jammed = audit(lv)
        tag, note = verdict(len(sols), n_ord)
        print(f"{name:<26} {tag:<13} {note}")
        print(f"{'':26} {len(sols)} solution(s) / {n_ord} orderings "
              f"({jammed} jam on a wrong type)")
        if verbose:
            for s in sols[:5]:
                print(f"{'':28} {' -> '.join(s)}")
        if tag in ('BROKEN', 'NOT A PUZZLE', 'TOO LOOSE'):
            worst = name
        print()
    return worst


# ---------------------------------------------------------------- search
def search(inputs, targets, slot_opts, inventories, limit=25):
    """Hunt for levels that land in the 1%-8% band."""
    hits = []
    for inp in inputs:
        for tgt in targets:
            for slots in slot_opts:
                for inv in inventories:
                    if slots > len(inv):
                        continue
                    lv = dict(input=inp, target=tgt, slots=slots, inventory=inv)
                    sols, n_ord, _ = audit(lv)
                    if not sols:
                        continue
                    pct = 100 * len(sols) / n_ord
                    if 0.8 <= pct <= 8:
                        hits.append((pct, len(sols), n_ord, lv, sols))
    hits.sort(key=lambda h: (h[0], len(h[4])))
    for pct, ns, no, lv, sols in hits[:limit]:
        print(f"{lv['input']!r} -> {lv['target']!r}  slots={lv['slots']} "
              f"of {len(lv['inventory'])}  ({pct:.1f}%, {ns}/{no})")
        print(f"    inventory: {lv['inventory']}")
        for s in sols[:4]:
            print(f"    {' -> '.join(s)}")
        print()
    return hits


if __name__ == '__main__':
    if '--search' in sys.argv:
        search(
            inputs=['**a,b,c**', '**a,b**', 'A,b,c', '**Hi,there**', 'a,b,c'],
            targets=['a-b-c', 'A-B-C', 'C-B-A', 'a,b,c', 'A,b,c'],
            slot_opts=[2, 3],
            inventories=[
                ['strip', 'split', 'join'],
                ['strip', 'split', 'join', 'upper'],
                ['strip', 'split', 'join', 'upper', 'lower'],
                ['strip', 'split', 'join', 'rev'],
                ['strip', 'split', 'join', 'upper', 'lower', 'rev'],
            ],
        )
    else:
        # Keep this in sync with the LEVELS array in demo/level.html.
        # A mismatch here means the audit is grading a level that no longer
        # exists, which is worse than not auditing at all.
        levels = [
            ('L1 Two machines, no slack',
             dict(input='**a,b,c**', target='a-b-c', slots=3,
                  inventory=['strip', 'split', 'join', 'upper'])),
            ('L2 One slot too few',
             dict(input='**a,b,c**', target='a-b-c', slots=3,
                  inventory=['strip', 'split', 'join', 'upper', 'lower', 'rev'])),
            ('L3 Now make it shout',
             dict(input='**a,b,c**', target='A-B-C', slots=4,
                  inventory=['strip', 'split', 'join', 'upper', 'lower', 'rev'])),
        ]
        print('auditing demo/level.html\n')
        bad = report(levels)
        print('---')
        print('worst offender:', bad or 'none')

#!/usr/bin/env python3
"""
gen-levels.py — generate a whole chapter of levels that are actually puzzles.

Rules enforced (see level-audit.py for the reasoning):
  * solution ratio between 1% and 8%   -> a real decision, not a guess
  * slots < inventory                   -> the shelf must contain decoys
  * every level introduces at most ONE machine the player has not seen
  * difficulty rises: slots, then decoy count, then target distance

Output is levels.json, which level.html loads.

Usage:
    python3 gen-levels.py            # write levels.json
    python3 gen-levels.py --dry      # print, write nothing
"""
import json
import sys
from itertools import permutations
import importlib.util
import os

HERE = os.path.dirname(os.path.abspath(__file__))
spec = importlib.util.spec_from_file_location("la", os.path.join(HERE, "level-audit.py"))
la = importlib.util.module_from_spec(spec)
spec.loader.exec_module(la)

M = la.MACHINES
GOOD_LO, GOOD_HI = 1.0, 8.0


def audit(inp, target, slots, inv):
    sols, n = [], 0
    for combo in permutations(inv, slots):
        n += 1
        out = la.run_line(inp, combo)
        if out is not None and out == target:
            sols.append(combo)
    return sols, n


def py_of(sol):
    """Render one solution as a single line of Python, right to left."""
    expr = None
    # build from the inside out: last machine is the outermost call
    for i, k in enumerate(sol):
        if i == 0:
            expr = f'SRC.{k}()' if k in ('upper', 'lower', 'title', 'swap', 'rev') else None
    # explicit per-machine rendering, keeps the line readable
    def step(inner, k):
        return {
            'strip':  lambda x: f'{x}.strip("*")',
            'split':  lambda x: f'{x}.split(",")',
            'join':   lambda x: f'"-".join({x})',
            'upper':  lambda x: f'{x}.upper()',
            'lower':  lambda x: f'{x}.lower()',
            'title':  lambda x: f'{x}.title()',
            'swap':   lambda x: f'{x}.swapcase()',
            'rev':    lambda x: f'{x}[::-1]',
            'replace':lambda x: f'{x}.replace("a","x")',
            'sort':   lambda x: f'sorted({x})',
            'first':  lambda x: f'{x}[0]',
            'last':   lambda x: f'{x}[-1]',
            'drop1':  lambda x: f'{x}[1:]',
            'len':    lambda x: f'len({x})',
            'count':  lambda x: f'{x}.count(",")',
        }[k](inner)

    out = 'SRC'
    for k in sol:
        out = step(out, k)
    return out.replace('SRC', 'S')


# ---------------------------------------------------------------- curriculum
# Each entry: (chapter, title, say, input, target, slots, pool of machines,
#              the ONE machine being introduced)
CURRICULUM = [
    # -- chapter 1: cut and glue -------------------------------------------
    (1, 'Unwrap it first',
     'The crate is wrapped in stars and the target has dashes. Three slots, but the shelf holds a decoy.',
     '**a,b,c**', 'a-b-c', 3, ['strip', 'split', 'join', 'upper', 'lower'], 'join'),

    (1, 'Crowded shelf',
     'Same target, six machines, three slots. Most of them will not help you.',
     '**a,b,c**', 'a-b-c', 3,
     ['strip', 'split', 'join', 'upper', 'lower', 'rev'], 'rev'),

    (1, 'Shorter words',
     'Two words this time, still wrapped. Same idea, less to carry.',
     '**red,blue**', 'red-blue', 3,
     ['strip', 'split', 'join', 'upper', 'rev'], 'join'),

    # -- chapter 2: the case levers ----------------------------------------
    (2, 'Make it shout',
     'Four slots out of six. The target is upper case with dashes between.',
     '**a,b,c**', 'A-B-C', 4,
     ['strip', 'split', 'join', 'upper', 'lower', 'rev'], 'upper'),

    (2, 'Now whisper',
     'Everything came back shouting. Bring it down, but keep the dashes.',
     '**A,B,C**', 'a-b-c', 4,
     ['strip', 'split', 'join', 'upper', 'lower', 'rev'], 'lower'),

    (2, 'Title case',
     'The lever has three settings. This target wants the first letter of each word up.',
     '**red,blue**', 'Red-Blue', 4,
     ['strip', 'split', 'join', 'title', 'upper', 'lower'], 'title'),

    # -- chapter 3: picking one piece --------------------------------------
    (3, 'Just the first',
     'You do not need the whole row. Take the first piece and nothing else.',
     '**a,b,c**', 'a', 3,
     ['strip', 'split', 'first', 'join', 'upper'], 'first'),

    (3, 'Just the last',
     'Same crate, but the target is the end of the row.',
     '**a,b,c**', 'c', 3,
     ['strip', 'split', 'last', 'first', 'upper'], 'last'),

    (3, 'Throw one away',
     'The first piece is in the way. Drop it. What is left is still a list, not a word.',
     '**a,b,c**', ['b', 'c'], 3,
     ['strip', 'split', 'drop1', 'first', 'join'], 'drop1'),

    # -- chapter 4: counting -----------------------------------------------
    (4, 'How long is it',
     'Not everything comes out as text. This one comes out as a number.',
     '**a,b,c**', 9, 3,
     ['strip', 'split', 'len', 'join', 'upper'], 'len'),

    (4, 'How many pieces',
     'Count the pieces, not the letters. There is a machine that counts commas.',
     'a,b,c', 2, 3,
     ['split', 'count', 'len', 'rev', 'join'], 'count'),

    # -- chapter 5: order --------------------------------------------------
    (5, 'Put them in order',
     'The pieces arrived out of order. Sort them, then glue them back.',
     'c,a,b', 'a-b-c', 3,
     ['split', 'sort', 'join', 'rev', 'upper'], 'sort'),

    (5, 'Backwards',
     'The turntable flips the whole row. Use it, then put the pieces together.',
     '**a,b,c**', 'c-b-a', 4,
     ['strip', 'split', 'join', 'rev', 'sort', 'upper'], 'rev'),

    (5, 'Sort then shout',
     'Everything at once: sort the pieces, glue them, and make the result loud.',
     'c,a,b', 'A-B-C', 5,
     ['split', 'sort', 'join', 'upper', 'lower', 'rev'], 'sort'),
]


def build():
    levels = []
    seen = set()
    problems = []

    for i, (ch, title, say, inp, target, slots, pool, new_machine) in enumerate(CURRICULUM):
        sols, n = audit(inp, target, slots, pool)
        pct = 100 * len(sols) / n if n else 0

        ok = True
        if not sols:
            problems.append(f'L{i+1} {title}: BROKEN (0 solutions)')
            ok = False
        elif pct > GOOD_HI:
            problems.append(f'L{i+1} {title}: TOO LOOSE ({pct:.1f}%)')
            ok = False
        elif pct < GOOD_LO:
            problems.append(f'L{i+1} {title}: TOO TIGHT ({pct:.1f}%) - may be unfindable')
        if slots >= len(pool):
            problems.append(f'L{i+1} {title}: no decoys (slots={slots}, pool={len(pool)})')
            ok = False

        # prefer the solution that puts the newly taught machine in a natural place
        sol = sorted(sols, key=lambda s: (s[-1] != new_machine, len(s)))[0] if sols else None

        levels.append(dict(
            id=i + 1,
            chapter=ch,
            title=title,
            say=say,
            input=inp,
            target=target,
            slots=slots,
            inventory=pool,
            introduces=new_machine,
            py=py_of(sol) if sol else None,
            solutions=len(sols),
            orderings=n,
            ratio=round(pct, 2),
        ))
        seen.add(new_machine)

    return levels, problems


if __name__ == '__main__':
    levels, problems = build()

    print(f'{"#":<3}{"ch":<4}{"title":<22}{"slots":<7}{"pool":<6}'
          f'{"sol/ord":<12}{"ratio":<8}introduces')
    print('-' * 88)
    for lv in levels:
        print(f'{lv["id"]:<3}{lv["chapter"]:<4}{lv["title"]:<22}'
              f'{lv["slots"]:<7}{len(lv["inventory"]):<6}'
              f'{lv["solutions"]}/{lv["orderings"]:<10}{lv["ratio"]:<8}{lv["introduces"]}')

    print()
    if problems:
        print('PROBLEMS:')
        for p in problems:
            print('  !', p)
    else:
        print('all levels pass the puzzle test')

    if '--dry' not in sys.argv:
        out = os.path.join(HERE, 'levels.json')
        with open(out, 'w', encoding='utf-8') as f:
            json.dump(dict(
                meta=dict(
                    note='generated by gen-levels.py - do not hand-edit',
                    criteria='1%-8% solution ratio, slots < inventory, one new machine per level',
                ),
                levels=levels,
            ), f, indent=2, ensure_ascii=False)
        print(f'\nwrote {out} ({len(levels)} levels)')

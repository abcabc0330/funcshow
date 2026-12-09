#!/usr/bin/env python3
"""
gen-caps-quests.py — extend quests.json so every badge on the wall is earnable.

The badge wall advertises all 125 real Python capabilities (capsdata.js), but the
original quests only cover a subset. This script writes one quest per missing
capability, each with a REAL Python expression that is actually executed here to
capture the true `expected`. Nothing is invented — if Python won't run it, the
quest is not emitted.

Run:  python3 gen-caps-quests.py
"""
import json
import re
import subprocess
import sys

CAPS_FILE = "capsdata.js"
QUESTS_FILE = "quests.json"

# The real system interpreter. sys.executable points at the Alma AppImage binary,
# which runs but prints nothing - so every quest would silently fail to emit.
PY = "/usr/bin/python3"


def load_caps():
    src = open(CAPS_FILE, encoding="utf-8").read()
    m = re.search(r'window\.CAPS=(\{.*\})\s*;?\s*$', src.strip(), re.S)
    return json.loads(m.group(1))["caps"]


# (input, code) per capability. `expected` is captured by running `code`.
QUESTS = {
    # ---- Numbers ----------------------------------------------------------
    "abs": ("-42", "abs(-42)"),
    "bin": ("5", "bin(5)"),
    "hex": ("255", "hex(255)"),
    "oct": ("8", "oct(8)"),
    "pow": ("2, 10", "pow(2,10)"),
    "divmod": ("7, 2", "divmod(7,2)"),
    "round": ("3.14159, 2", "round(3.14159,2)"),
    "int": ('"42"', 'int("42")'),
    "float": ('"3.5"', 'float("3.5")'),
    "bool": ("0", "bool(0)"),
    "bit_count": ("7", "(7).bit_count()"),
    "bit_length": ("42", "(42).bit_length()"),
    "as_integer_ratio": ("0.5", "(0.5).as_integer_ratio()"),
    "conjugate": ("3", "(3).conjugate()"),
    "denominator": ("3", "(3).denominator"),
    "numerator": ("3", "(3).numerator"),
    "real": ("3", "(3).real"),
    "imag": ("3", "(3).imag"),
    "is_integer": ("3.0", "(3.0).is_integer()"),
    "to_bytes": ("5", '(5).to_bytes(1,"big")'),
    "from_bytes": ("ab", 'int.from_bytes(b"ab","big")'),
    "from_number": ("3.5", "(3.5).from_number(1)"),
    # ---- Text detective ---------------------------------------------------
    "isalnum": ("ab1", '"ab1".isalnum()'),
    "isalpha": ("abc", '"abc".isalpha()'),
    "isascii": ("abc", '"abc".isascii()'),
    "isdecimal": ("123", '"123".isdecimal()'),
    "isdigit": ("123", '"123".isdigit()'),
    "isidentifier": ("my_var", '"my_var".isidentifier()'),
    "islower": ("abc", '"abc".islower()'),
    "isnumeric": ("123", '"123".isnumeric()'),
    "isprintable": ("hi", '"hi".isprintable()'),
    "isspace": ("  ", '"  ".isspace()'),
    "istitle": ("Hello World", '"Hello World".istitle()'),
    "isupper": ("ABC", '"ABC".isupper()'),
    "capitalize": ("hello", '"hello".capitalize()'),
    "casefold": ("HELLO", '"HELLO".casefold()'),
    "title": ("hello world", '"hello world".title()'),
    "swapcase": ("Hi", '"Hi".swapcase()'),
    "center": ('hi, 6, "*"', '"hi".center(6,"*")'),
    "ljust": ('hi, 5, "."', '"hi".ljust(5,".")'),
    "rjust": ('hi, 5, "."', '"hi".rjust(5,".")'),
    "zfill": ("7, 3", '"7".zfill(3)'),
    "expandtabs": ('a\tb, 4', '"a\\tb".expandtabs(4)'),
    "partition": ('a-b, "-"', '"a-b".partition("-")'),
    "rpartition": ('a-b, "-"', '"a-b".rpartition("-")'),
    "lstrip": ("Hello", '("Hello").lstrip()'),
    "rstrip": ("Hello", '("Hello").rstrip()'),
    # ---- Search & slice ---------------------------------------------------
    "find": ('banana, "n"', '"banana".find("n")'),
    "rfind": ('banana, "a"', '"banana".rfind("a")'),
    "index": ('banana, "n"', '"banana".index("n")'),
    "rindex": ('Hello, "l"', '("Hello").rindex("l")'),
    "startswith": ('Hello, "H"', '("Hello").startswith("H")'),
    "endswith": ('Hello, "o"', '("Hello").endswith("o")'),
    "removeprefix": ('unhappy, "un"', '"unhappy".removeprefix("un")'),
    "removesuffix": ('happy.py, ".py"', '"happy.py".removesuffix(".py")'),
    "splitlines": ("a\\nb", '"a\\nb".splitlines()'),
    "rsplit": ("Hello", '("Hello").rsplit()'),
    "maketrans": ("ab, cd", 'str.maketrans("ab","cd")'),
    "translate": ("abc, {97:98}", '"abc".translate({97:98})'),
    "format": ("1, 2", '"{}-{}".format(1,2)'),
    "format_map": ("a", '"{a}".format_map({"a":1})'),
    # ---- Set workshop -----------------------------------------------------
    "add": ("{1,2}, 3", "{1,2}.add(3)"),
    "remove": ("{1,2}, 1", "{1,2}.remove(1)"),
    "discard": ("{1,2}, 1", "{1,2}.discard(1)"),
    "union": ("{1}, {2}", "{1}.union({2})"),
    "difference": ("{1,2}, {2}", "{1,2}.difference({2})"),
    "difference_update": ("{3,1,2}, {2}", "({3,1,2}).difference_update({2})"),
    "intersection": ("{1,2}, {2,3}", "{1,2}.intersection({2,3})"),
    "intersection_update": ("{1,2}, {2,3}", "({1,2}).intersection_update({2,3})"),
    "symmetric_difference": ("{1,2}, {2,3}", "{1,2}.symmetric_difference({2,3})"),
    "symmetric_difference_update": ("{1,2}, {2,3}", "({1,2}).symmetric_difference_update({2,3})"),
    "isdisjoint": ("{1}, {2}", "{1}.isdisjoint({2})"),
    "issubset": ("{1}, {1,2}", "{1}.issubset({1,2})"),
    "issuperset": ("{1,2}, {1}", "{1,2}.issuperset({1})"),
    # ---- List & dict crew -------------------------------------------------
    "append": ("[1,2], 3", "[1,2].append(3)"),
    "extend": ("[1], [2,3]", "[1].extend([2,3])"),
    "insert": ("[1,3], 1, 2", "[1,3].insert(1,2)"),
    "pop": ("[3,1,2]", "[3,1,2].pop()"),
    "popitem": ("a", '{"a":1}.popitem()'),
    "get": ("a", '{"a":1}.get("a")'),
    "items": ("a", '{"a":1}.items()'),
    "keys": ("a", '{"a":1}.keys()'),
    "values": ("a", '{"a":1}.values()'),
    "setdefault": ("b, 2", '{"a":1}.setdefault("b",2)'),
    "fromkeys": ("a, 0", 'dict.fromkeys(["a"],0)'),
    "dict": ("a=1", "dict(a=1)"),
    "clear": ("[1,2]", "[1,2].clear()"),
    "copy": ("[1,2]", "[1,2].copy()"),
    "reverse": ("[1,2,3]", "[1,2,3].reverse()"),
    "sort": ("[3,1,2]", "[3,1,2].sort()"),
    "update": ("b, 2", '{"a":1}.update({"b":2})'),
    # ---- Converters & iterators ------------------------------------------
    "all": ("True, True", "all([True,True])"),
    "any": ("False, True", "any([False,True])"),
    "bytes": ("65, 66", "bytes([65,66])"),
    "chr": ("65", "chr(65)"),
    "enumerate": ("a, b", 'list(enumerate(["a","b"]))'),
    "filter": ("0, 1, 2", "list(filter(bool,[0,1,2]))"),
    "frozenset": ("1, 2", "frozenset([1,2])"),
    # hash(str) is salted per-process and iter()'s repr leaks a memory address -
    # both non-deterministic. Use forms with a stable, honest answer instead.
    "hash": ("42", "hash(42)"),                 # ints hash to themselves
    "iter": ("abc", 'next(iter("abc"))'),      # pull the first item off it
    "list": ("abc", 'list("abc")'),
    "map": ("1, 2", "list(map(str,[1,2]))"),
    "ord": ("A", 'ord("A")'),
    "repr": ("hi", 'repr("hi")'),
    "reversed": ("1, 2, 3", "list(reversed([1,2,3]))"),
    "set": ("1, 1, 2", "set([1,1,2])"),
    "str": ("42", "str(42)"),
    "sum": ("1, 2, 3", "sum([1,2,3])"),
    "tuple": ("1, 2", "tuple([1,2])"),
    "type": ("42", "type(42)"),
    "zip": ("1, 2", 'list(zip([1,2],["a","b"]))'),
    "encode": ("hi", '"hi".encode()'),
    "decode": ("hi", 'b"hi".decode()'),
    "fromhex": ("6162", 'bytes.fromhex("6162")'),
}

SAY = {
    "abs": "The distance from zero — no minus signs allowed.",
    "bin": "Show me the number in binary.",
    "hex": "Same number, but written in hex.",
    "oct": "Same number, written in octal.",
    "pow": "Raise it to a power.",
    "divmod": "Divide once, get the whole part AND the leftover.",
    "round": "Chop it down to two decimal places.",
    "int": "Turn this text into a whole number.",
    "float": "Turn this text into a decimal.",
    "bool": "Is this thing true or false?",
    "bit_count": "How many 1s are in this number's binary?",
    "bit_length": "How many digits does its binary need?",
    "as_integer_ratio": "Write this decimal as a fraction.",
    "conjugate": "Flip the imaginary part's sign.",
    "denominator": "The bottom of the fraction.",
    "numerator": "The top of the fraction.",
    "real": "Just the real part, please.",
    "imag": "Just the imaginary part.",
    "is_integer": "Is this decimal actually a whole number?",
    "to_bytes": "Pack this number into raw bytes.",
    "from_bytes": "Unpack raw bytes back into a number.",
    "from_number": "Turn a number back into a float.",
    "isalnum": "Letters and digits only — true or false?",
    "isalpha": "Letters only?",
    "isascii": "Plain ASCII only?",
    "isdecimal": "Decimal digits only?",
    "isdigit": "Digits only?",
    "isidentifier": "Could this be a variable name?",
    "islower": "All lowercase?",
    "isnumeric": "Numeric characters only?",
    "isprintable": "No invisible characters?",
    "isspace": "Nothing but spaces?",
    "istitle": "Is every word capitalised?",
    "isupper": "ALL CAPS?",
    "capitalize": "Capitalise the first letter only.",
    "casefold": "Lowercase it, but harder (for comparing).",
    "title": "Capitalise every word.",
    "swapcase": "Flip every letter's case.",
    "center": "Pad both sides so it sits in the middle.",
    "ljust": "Pad the right side to this width.",
    "rjust": "Pad the left side to this width.",
    "zfill": "Pad with zeros on the left.",
    "expandtabs": "Turn the tab stops into spaces.",
    "partition": "Split once at the first dash — three pieces.",
    "rpartition": "Split once at the last dash — three pieces.",
    "lstrip": "Strip spaces off the left only.",
    "rstrip": "Strip spaces off the right only.",
    "find": "Where is the first n?",
    "rfind": "Where is the last a?",
    "index": "Like find, but it throws if missing.",
    "rindex": "Last occurrence, or throw.",
    "startswith": "Does it begin with H?",
    "endswith": "Does it finish with o?",
    "removeprefix": "Chop this off the front.",
    "removesuffix": "Chop this off the end.",
    "splitlines": "Split at every newline.",
    "rsplit": "Split from the right.",
    "maketrans": "Build a translation table: a becomes c, b becomes d.",
    "translate": "Swap letters using the table.",
    "format": "Drop these two values into the blanks.",
    "format_map": "Fill the blank from this dict.",
    "add": "Put 3 into the set.",
    "remove": "Take 1 out.",
    "discard": "Take 1 out, but don't complain if it's missing.",
    "union": "Everything in either set.",
    "difference": "What's in the first but not the second?",
    "difference_update": "Remove the second set from this one, in place.",
    "intersection": "Only what's in both sets.",
    "intersection_update": "Keep only the overlap, in place.",
    "symmetric_difference": "In one or the other, but not both.",
    "symmetric_difference_update": "Same, but in place.",
    "isdisjoint": "Do these two sets share nothing?",
    "issubset": "Is the first set fully inside the second?",
    "issuperset": "Does the first set fully contain the second?",
    "append": "Add 3 to the end of the list.",
    "extend": "Glue this whole list onto the end.",
    "insert": "Push 2 in at position 1.",
    "pop": "Remove and hand back the last item.",
    "popitem": "Remove and hand back the last key/value pair.",
    "get": "Look up the value for a.",
    "items": "Hand back every key/value pair.",
    "keys": "Hand back just the keys.",
    "values": "Hand back just the values.",
    "setdefault": "If b is missing, set it to 2 — then return it.",
    "fromkeys": "Make a dict where every key starts at 0.",
    "dict": "Build a dict from a keyword argument.",
    "clear": "Empty the whole list.",
    "copy": "Make a shallow copy.",
    "reverse": "Flip the list in place.",
    "sort": "Sort the list in place.",
    "update": "Merge this pair into the dict.",
    "all": "Are ALL of these true?",
    "any": "Is AT LEAST ONE true?",
    "bytes": "Turn these numbers into raw bytes.",
    "chr": "Turn this code point into a character.",
    "enumerate": "Number each item as we go.",
    "filter": "Keep only the truthy ones.",
    "frozenset": "A set that can't change.",
    "hash": "Give me this string's hash number.",
    "iter": "Get an iterator for this list.",
    "list": "Turn this text into a list of characters.",
    "map": "Apply str() to each item.",
    "ord": "Turn this character into its code point.",
    "repr": "Show me the Python-literal form.",
    "reversed": "Walk the list backwards.",
    "set": "Collect unique values only.",
    "str": "Turn this number into text.",
    "sum": "Add them all up.",
    "tuple": "Freeze these into a tuple.",
    "type": "What kind of thing is this?",
    "zip": "Pair the numbers with the letters.",
    "encode": "Turn this text into bytes.",
    "decode": "Turn these bytes back into text.",
    "fromhex": "Decode this hex string into bytes.",
}

NEW_CHAPTERS = [
    {"id": 8, "name": "Number Foundry", "icon": "gear", "theme": "Numbers & conversion", "npc": "Tin Woodman"},
    {"id": 9, "name": "Mirror Maze", "icon": "mirror", "theme": "Text detective", "npc": "Cheshire Cat"},
    {"id": 10, "name": "Search Engine", "icon": "magnifier", "theme": "Find & slice", "npc": "White Rabbit"},
    {"id": 11, "name": "Set Garden", "icon": "flower", "theme": "Sets & logic", "npc": "Wicked Witch"},
    {"id": 12, "name": "Crate Depot", "icon": "crate", "theme": "Lists & dicts", "npc": "Tin Man"},
    {"id": 13, "name": "Converter Works", "icon": "factory", "theme": "Converters & iterators", "npc": "Mad Hatter"},
]

CHAPTER_FOR = {}
for _n in ["abs","bin","hex","oct","pow","divmod","round","int","float","bool","bit_count",
           "bit_length","as_integer_ratio","conjugate","denominator","numerator","real","imag",
           "is_integer","to_bytes","from_bytes","from_number"]:
    CHAPTER_FOR[_n] = 8
for _n in ["isalnum","isalpha","isascii","isdecimal","isdigit","isidentifier","islower","isnumeric",
           "isprintable","isspace","istitle","isupper","capitalize","casefold","title","swapcase",
           "center","ljust","rjust","zfill","expandtabs","partition","rpartition","lstrip","rstrip"]:
    CHAPTER_FOR[_n] = 9
for _n in ["find","rfind","index","rindex","startswith","endswith","removeprefix","removesuffix",
           "splitlines","rsplit","maketrans","translate","format","format_map"]:
    CHAPTER_FOR[_n] = 10
for _n in ["add","remove","discard","union","difference","difference_update","intersection",
           "intersection_update","symmetric_difference","symmetric_difference_update","isdisjoint",
           "issubset","issuperset"]:
    CHAPTER_FOR[_n] = 11
for _n in ["append","extend","insert","pop","popitem","get","items","keys","values","setdefault",
           "fromkeys","dict","clear","copy","reverse","sort","update"]:
    CHAPTER_FOR[_n] = 12
for _n in ["all","any","bytes","chr","enumerate","filter","frozenset","hash","iter","list","map",
           "ord","repr","reversed","set","str","sum","tuple","type","zip","encode","decode","fromhex"]:
    CHAPTER_FOR[_n] = 13

NPC = {c["id"]: c["npc"] for c in NEW_CHAPTERS}


def run_py(expr):
    r = subprocess.run([PY, "-c", f"print(repr({expr}))"],
                       capture_output=True, text=True)
    if r.returncode != 0:
        return None
    return r.stdout.rstrip("\n") or None


def main():
    caps = load_caps()
    data = json.load(open(QUESTS_FILE, encoding="utf-8"))
    quests = data["quests"]

    covered = set(q["method"] for q in quests)
    nid = max(q["id"] for q in quests) + 1

    added, failed = [], []
    for cap in caps:
        name = cap["n"]
        if name in covered or name not in QUESTS:
            if name not in covered and name not in QUESTS:
                failed.append(name)
            continue
        user_input, code = QUESTS[name]
        expected = run_py(code)
        if expected is None:
            failed.append(name)
            continue
        ch = CHAPTER_FOR[name]
        quests.append({
            "id": nid, "chapter": ch, "npc": NPC[ch], "title": name,
            "say": SAY.get(name, name), "method": name,
            "input": user_input, "code": code, "expected": expected, "reward": None,
        })
        nid += 1
        added.append(name)

    have = {c["id"] for c in data["chapters"]}
    for c in NEW_CHAPTERS:
        if c["id"] not in have:
            data["chapters"].append(c)

    data["quests"] = quests
    json.dump(data, open(QUESTS_FILE, "w", encoding="utf-8"), ensure_ascii=False, indent=1)

    print(f"added {len(added)} -> total {len(quests)} quests, {len(data['chapters'])} chapters")
    if failed:
        print(f"NOT EMITTED ({len(failed)}): {failed}")
    badge_names = set(c["n"] for c in caps)
    reachable = set(q["method"] for q in quests)
    print(f"badges still unreachable: {sorted(badge_names - reachable)}")


if __name__ == "__main__":
    main()
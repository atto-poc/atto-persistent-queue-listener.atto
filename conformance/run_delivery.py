"""Portable delivery-v1 conformance oracle and black-box adapter gate."""
import argparse
import hashlib
import json
from pathlib import Path
import sqlite3
import subprocess
import tempfile

MAX = (1 << 63) - 1
FIXTURE = Path(__file__).with_name("delivery-v1.json")
SCHEMA = """CREATE TABLE IF NOT EXISTS inbox(id TEXT PRIMARY KEY, payload TEXT NOT NULL,
 epoch INTEGER NOT NULL DEFAULT 0, done INTEGER NOT NULL DEFAULT 0,
 deadline INTEGER NOT NULL DEFAULT 0);
 CREATE TABLE IF NOT EXISTS clock(singleton INTEGER PRIMARY KEY CHECK(singleton=1), tick INTEGER NOT NULL);
 INSERT OR IGNORE INTO clock VALUES(1,0);"""

def split_trace(trace):
    payloads, commands, expected = {}, [], []
    for step in trace["steps"]:
        if step == ["reopen"]:
            commands.append(step)
            expected.append(None)
            continue
        op, key, *args, answer = step
        commands.append(step[:-1])
        if op == "admit" and answer is True:
            payloads.setdefault(key, args[0])
        if op == "claim" and answer is not None:
            answer = {"epoch": answer, "payload": payloads[key]}
        expected.append(answer)
    return commands, expected

def sqlite_oracle(commands, path):
    def connect():
        db = sqlite3.connect(path, isolation_level=None)
        db.execute("PRAGMA synchronous=FULL")
        db.executescript(SCHEMA)
        return db
    db = connect()
    results = []
    try:
        for op, *a in commands:
            if op == "reopen":
                db.close()
                db = connect()
                results.append(None)
                continue
            key, *args = a
            db.execute("BEGIN IMMEDIATE")
            if op == "admit":
                db.execute("INSERT OR IGNORE INTO inbox(id,payload) VALUES(?,?)", (key,args[0]))
                result = db.execute("SELECT payload FROM inbox WHERE id=?", (key,)).fetchone()[0] == args[0]
            else:
                if op == "claim":
                    now, ttl = args
                    epoch = None
                elif op == "renew":
                    epoch, now, ttl = args
                elif op == "complete":
                    epoch, now = args
                    ttl = None
                else:
                    raise ValueError(op)
                result = None if op == "claim" else False
                valid = 0 <= now <= MAX and (epoch is None or 0 < epoch <= MAX)
                if ttl is not None:
                    valid = valid and 0 < ttl <= MAX - now
                if valid and db.execute("UPDATE clock SET tick=? WHERE singleton=1 AND tick<=?",(now,now)).rowcount:
                    if op == "claim":
                        row = db.execute("UPDATE inbox SET epoch=epoch+1,deadline=? WHERE id=? AND done=0 AND deadline<=? AND epoch<? RETURNING epoch,payload",(now+ttl,key,now,MAX)).fetchone()
                        if row is not None:
                            result = {"epoch": row[0], "payload": row[1]}
                    elif op == "renew":
                        result = db.execute("UPDATE inbox SET deadline=? WHERE id=? AND epoch=? AND done=0 AND deadline>? AND deadline<?",(now+ttl,key,epoch,now,now+ttl)).rowcount == 1
                    else:
                        result = db.execute("UPDATE inbox SET done=1 WHERE id=? AND epoch=? AND done=0 AND deadline>?",(key,epoch,now)).rowcount == 1
            db.commit()
            results.append(result)
    finally:
        db.close()
    return results

def compare(actual, expected):
    # JSON canonical comparison distinguishes booleans from numeric 0/1.
    if not isinstance(actual,list) or len(actual)!=len(expected):
        raise AssertionError("missing or extra operation responses")
    for i,(a,e) in enumerate(zip(actual,expected)):
        if json.dumps(a,sort_keys=True)!=json.dumps(e,sort_keys=True):
            raise AssertionError(f"step {i}: expected {e!r}, got {a!r}")

def main():
    p = argparse.ArgumentParser()
    p.add_argument("--adapter", nargs=argparse.REMAINDER, help="absolute executable/arguments; receives only operations")
    args = p.parse_args()
    data = FIXTURE.read_bytes()
    fixture = json.loads(data)
    count = 0
    for trace in fixture["traces"]:
        commands, expected = split_trace(trace)
        with tempfile.TemporaryDirectory() as work:
            if args.adapter:
                raw = subprocess.run(args.adapter,input=json.dumps({"version":1,"steps":commands}),text=True,capture_output=True,cwd=work,timeout=60,check=True)
                actual = json.loads(raw.stdout)
            else:
                actual = sqlite_oracle(commands, Path(work)/"inbox.db")
            compare(actual,expected)
        count += len(commands)
        print(f"PASS {trace['name']}: {len(commands)} operations")
    # Exercise the oracle's i64 boundary without lossy JSON numbers in JS consumers.
    with tempfile.TemporaryDirectory() as work:
        commands=[["admit","q","x"],["claim","q",MAX,1],["claim","q",MAX-1,1],["complete","q",1,MAX],["reopen"],["claim","q",MAX-1,1]]
        expected=[True,None,{"epoch":1,"payload":"x"},False,None,None]
        compare(sqlite_oracle(commands,Path(work)/"edge.db"),expected)
    # Negative controls: reject missing answers, false == 0, and wrong claim payload.
    controls=[([], [True]), ([0],[False]), ([{"epoch":1,"payload":"y"}],[{"epoch":1,"payload":"x"}])]
    for actual,expected in controls:
        try:
            compare(actual,expected)
        except AssertionError:
            continue
        raise AssertionError("negative control accepted")
    print(json.dumps({"kind":"adapter" if args.adapter else "sqlite-reference","fixture_sha256":hashlib.sha256(data).hexdigest(),"executed_operations":count,"reference_boundary_operations":6,"negative_controls":3}))
if __name__ == "__main__":
    main()

# Delivery-v1 adapter contract

Run `python3 conformance/run_delivery.py` to exercise the SQLite reference.
To test a compiler/runtime adapter, run `python3 conformance/run_delivery.py --adapter /absolute/path/to/executable`.
The harness invokes a fresh adapter process per trace in an empty working directory.
It sends one JSON object on stdin: version 1 and steps stripped of expected outcomes.
The adapter must return exactly one JSON array on stdout, with one response per operation.
Admit, renew and complete return JSON booleans. Claim returns null or {"epoch": integer, "payload": string}. Reopen must close and reopen durable storage and return null.
Never consume the fixture file inside the adapter; implement the operation semantics. A zero-step run is not a parity receipt.
The default Python/SQLite runner is not an Atto compiler. Actual java, rs, llvm, net, cranelift, wasm, js, forge and wasmtime adapters and exact revision receipts are required separately.
The signed-64-bit boundary control is reference-only for now; the portable JSON traces stay within exact IEEE-754 integer range.

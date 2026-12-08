# Atto persistent queue listener

Status: initial PoC scaffold; no Atto executable, broker integration or cloud deployment yet.

A resident listener owns broker connectivity while independent workers scale to zero. The durable delivery contract lives in [atto-proxy-workers](https://github.com/atto-lang/atto-proxy-workers/pull/4).

## Implementation sequence

1. Build a deterministic fake broker, fake clock and fake worker; use a single durable inbox and bounded in-flight reservations.
2. Admit message ID plus payload before acknowledgement; reject conflicting payloads. Use a trusted coordinator clock, expiring leases and strictly increasing fencing epochs. Renewal must extend a live lease only.
3. Persist retry attempts, next eligible time and terminal outcomes. Use capped exponential backoff with jitter, dead-letter transfers and idempotency keys; acknowledge only after durable handoff or completion.
4. Exercise crash/reopen, duplicate delivery, expired renewal, stale completion, concurrent claim and exhaustion. Run the same portable traces across Java, Rust, LLVM, .NET, Cranelift, Wasm, JS, Forge and Wasmtime; report unsupported operations honestly.
5. Add SQS long-poll/visibility handling, Kafka contiguous offset commits and rebalance fencing, RabbitMQ channel-scoped acknowledgement and NATS JetStream durable consumer handling. Do not equate their acknowledgement semantics.
6. Add a fake Lambda invocation endpoint before a real AWS integration. Never treat an asynchronous acceptance response as completed business work. Use a destination-side idempotency ledger or fencing-aware effect sink and least-privilege identity. Do not commit credentials.
7. Measure idle RSS, backlog, lease expiration, p99 dispatch latency, retry and dead-letter rates. Validate bounded concurrency, shutdown drain and restart recovery.

## Qualification

Each backend needs actual execution receipts at its exact revision. Zero-step CI is NOT_EXECUTED. At-least-once delivery is the baseline; exactly-once external effects require a separate transactional or idempotent destination contract.

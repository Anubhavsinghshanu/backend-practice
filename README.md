# backend-practice
Small, tested backend exercises in Node.js, PostgreSQL, and queues.

## Quick start

From the repository root, use Node.js 22 or newer (the suite was tested on Node 24.24.0):

```sh
node --test node/*.test.mjs
node --test node/11-readiness.test.mjs
```

No npm install is needed for the Node exercises. HTTP tests open only loopback
sockets. Queue examples use in-memory fixtures, not Redis or a live queue.

Start with [health](node/01-health.test.mjs) and
[JSON input](node/03-json-input.test.mjs) for HTTP contracts, then try
[conditional writes](node/12-conditional-write.test.mjs),
[job status](node/13-async-job-status.test.mjs) and
[worker shutdown on failure](node/14-worker-drain.test.mjs).

## PostgreSQL exercises

Use a disposable PostgreSQL database. Each file creates temporary tables,
checks its own invariants and rolls back at the end:

```sh
psql -X -d backend_practice -v ON_ERROR_STOP=1 -f postgres/01-tuple-cursor.sql
```

Here `backend_practice` is a disposable database you create first. Try
[tuple pagination](postgres/01-tuple-cursor.sql),
[order and audit rollback](postgres/02-order-audit-transaction.sql)
and [one active reservation](postgres/03-one-active-reservation.sql).
The SQL was validated with PostgreSQL 17.5 in PGlite, not over a PostgreSQL
server connection. These are correctness exercises, not benchmarks.

Exercises and tests use synthetic data. AI assistance is disclosed in the
commit history.

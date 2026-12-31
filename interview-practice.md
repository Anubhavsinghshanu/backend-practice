# Backend interview walkthroughs

The exercises use synthetic fixtures, not production records. Run commands from
the repository root and explain the *invariant* before reading the assertions.

## IT asset checkout

- [Historical asset availability](postgres/49-asset-availability-as-of.sql):
  why the return instant ends an assignment and why null means ongoing.
- [One active reservation](postgres/03-one-active-reservation.sql): where
  a database constraint prevents duplicate checkout; discuss a concurrent
  checkout race separately.
- [Business-day return dates](postgres/48-business-day-return.sql): holiday,
  weekend, calendar coverage and year-boundary handling.
- [Reminder enqueue deduplication](postgres/50-due-reminder-enqueue.sql):
  why idempotent durable admission differs from exactly-once delivery.
- [Asset label lookup](node/65-asset-label-lookup.test.mjs): canonical IDs,
  leading zeros and rejection of ambiguous lookup.
- [Order and audit rollback](postgres/02-order-audit-transaction.sql):
  why a business change and audit event should commit together.

## Helpdesk triage

- [Runbook draft validation](node/63-runbook-draft-validation.test.mjs):
  a suggestion must refer to an allowlisted step and observed evidence;
  invalid output goes to human review.
- [Ticket handoff](node/64-safe-ticket-handoff.test.mjs): avoid exporting
  raw evidence or secrets; limit field values and output size.
- [Incident suggestion](node/66-incident-suggestion-window.test.mjs):
  distinct affected devices, time bounds, same signal and site; correlation
  suggests a review, not confirmed root cause.
- [Incident representative](postgres/52-incident-representative.sql):
  stable tie-break and preaggregation without duplicate evidence counts.
- [Unresolved SLA report](postgres/51-unresolved-sla-report.sql): include
  unassigned tickets and distinguish unknown targets from breaches.

## Synthetic escrow and payment-event walkthrough

Ask: a capture notification arrives twice, an earlier authorization arrives
last, and the buyer was offline. How do the database and the screen converge?

- [Verify exact bytes](node/43-raw-message-signature.test.mjs), then validate a
  [synthetic event envelope](node/67-payment-event-envelope.test.mjs). A valid
  signature alone is not deduplication, ordering, or authorization.
- [Apply delivery and lifecycle rules atomically](postgres/53-payment-event-transition.sql).
  A duplicate ID differs from a distinct late event; save accepted state,
  audit and notification together. A rollback must leave the event retryable.
- [Acknowledge after persistence](node/70-webhook-commit-ack.test.mjs) and
  [replay outbox work](postgres/04-outbox-replay.sql). A lost acknowledgment
  does not prove that the consumer failed.
- [Partition heads](postgres/57-outbox-partition-head.sql): avoid sending a
  later same-transaction message before an unacknowledged one.
- [Authorized refresh](postgres/56-transaction-participant-snapshot.sql)
  and [snapshot races](node/68-authorized-snapshot-refresh.test.mjs): socket
  notifications are hints; on reconnect fetch current state, reauthorize the
  request, and do not apply stale in-flight responses.
- [Refund budget](postgres/54-partial-refund-budget.sql),
  [settlement exceptions](postgres/55-settlement-reconciliation.sql) and
  [exact allocation](node/69-largest-remainder-allocation.test.mjs):
  enforce amount bounds, currency identity and conservation.

These are invented fixtures inspired by an escrow walkthrough, not a payment
provider contract or live payment integration. The transition policy is a
simplified model; real disputes, reversals, refunds and reconciliation need
their own provider-specific states and tests. No external transaction occurs.

## Run and discuss

```sh
node --test node/{63,64,65,66}-*.test.mjs
psql -X -d backend_practice -v ON_ERROR_STOP=1 -f postgres/48-business-day-return.sql
```

Use a disposable local PostgreSQL database for the SQL examples. Each fixture
uses temporary tables and rolls back. The Node tests are pure in-memory cases,
not a hosted model, live helpdesk, Redis, or email integration. In an interview,
explain which concurrency, authorization, external-service and failure-recovery
tests would still be needed before deploying these patterns.

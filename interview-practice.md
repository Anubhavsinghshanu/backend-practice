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

## Synthetic CRM campaign worker

Ask: a marketing job was queued while the recipient opted in. The recipient
withdraws consent before the worker starts, but the queued payload still says
eligible. What happens now, including on redelivery?

- [Behavior segment](postgres/59-behavior-segment.sql) and
  [frozen candidate set](postgres/61-frozen-campaign-audience.sql): keep
  membership reproducible without treating it as continuing authorization.
- [Current consent gate](postgres/58-campaign-consent-gate.sql) and
  [worker suppression](node/71-campaign-consent-worker.test.mjs): fail closed
  without current permission, and never resurrect a suppressed old job.
- [Frequency reservations](postgres/60-frequency-reservation.sql) and
  [local quiet hours](node/74-local-quiet-hours.test.mjs): count pending
  reservations and evaluate the intended recipient's local time.
- [Text-node escaping](node/72-template-text-escaping.test.mjs): allow
  untrusted text only in a known rendering context.
- [Stable experiment buckets](node/73-stable-experiment-buckets.test.mjs)
  and [conversion attribution](postgres/62-conversion-attribution.sql):
  keep assignment consistent; a last-touch report is not causal proof.

The worker tests use a fake sender. A local transaction and rechecking consent
before dispatch do not guarantee revocation after dispatch can stop an
external send; the provider's idempotency and cancellation guarantees matter.
No real contact, campaign, or delivery service is used.

## Rolling schema change and worker deployment

Ask: can we rename a field and upgrade a queue payload without a downtime
window or making old readers and workers fail?

- [Migration history](node/75-migration-checksum-plan.test.mjs): verify applied
  file checksums and refuse gaps before planning the remaining work.
- [Column backfill](postgres/63-resumable-column-backfill.sql) and
  [mixed-version write bridge](postgres/64-dual-column-write-bridge.sql):
  keep old and new readers compatible and preserve recent updates.
- [Constraint staging](postgres/65-staged-constraint-validation.sql) and
  [reference remap](postgres/66-reference-remap-preflight.sql): validate
  legacy data before enforcing the final contract; surface ambiguity.
- [Row parity](postgres/67-shadow-row-parity.sql) and
  [read precedence](node/76-migration-read-compatibility.test.mjs): compare
  actual rows, not totals, and distinguish null from missing backfill.
- [Worker decoding](node/32-job-version.test.mjs) and
  [producer rollout gate](node/77-queue-producer-rollout-gate.test.mjs):
  retain the old format until every expected consumer can handle the new one.
- [Transaction retry boundary](node/78-transaction-retry-boundary.test.mjs):
  replay the entire transaction only for known retriable errors.

The examples are synthetic. Real migrations need lock timeouts, deployment
coordination, a rollback strategy, monitored batch durations and a final
compatibility check before removing an old field. Worker heartbeats alone
do not fence new or restarting old-version workers.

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

# Messaging & Outbox Guide

## Overview

This is a source reference for the shared messaging factories, not a live
connection or delivery report. Start with the [documentation index](README.md)
and [backend entry point](../backend/README.md) for the applicable service.

The actual factory implementations in
[backend/libs/messaging/src/index.ts](../backend/libs/messaging/src/index.ts)
choose the store and publisher independently:

- A supplied database connection string selects `PostgresOutboxStore`.
- A supplied AMQP URL selects `RabbitMqPublisher`.
- An omitted value selects the corresponding in-memory implementation.
- A configured but unreachable service is not silently replaced by an in-memory one.

Environment variable presence therefore identifies configuration, not
reachability or successful publication. Inspect the wiring of the individual
service; do not infer that every service uses the same integration.

## Components

- **OutboxStore** exposes add, pending-record and result operations.
- **InMemoryOutboxStore** retains records only in the current process.
- **PostgresOutboxStore** persists records in its configured PostgreSQL table.
- **InMemoryPublisher** captures messages for local checks; it does not contact a broker.
- **RabbitMqPublisher** publishes using the supplied exchange and routing key.
- **OutboxWorker** polls the selected store and calls the selected publisher.

A recorded publisher call is not by itself proof of consumer processing.
`probeRabbitMq` checks a connection separately; it does not certify an
end-to-end business workflow.

## Schema

Use the [Prisma model](../backend/prisma/schema.prisma),
[reviewed migrations](../backend/prisma/migrations) and the implementation of
`PostgresOutboxStore.ensureTable` in the shared source above. The constructor
defaults to `event_outbox`; the factory also accepts an explicit table name.
Its current columns include quoted `"eventType"`, `"lastError"` and
`"updatedAt"`. The old snake_case SQL copied into this guide did not match
that implementation and has been removed.

The [initial schema sketch](backend-schema-and-events.md) is historical and
must not be run as a current migration. Follow the
[database runbook](backend-database.md) for the selected target.

## Service Integration

The [quote-service wiring](../backend/services/quote-service/src/messaging/outbox.ts)
is a concrete example: it passes `DATABASE_URL` and `RABBITMQ_URL` to the
factories, starts an `OutboxWorker`, and registers shutdown cleanup.
Its `getPublishedMessages()` helper exposes captured messages only when that
service selected an `InMemoryPublisher`. Other service integrations must be
checked in their own source.

## Local RabbitMQ

The existing [backend Compose file](../backend/docker-compose.yml) describes
the local infrastructure and ports. Run its commands from `backend/` with
the intended local configuration; a Compose file is not evidence of a running stack.

Focused readiness checks are defined as `test:messaging-readiness` in
[backend/package.json](../backend/package.json). A prior successful check is
dated evidence; the latest source verification belongs in the
[beta test record](BETA_TEST_GATE.md).

-- MANUAL ONLY. Applied separately before runtime rollout; never run at startup.
BEGIN;
SET LOCAL lock_timeout = '3s';
SET LOCAL statement_timeout = '30s';
CREATE OR REPLACE FUNCTION chapter.telegram_weekdays_valid(days smallint[]) RETURNS boolean LANGUAGE sql IMMUTABLE AS $$
 SELECT cardinality(days) > 0
   AND cardinality(days) = cardinality(ARRAY(SELECT DISTINCT value FROM unnest(days) value))
   AND NOT EXISTS(SELECT 1 FROM unnest(days) value WHERE value < 1 OR value > 7);
$$;
ALTER TABLE chapter.telegram_identities
 ADD COLUMN IF NOT EXISTS display_name text,
 ADD COLUMN IF NOT EXISTS telegram_username text,
 ADD COLUMN IF NOT EXISTS last_seen_at timestamptz,
 ADD COLUMN IF NOT EXISTS last_verified_at timestamptz,
 ADD COLUMN IF NOT EXISTS health_state text NOT NULL DEFAULT 'unknown',
 ADD COLUMN IF NOT EXISTS safe_health_code text;
ALTER TABLE chapter.telegram_identities DROP CONSTRAINT IF EXISTS telegram_identities_health_state_check;
ALTER TABLE chapter.telegram_identities ADD CONSTRAINT telegram_identities_health_state_check CHECK(health_state IN ('unknown','healthy','attention'));
ALTER TABLE chapter.telegram_destinations
 ADD COLUMN IF NOT EXISTS health_state text NOT NULL DEFAULT 'unknown',
 ADD COLUMN IF NOT EXISTS safe_health_code text,
 ADD COLUMN IF NOT EXISTS last_health_check_at timestamptz,
 ADD COLUMN IF NOT EXISTS last_test_at timestamptz,
 ADD COLUMN IF NOT EXISTS last_test_outcome text;
ALTER TABLE chapter.telegram_destinations DROP CONSTRAINT IF EXISTS telegram_destinations_health_state_check;
ALTER TABLE chapter.telegram_destinations ADD CONSTRAINT telegram_destinations_health_state_check CHECK(health_state IN ('unknown','healthy','attention'));
ALTER TABLE chapter.telegram_destinations DROP CONSTRAINT IF EXISTS telegram_destinations_test_outcome_check;
ALTER TABLE chapter.telegram_destinations ADD CONSTRAINT telegram_destinations_test_outcome_check CHECK(last_test_outcome IS NULL OR last_test_outcome IN ('pending','success','failed','unknown'));
ALTER TABLE chapter.telegram_subscriptions
 ADD COLUMN IF NOT EXISTS days_of_week smallint[] NOT NULL DEFAULT ARRAY[1,2,3,4,5,6,7],
 ADD COLUMN IF NOT EXISTS revision bigint NOT NULL DEFAULT 1;
ALTER TABLE chapter.telegram_subscriptions DROP CONSTRAINT IF EXISTS telegram_subscriptions_days_of_week_check;
ALTER TABLE chapter.telegram_subscriptions ADD CONSTRAINT telegram_subscriptions_days_of_week_check CHECK(chapter.telegram_weekdays_valid(days_of_week));
ALTER TABLE chapter.telegram_subscriptions DROP CONSTRAINT IF EXISTS telegram_subscriptions_revision_check;
ALTER TABLE chapter.telegram_subscriptions ADD CONSTRAINT telegram_subscriptions_revision_check CHECK(revision >= 1);
CREATE TABLE IF NOT EXISTS chapter.telegram_audit_events (
 environment text NOT NULL CHECK(environment IN ('dev','prd')), id uuid NOT NULL DEFAULT gen_random_uuid(), owner_id uuid NOT NULL REFERENCES chapter.users(id) ON DELETE CASCADE,
 identity_id uuid, destination_id uuid, book_id uuid REFERENCES chapter.books(id) ON DELETE SET NULL, delivery_id uuid,
 event_type text NOT NULL CHECK(event_type IN ('identity_connected','identity_checked','identity_disconnected','destination_added','destination_checked','destination_paused','destination_resumed','destination_removed','subscription_saved','test_message','bot_command_received','bot_command_rejected','delivery_queued','delivery_sent','delivery_failed','delivery_unknown','delivery_resolved')),
 actor text NOT NULL CHECK(actor IN ('web','telegram','worker','system')),
 outcome text NOT NULL CHECK(outcome IN ('pending','success','failed','unknown','canceled')),
 safe_code text, safe_metadata jsonb NOT NULL DEFAULT '{}'::jsonb CHECK(jsonb_typeof(safe_metadata)='object'), occurred_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(environment,id),
 CONSTRAINT telegram_audit_events_identity_fk FOREIGN KEY(environment,identity_id) REFERENCES chapter.telegram_identities(environment,id) ON DELETE SET NULL,
 CONSTRAINT telegram_audit_events_destination_fk FOREIGN KEY(environment,destination_id) REFERENCES chapter.telegram_destinations(environment,id) ON DELETE SET NULL,
 CONSTRAINT telegram_audit_events_delivery_fk FOREIGN KEY(environment,delivery_id) REFERENCES chapter.telegram_deliveries(environment,id) ON DELETE SET NULL
);
CREATE INDEX IF NOT EXISTS telegram_audit_events_owner_timeline ON chapter.telegram_audit_events(environment,owner_id,occurred_at DESC,id DESC);
CREATE INDEX IF NOT EXISTS telegram_audit_events_destination_timeline ON chapter.telegram_audit_events(environment,destination_id,occurred_at DESC,id DESC) WHERE destination_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS telegram_audit_events_retention ON chapter.telegram_audit_events(environment,occurred_at);
COMMIT;
-- Rollback: leave durable history intact; disable runtime switches rather than dropping columns/tables.

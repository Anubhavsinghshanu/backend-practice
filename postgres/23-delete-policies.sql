-- Run: psql -X -v ON_ERROR_STOP=1 -f postgres/23-delete-policies.sql
-- Owned preferences disappear on deletion, historical records survive,
-- and an outstanding billing obligation prevents deleting the account.
BEGIN;
CREATE TEMP TABLE accounts (id int PRIMARY KEY);
CREATE TEMP TABLE preferences (account_id int PRIMARY KEY REFERENCES accounts ON DELETE CASCADE);
CREATE TEMP TABLE events (id int PRIMARY KEY, account_id int REFERENCES accounts ON DELETE SET NULL);
CREATE TEMP TABLE balances (account_id int PRIMARY KEY REFERENCES accounts ON DELETE RESTRICT);
INSERT INTO accounts VALUES (1),(2);
INSERT INTO preferences VALUES (1),(2);
INSERT INTO events VALUES (10,1),(20,2);
INSERT INTO balances VALUES (1);
DO $$ DECLARE blocked boolean := false;
BEGIN
  BEGIN
    DELETE FROM accounts WHERE id=1;
  EXCEPTION WHEN foreign_key_violation THEN blocked := true;
  END;
  IF NOT blocked OR NOT EXISTS (SELECT FROM preferences WHERE account_id=1)
    OR NOT EXISTS (SELECT FROM events WHERE id=10 AND account_id=1)
  THEN RAISE EXCEPTION 'blocked delete must leave all related rows unchanged'; END IF;
  DELETE FROM accounts WHERE id=2;
  IF EXISTS (SELECT FROM accounts WHERE id=2)
    OR EXISTS (SELECT FROM preferences WHERE account_id=2)
    OR NOT EXISTS (SELECT FROM events WHERE id=20 AND account_id IS NULL)
  THEN RAISE EXCEPTION 'delete policies not applied'; END IF;
END $$;
ROLLBACK;

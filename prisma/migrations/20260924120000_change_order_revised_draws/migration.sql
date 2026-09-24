-- The payment schedule a change produces, retained with the change so the client approves the money and
-- the timing in one act. Nullable: existing changes carry no revision and behave exactly as before.
ALTER TABLE "ChangeOrder" ADD COLUMN "revisedDraws" JSONB;

ALTER TABLE "user" ADD COLUMN "last_active_at" timestamp;--> statement-breakpoint
UPDATE "user" SET "last_active_at" = "s"."last_active" FROM (SELECT "user_id", max("updated_at") AS "last_active" FROM "session" GROUP BY "user_id") AS "s" WHERE "s"."user_id" = "user"."id";--> statement-breakpoint
CREATE INDEX "user_last_active_at_idx" ON "user" USING btree ("last_active_at" DESC NULLS LAST,"id");--> statement-breakpoint
CREATE EXTENSION IF NOT EXISTS pg_trgm;--> statement-breakpoint
CREATE INDEX "user_name_trgm_idx" ON "user" USING gin ("name" gin_trgm_ops);--> statement-breakpoint
CREATE INDEX "user_email_trgm_idx" ON "user" USING gin ("email" gin_trgm_ops);

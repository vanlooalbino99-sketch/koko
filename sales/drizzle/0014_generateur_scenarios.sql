ALTER TABLE "scenarios" ADD COLUMN "generated_via" text;--> statement-breakpoint
ALTER TABLE "scenarios" ADD COLUMN "generation" jsonb;--> statement-breakpoint
UPDATE "scenarios" SET "generated_via" = 'profile' WHERE "generated_for" IS NOT NULL;--> statement-breakpoint
ALTER TABLE "scenarios" ADD CONSTRAINT "scenarios_generated_via_check" CHECK ("scenarios"."generated_via" is null or "scenarios"."generated_via" in ('profile', 'generator'));
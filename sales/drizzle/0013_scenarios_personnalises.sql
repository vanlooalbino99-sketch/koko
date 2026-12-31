ALTER TABLE "scenarios" ADD COLUMN "direction" text DEFAULT 'outbound' NOT NULL;--> statement-breakpoint
ALTER TABLE "scenarios" ADD COLUMN "generated_for" uuid;--> statement-breakpoint
ALTER TABLE "user_profiles" ADD COLUMN "about" text;--> statement-breakpoint
ALTER TABLE "user_profiles" ADD COLUMN "call_direction" text DEFAULT 'outbound' NOT NULL;--> statement-breakpoint
ALTER TABLE "scenarios" ADD CONSTRAINT "scenarios_generated_for_users_id_fk" FOREIGN KEY ("generated_for") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "scenarios_generated_for_idx" ON "scenarios" USING btree ("generated_for");--> statement-breakpoint
ALTER TABLE "scenarios" ADD CONSTRAINT "scenarios_direction_check" CHECK ("scenarios"."direction" in ('outbound', 'inbound'));--> statement-breakpoint
ALTER TABLE "user_profiles" ADD CONSTRAINT "user_profiles_direction_check" CHECK ("user_profiles"."call_direction" in ('outbound', 'inbound', 'both'));
ALTER TABLE "simulations" ADD COLUMN "recording_path" text;--> statement-breakpoint
ALTER TABLE "simulations" ADD COLUMN "recording_attempts" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "simulations" ADD COLUMN "recording_tried_at" timestamp with time zone;
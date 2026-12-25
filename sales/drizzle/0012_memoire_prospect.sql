ALTER TABLE "simulations" ADD COLUMN "recalled_calls" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "simulations" ADD COLUMN "fresh_start" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "simulations" ADD CONSTRAINT "simulations_recalled_check" CHECK ("simulations"."recalled_calls" between 0 and 10);
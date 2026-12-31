CREATE TABLE "prospect_voices" (
	"prospect_key" text PRIMARY KEY NOT NULL,
	"voice_id" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE INDEX "prospect_voices_voice_idx" ON "prospect_voices" USING btree ("voice_id");--> statement-breakpoint
ALTER TABLE "prospect_voices" ENABLE ROW LEVEL SECURITY;
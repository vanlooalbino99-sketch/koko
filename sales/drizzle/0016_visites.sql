CREATE TABLE "site_pageviews" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"visitor_id" text NOT NULL,
	"session_id" text NOT NULL,
	"user_id" uuid,
	"path" text NOT NULL,
	"title" text,
	"source" text,
	"campaign" text,
	"country" text,
	"city" text,
	"duration_s" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "site_visitors" (
	"id" text PRIMARY KEY NOT NULL,
	"user_id" uuid,
	"first_seen_at" timestamp with time zone DEFAULT now() NOT NULL,
	"last_seen_at" timestamp with time zone DEFAULT now() NOT NULL,
	"away" boolean DEFAULT false NOT NULL,
	"current_path" text DEFAULT '/' NOT NULL,
	"current_title" text,
	"current_session" text,
	"session_started_at" timestamp with time zone,
	"country" text,
	"region" text,
	"city" text,
	"lat" double precision,
	"lon" double precision,
	"device" text,
	"browser" text,
	"os" text,
	"language" text,
	"first_source" text,
	"first_path" text,
	"sessions" integer DEFAULT 0 NOT NULL,
	"pageviews" integer DEFAULT 0 NOT NULL,
	"demo" boolean DEFAULT false NOT NULL
);
--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "visit_consent" boolean;--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "visit_consent_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "site_pageviews" ADD CONSTRAINT "site_pageviews_visitor_id_site_visitors_id_fk" FOREIGN KEY ("visitor_id") REFERENCES "public"."site_visitors"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "site_pageviews" ADD CONSTRAINT "site_pageviews_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "site_visitors" ADD CONSTRAINT "site_visitors_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "site_pageviews_created_idx" ON "site_pageviews" USING btree ("created_at");--> statement-breakpoint
CREATE INDEX "site_pageviews_visitor_idx" ON "site_pageviews" USING btree ("visitor_id","created_at");--> statement-breakpoint
CREATE INDEX "site_pageviews_user_idx" ON "site_pageviews" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "site_visitors_last_seen_idx" ON "site_visitors" USING btree ("last_seen_at");--> statement-breakpoint
CREATE INDEX "site_visitors_user_idx" ON "site_visitors" USING btree ("user_id");--> statement-breakpoint
ALTER TABLE "site_visitors" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "site_pageviews" ENABLE ROW LEVEL SECURITY;

CREATE TABLE "prospect_faces" (
	"prospect_key" text PRIMARY KEY NOT NULL,
	"face_id" integer NOT NULL,
	"organization_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "prospect_faces" ADD CONSTRAINT "prospect_faces_organization_id_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "prospect_faces_face_idx" ON "prospect_faces" USING btree ("face_id");--> statement-breakpoint
CREATE INDEX "prospect_faces_org_idx" ON "prospect_faces" USING btree ("organization_id");--> statement-breakpoint
ALTER TABLE "prospect_faces" ENABLE ROW LEVEL SECURITY;
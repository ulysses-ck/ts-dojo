CREATE TABLE "submissions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"target_kind" text NOT NULL,
	"target_id" text NOT NULL,
	"language" text NOT NULL,
	"code" text NOT NULL,
	"status" text NOT NULL,
	"kind" text NOT NULL,
	"cases" jsonb NOT NULL,
	"test_count" integer NOT NULL,
	"passed_count" integer NOT NULL,
	"duration_ms" integer NOT NULL,
	"error" text,
	"metrics" jsonb,
	"challenge" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE INDEX "submissions_target_created_idx" ON "submissions" USING btree ("target_kind","target_id","created_at");
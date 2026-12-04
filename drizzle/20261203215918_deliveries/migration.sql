CREATE TABLE "deliveries" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"week_start" date NOT NULL,
	"mark" "record_mark" DEFAULT 'test'::"record_mark" NOT NULL,
	"token_hash" text NOT NULL,
	"content" jsonb NOT NULL,
	"dry_run" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"revoked_at" timestamp with time zone,
	CONSTRAINT "deliveries_token_hash_shape" CHECK ("token_hash" ~ '^[0-9a-f]{64}$')
);
--> statement-breakpoint
CREATE UNIQUE INDEX "deliveries_token_hash_idx" ON "deliveries" ("token_hash");
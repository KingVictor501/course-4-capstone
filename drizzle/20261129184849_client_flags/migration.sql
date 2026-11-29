CREATE TABLE "client_flags" (
	"client_key" text PRIMARY KEY,
	"mark" "record_mark" DEFAULT 'test'::"record_mark" NOT NULL,
	"deposit_required" boolean DEFAULT false NOT NULL,
	"no_shows_cleared_through" date,
	"last_proposal_id" uuid NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);

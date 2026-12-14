ALTER TYPE "audit_actor" ADD VALUE 'recipient';--> statement-breakpoint
CREATE TABLE "delivery_answers" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"delivery_id" uuid NOT NULL,
	"answer" text NOT NULL,
	"note" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"done_at" timestamp with time zone,
	CONSTRAINT "delivery_answers_answer_shape" CHECK ("answer" in ('looks_right', 'fix')),
	CONSTRAINT "delivery_answers_note_shape" CHECK (("answer" = 'fix' and "note" is not null and length(btrim("note")) between 1 and 500) or ("answer" = 'looks_right' and "note" is null))
);
--> statement-breakpoint
ALTER TABLE "deliveries" ADD COLUMN "test" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "deliveries" ADD COLUMN "seq" integer GENERATED ALWAYS AS IDENTITY (sequence name "deliveries_seq_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1);--> statement-breakpoint
CREATE UNIQUE INDEX "deliveries_seq_idx" ON "deliveries" ("seq");--> statement-breakpoint
CREATE UNIQUE INDEX "delivery_answers_delivery_idx" ON "delivery_answers" ("delivery_id");--> statement-breakpoint
ALTER TABLE "delivery_answers" ADD CONSTRAINT "delivery_answers_delivery_id_deliveries_id_fkey" FOREIGN KEY ("delivery_id") REFERENCES "deliveries"("id");
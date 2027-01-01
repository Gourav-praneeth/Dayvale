CREATE SCHEMA "dayvale";
--> statement-breakpoint
CREATE TABLE "dayvale"."garbage" (
	"path" text PRIMARY KEY NOT NULL,
	"created" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "dayvale"."grants" (
	"item" text NOT NULL,
	"recipient" text NOT NULL,
	"permission" text NOT NULL,
	CONSTRAINT "grants_item_recipient_pk" PRIMARY KEY("item","recipient"),
	CONSTRAINT "permission" CHECK ("dayvale"."grants"."permission" in ('view','edit'))
);
--> statement-breakpoint
CREATE TABLE "dayvale"."items" (
	"id" text PRIMARY KEY NOT NULL,
	"account" text NOT NULL,
	"data" jsonb NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	"removed" boolean DEFAULT false NOT NULL,
	"photo" text
);
--> statement-breakpoint
CREATE TABLE "dayvale"."members" (
	"email" text PRIMARY KEY NOT NULL,
	CONSTRAINT "lowercase_email" CHECK ("dayvale"."members"."email" = lower("dayvale"."members"."email"))
);
--> statement-breakpoint
CREATE TABLE "dayvale"."receipts" (
	"actor" text NOT NULL,
	"operation" uuid NOT NULL,
	"version" integer NOT NULL,
	CONSTRAINT "receipts_actor_operation_pk" PRIMARY KEY("actor","operation")
);
--> statement-breakpoint
ALTER TABLE "dayvale"."grants" ADD CONSTRAINT "grants_item_items_id_fk" FOREIGN KEY ("item") REFERENCES "dayvale"."items"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "recipient_idx" ON "dayvale"."grants" USING btree ("recipient");--> statement-breakpoint
CREATE INDEX "owner_idx" ON "dayvale"."items" USING btree ("account");
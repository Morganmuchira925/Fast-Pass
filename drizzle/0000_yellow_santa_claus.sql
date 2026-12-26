CREATE TYPE "public"."gate_action" AS ENUM('ENTRY', 'EXIT', 'DENIED', 'PACKAGE_DROPPED');--> statement-breakpoint
CREATE TYPE "public"."package_status" AS ENUM('AT_GATE', 'COLLECTED');--> statement-breakpoint
CREATE TYPE "public"."pass_status" AS ENUM('ACTIVE', 'USED', 'EXPIRED', 'REVOKED');--> statement-breakpoint
CREATE TYPE "public"."user_role" AS ENUM('RESIDENT', 'GUARD', 'ADMIN');--> statement-breakpoint
CREATE TYPE "public"."verification_method" AS ENUM('QR_SCAN', 'PIN_ENTRY', 'MANUAL_OVERRIDE', 'ANPR');--> statement-breakpoint
CREATE TYPE "public"."visitor_type" AS ENUM('GUEST', 'DELIVERY', 'CONTRACTOR');--> statement-breakpoint
CREATE TABLE "gate_logs" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"pass_id" uuid,
	"unit_id" uuid,
	"guard_id" uuid NOT NULL,
	"action" "gate_action" NOT NULL,
	"verification_method" "verification_method" NOT NULL,
	"captured_plate" varchar(16),
	"notes" text,
	"timestamp" timestamp with time zone DEFAULT now() NOT NULL,
	"synced_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "packages" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"unit_id" uuid NOT NULL,
	"courier_name" varchar(80) NOT NULL,
	"tracking_ref" varchar(80),
	"status" "package_status" DEFAULT 'AT_GATE' NOT NULL,
	"logged_by_guard_id" uuid NOT NULL,
	"logged_at" timestamp with time zone DEFAULT now() NOT NULL,
	"collected_at" timestamp with time zone,
	CONSTRAINT "packages_collected_consistent" CHECK (("packages"."status" = 'COLLECTED') = ("packages"."collected_at" IS NOT NULL))
);
--> statement-breakpoint
CREATE TABLE "passes" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"unit_id" uuid NOT NULL,
	"created_by_user_id" uuid,
	"visitor_name" varchar(120) NOT NULL,
	"visitor_phone" varchar(32),
	"visitor_type" "visitor_type" DEFAULT 'GUEST' NOT NULL,
	"vehicle_plate" varchar(16),
	"pin_code" varchar(6) NOT NULL,
	"qr_token" text NOT NULL,
	"valid_from" timestamp with time zone DEFAULT now() NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"max_uses" integer DEFAULT 1 NOT NULL,
	"used_count" integer DEFAULT 0 NOT NULL,
	"status" "pass_status" DEFAULT 'ACTIVE' NOT NULL,
	"revoked_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "passes_pin_format" CHECK ("passes"."pin_code" ~ '^[0-9]{6}$'),
	CONSTRAINT "passes_window_valid" CHECK ("passes"."expires_at" > "passes"."valid_from"),
	CONSTRAINT "passes_uses_valid" CHECK ("passes"."max_uses" >= 1 AND "passes"."used_count" >= 0 AND "passes"."used_count" <= "passes"."max_uses")
);
--> statement-breakpoint
CREATE TABLE "units" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"unit_number" varchar(20) NOT NULL,
	"block" varchar(20) DEFAULT '' NOT NULL,
	"resident_name" varchar(120) NOT NULL,
	"phone" varchar(32),
	"email" varchar(255),
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "users" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"name" varchar(120) NOT NULL,
	"email" varchar(255) NOT NULL,
	"password_hash" text NOT NULL,
	"role" "user_role" NOT NULL,
	"unit_id" uuid,
	"is_active" integer DEFAULT 1 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "users_resident_has_unit" CHECK ("users"."role" <> 'RESIDENT' OR "users"."unit_id" IS NOT NULL)
);
--> statement-breakpoint
CREATE TABLE "vehicles" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"unit_id" uuid NOT NULL,
	"plate_number" varchar(16) NOT NULL,
	"make_model" varchar(80),
	"color" varchar(32),
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "gate_logs" ADD CONSTRAINT "gate_logs_pass_id_passes_id_fk" FOREIGN KEY ("pass_id") REFERENCES "public"."passes"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "gate_logs" ADD CONSTRAINT "gate_logs_unit_id_units_id_fk" FOREIGN KEY ("unit_id") REFERENCES "public"."units"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "gate_logs" ADD CONSTRAINT "gate_logs_guard_id_users_id_fk" FOREIGN KEY ("guard_id") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "packages" ADD CONSTRAINT "packages_unit_id_units_id_fk" FOREIGN KEY ("unit_id") REFERENCES "public"."units"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "packages" ADD CONSTRAINT "packages_logged_by_guard_id_users_id_fk" FOREIGN KEY ("logged_by_guard_id") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "passes" ADD CONSTRAINT "passes_unit_id_units_id_fk" FOREIGN KEY ("unit_id") REFERENCES "public"."units"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "passes" ADD CONSTRAINT "passes_created_by_user_id_users_id_fk" FOREIGN KEY ("created_by_user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "users" ADD CONSTRAINT "users_unit_id_units_id_fk" FOREIGN KEY ("unit_id") REFERENCES "public"."units"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "vehicles" ADD CONSTRAINT "vehicles_unit_id_units_id_fk" FOREIGN KEY ("unit_id") REFERENCES "public"."units"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "gate_logs_ts_idx" ON "gate_logs" USING btree ("timestamp");--> statement-breakpoint
CREATE INDEX "gate_logs_pass_idx" ON "gate_logs" USING btree ("pass_id");--> statement-breakpoint
CREATE INDEX "gate_logs_unit_idx" ON "gate_logs" USING btree ("unit_id","timestamp");--> statement-breakpoint
CREATE INDEX "gate_logs_guard_idx" ON "gate_logs" USING btree ("guard_id");--> statement-breakpoint
CREATE INDEX "packages_unit_status_idx" ON "packages" USING btree ("unit_id","status");--> statement-breakpoint
CREATE UNIQUE INDEX "passes_qr_token_uq" ON "passes" USING btree ("qr_token");--> statement-breakpoint
CREATE UNIQUE INDEX "passes_active_pin_uq" ON "passes" USING btree ("pin_code") WHERE "passes"."status" = 'ACTIVE';--> statement-breakpoint
CREATE INDEX "passes_unit_idx" ON "passes" USING btree ("unit_id");--> statement-breakpoint
CREATE INDEX "passes_status_expiry_idx" ON "passes" USING btree ("status","expires_at");--> statement-breakpoint
CREATE INDEX "passes_plate_idx" ON "passes" USING btree ("vehicle_plate");--> statement-breakpoint
CREATE UNIQUE INDEX "units_block_number_uq" ON "units" USING btree ("block","unit_number");--> statement-breakpoint
CREATE UNIQUE INDEX "users_email_uq" ON "users" USING btree ("email");--> statement-breakpoint
CREATE INDEX "users_unit_idx" ON "users" USING btree ("unit_id");--> statement-breakpoint
CREATE UNIQUE INDEX "vehicles_plate_uq" ON "vehicles" USING btree ("plate_number");--> statement-breakpoint
CREATE INDEX "vehicles_unit_idx" ON "vehicles" USING btree ("unit_id");
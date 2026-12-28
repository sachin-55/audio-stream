CREATE TYPE "audio_asset_codec" AS ENUM('aac', 'mp3');--> statement-breakpoint
CREATE TYPE "audio_asset_format" AS ENUM('HLS', 'MP3');--> statement-breakpoint
CREATE TYPE "audio_asset_quality" AS ENUM('64', '128', '192', '256', '320');--> statement-breakpoint
CREATE TYPE "audio_asset_status" AS ENUM('draft', 'processing', 'ready', 'published', 'archived', 'deleted');--> statement-breakpoint
CREATE TYPE "music_status" AS ENUM('draft', 'processing', 'ready', 'published', 'archived', 'deleted');--> statement-breakpoint
CREATE TABLE "albums" (
	"id" bigserial PRIMARY KEY,
	"name" text NOT NULL,
	"cover_image" text,
	"description" text NOT NULL,
	"meta" jsonb,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "artists" (
	"id" bigserial PRIMARY KEY,
	"name" text NOT NULL,
	"avatar" text,
	"bio" text,
	"meta" jsonb,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "audio_assets" (
	"id" bigserial PRIMARY KEY,
	"music_id" bigint NOT NULL,
	"location_key" text NOT NULL,
	"format" "audio_asset_format" DEFAULT 'MP3'::"audio_asset_format" NOT NULL,
	"status" "audio_asset_status" DEFAULT 'draft'::"audio_asset_status" NOT NULL,
	"quality" "audio_asset_quality" DEFAULT '128'::"audio_asset_quality" NOT NULL,
	"codec" "audio_asset_codec" DEFAULT 'mp3'::"audio_asset_codec" NOT NULL,
	"deleted_at" timestamp,
	"archived_at" timestamp,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "musics" (
	"id" bigserial PRIMARY KEY,
	"title" text NOT NULL,
	"duration" numeric(10,4),
	"size" bigint,
	"original_key" text NOT NULL,
	"artist_id" bigint,
	"album_id" bigint,
	"meta" jsonb,
	"status" "music_status" DEFAULT 'draft'::"music_status" NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"deleted_at" timestamp,
	"published_at" timestamp,
	"archived_at" timestamp,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "profiles" (
	"id" bigserial PRIMARY KEY,
	"user_id" bigint NOT NULL,
	"name" text NOT NULL,
	"avatar" text DEFAULT '',
	"is_default" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "users" (
	"id" bigserial PRIMARY KEY,
	"name" text NOT NULL,
	"email" text NOT NULL UNIQUE,
	"password" text NOT NULL,
	"last_password_updated_at" timestamp DEFAULT now(),
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "audio_assets" ADD CONSTRAINT "audio_assets_music_fk" FOREIGN KEY ("music_id") REFERENCES "musics"("id") ON DELETE SET NULL ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "musics" ADD CONSTRAINT "musics_artist_fk" FOREIGN KEY ("artist_id") REFERENCES "artists"("id") ON DELETE SET NULL ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "musics" ADD CONSTRAINT "musics_album_fk" FOREIGN KEY ("album_id") REFERENCES "albums"("id") ON DELETE SET NULL ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE "profiles" ADD CONSTRAINT "profiles_user_id_users_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE;
-- Migration: Module Carte de Fidélité Digitale + Relance WhatsApp
-- Isolation stricte multi-tenant via company_id sur toutes les tables

CREATE TABLE IF NOT EXISTS "loyalty_programs" (
  "id" SERIAL PRIMARY KEY,
  "company_id" INTEGER NOT NULL UNIQUE,
  "is_active" BOOLEAN NOT NULL DEFAULT TRUE,
  "stamps_required" INTEGER NOT NULL DEFAULT 10,
  "reward_title" TEXT NOT NULL DEFAULT '10e prestation ou article offert',
  "reward_description" TEXT NOT NULL DEFAULT 'Valable sur votre prochaine visite en boutique.',
  "attribution_mode" TEXT NOT NULL DEFAULT 'PER_VISIT', -- 'PER_VISIT' | 'PER_AMOUNT'
  "amount_per_stamp_usd" DOUBLE PRECISION NOT NULL DEFAULT 10,
  "anti_duplicate_minutes" INTEGER NOT NULL DEFAULT 60,
  "inactivity_days" INTEGER NOT NULL DEFAULT 14,
  "reminder_interval_days" INTEGER NOT NULL DEFAULT 14,
  "max_consecutive_reminders" INTEGER NOT NULL DEFAULT 3,
  "welcome_message_tpl" TEXT NOT NULL DEFAULT 'Bienvenue {nom} chez {PME} ! Voici votre carte de fidélité digitale : {lien}',
  "stamp_message_tpl" TEXT NOT NULL DEFAULT 'Bravo {nom}, plus que {reste} visites avant votre cadeau chez {PME} !',
  "reward_message_tpl" TEXT NOT NULL DEFAULT 'Félicitations {nom} ! Votre récompense ({recompense}) est disponible chez {PME}.',
  "inactivity_message_tpl" TEXT NOT NULL DEFAULT 'Tu nous manques, {nom} ! Ta carte t''attend chez {PME} : plus que {reste} tampons.',
  "consent_text" TEXT NOT NULL DEFAULT 'J''accepte de recevoir ma carte de fidélité et les offres par WhatsApp (désabonnement possible à tout moment via STOP).',
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS "idx_loyalty_programs_company_id" ON "loyalty_programs"("company_id");

CREATE TABLE IF NOT EXISTS "loyalty_cards" (
  "id" SERIAL PRIMARY KEY,
  "company_id" INTEGER NOT NULL,
  "client_id" INTEGER,
  "customer_name" TEXT NOT NULL,
  "phone_e164" TEXT NOT NULL,
  "card_token" TEXT NOT NULL UNIQUE,
  "qr_signature" TEXT NOT NULL,
  "current_stamps" INTEGER NOT NULL DEFAULT 0,
  "total_stamps" INTEGER NOT NULL DEFAULT 0,
  "total_visits" INTEGER NOT NULL DEFAULT 0,
  "rewards_earned" INTEGER NOT NULL DEFAULT 0,
  "rewards_redeemed" INTEGER NOT NULL DEFAULT 0,
  "last_visit_at" TIMESTAMP(3),
  "last_stamp_at" TIMESTAMP(3),
  "last_reminder_at" TIMESTAMP(3),
  "consecutive_reminders_sent" INTEGER NOT NULL DEFAULT 0,
  "consent_accepted" BOOLEAN NOT NULL DEFAULT TRUE,
  "consent_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "consent_ip" TEXT,
  "consent_text" TEXT NOT NULL,
  "opted_out" BOOLEAN NOT NULL DEFAULT FALSE,
  "opted_out_at" TIMESTAMP(3),
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "uq_loyalty_cards_company_phone" UNIQUE ("company_id", "phone_e164")
);

CREATE INDEX IF NOT EXISTS "idx_loyalty_cards_company_id" ON "loyalty_cards"("company_id");
CREATE INDEX IF NOT EXISTS "idx_loyalty_cards_company_last_visit" ON "loyalty_cards"("company_id", "last_visit_at");
CREATE INDEX IF NOT EXISTS "idx_loyalty_cards_company_opted_out" ON "loyalty_cards"("company_id", "opted_out");

CREATE TABLE IF NOT EXISTS "loyalty_stamps" (
  "id" SERIAL PRIMARY KEY,
  "company_id" INTEGER NOT NULL,
  "card_id" INTEGER NOT NULL REFERENCES "loyalty_cards"("id") ON DELETE CASCADE,
  "event_type" TEXT NOT NULL DEFAULT 'STAMP', -- 'STAMP' | 'REWARD_REDEEMED'
  "stamps_delta" INTEGER NOT NULL DEFAULT 1,
  "pos_sale_ref" TEXT,
  "sale_amount_usd" DOUBLE PRECISION,
  "sale_amount_cdf" DOUBLE PRECISION,
  "operator_id" INTEGER,
  "operator_name" TEXT,
  "notes" TEXT,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS "idx_loyalty_stamps_company_id" ON "loyalty_stamps"("company_id");
CREATE INDEX IF NOT EXISTS "idx_loyalty_stamps_card_id" ON "loyalty_stamps"("card_id");
CREATE INDEX IF NOT EXISTS "idx_loyalty_stamps_company_created" ON "loyalty_stamps"("company_id", "created_at");

CREATE TABLE IF NOT EXISTS "whatsapp_messages" (
  "id" SERIAL PRIMARY KEY,
  "company_id" INTEGER NOT NULL,
  "card_id" INTEGER REFERENCES "loyalty_cards"("id") ON DELETE SET NULL,
  "phone_e164" TEXT NOT NULL,
  "message_type" TEXT NOT NULL, -- 'WELCOME' | 'STAMP' | 'REWARD_AVAILABLE' | 'INACTIVITY_REMINDER' | 'MANUAL_REMINDER'
  "template_name" TEXT NOT NULL,
  "body_preview" TEXT NOT NULL,
  "idempotency_key" TEXT NOT NULL UNIQUE,
  "provider" TEXT NOT NULL DEFAULT 'dev',
  "provider_message_id" TEXT,
  "status" TEXT NOT NULL DEFAULT 'PENDING', -- 'PENDING' | 'SENT' | 'DELIVERED' | 'FAILED' | 'SKIPPED_OPT_OUT' | 'DEFERRED_QUIET_HOURS'
  "attempts" INTEGER NOT NULL DEFAULT 0,
  "last_error" TEXT,
  "sent_at" TIMESTAMP(3),
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS "idx_whatsapp_messages_company_id" ON "whatsapp_messages"("company_id");
CREATE INDEX IF NOT EXISTS "idx_whatsapp_messages_company_status" ON "whatsapp_messages"("company_id", "status");
CREATE INDEX IF NOT EXISTS "idx_whatsapp_messages_card_id" ON "whatsapp_messages"("card_id");

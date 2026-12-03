const prisma = require('../config/database');

/**
 * Ensures PostgreSQL tables required by the Office Suite (LabDocs, LabSheets, LabSlides)
 * and Universal Document Converter exist and are properly indexed.
 */
async function initOfficeTables() {
    try {
        console.log('[OfficeInit] Ensuring office document and conversion tables exist...');

        await prisma.$executeRawUnsafe(`
            CREATE TABLE IF NOT EXISTS "office_documents" (
                "id" UUID NOT NULL DEFAULT gen_random_uuid(),
                "school_id" UUID,
                "created_by" UUID,
                "title" VARCHAR(500) NOT NULL DEFAULT 'Untitled Document',
                "doc_type" VARCHAR(50) NOT NULL,
                "current_content" JSONB NOT NULL DEFAULT '{}',
                "metadata" JSONB NOT NULL DEFAULT '{}',
                "is_archived" BOOLEAN NOT NULL DEFAULT FALSE,
                "created_at" TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
                "updated_at" TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
                CONSTRAINT "office_documents_pkey" PRIMARY KEY ("id")
            );
        `);

        await prisma.$executeRawUnsafe(`
            CREATE INDEX IF NOT EXISTS "idx_office_documents_creator_type"
            ON "office_documents"("created_by", "doc_type", "is_archived");
        `);
        await prisma.$executeRawUnsafe(`
            CREATE INDEX IF NOT EXISTS "idx_office_documents_school"
            ON "office_documents"("school_id", "updated_at" DESC);
        `);

        await prisma.$executeRawUnsafe(`
            CREATE TABLE IF NOT EXISTS "office_document_revisions" (
                "id" UUID NOT NULL DEFAULT gen_random_uuid(),
                "document_id" UUID NOT NULL,
                "author_id" UUID,
                "version_number" INTEGER NOT NULL DEFAULT 1,
                "version_name" VARCHAR(180),
                "is_named" BOOLEAN NOT NULL DEFAULT FALSE,
                "is_auto" BOOLEAN NOT NULL DEFAULT TRUE,
                "author_name" VARCHAR(200),
                "author_color" VARCHAR(32),
                "collaborator_ids" JSONB NOT NULL DEFAULT '[]',
                "diff_meta" JSONB NOT NULL DEFAULT '{}',
                "snapshot" JSONB NOT NULL DEFAULT '{}',
                "change_summary" TEXT,
                "created_at" TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
                CONSTRAINT "office_document_revisions_pkey" PRIMARY KEY ("id"),
                CONSTRAINT "fk_office_revisions_doc"
                    FOREIGN KEY ("document_id") REFERENCES "office_documents"("id") ON DELETE CASCADE
            );
        `);

        await prisma.$executeRawUnsafe(`
            ALTER TABLE "office_document_revisions"
                ADD COLUMN IF NOT EXISTS "version_name" VARCHAR(180),
                ADD COLUMN IF NOT EXISTS "is_named" BOOLEAN NOT NULL DEFAULT FALSE,
                ADD COLUMN IF NOT EXISTS "is_auto" BOOLEAN NOT NULL DEFAULT TRUE,
                ADD COLUMN IF NOT EXISTS "author_name" VARCHAR(200),
                ADD COLUMN IF NOT EXISTS "author_color" VARCHAR(32),
                ADD COLUMN IF NOT EXISTS "collaborator_ids" JSONB NOT NULL DEFAULT '[]',
                ADD COLUMN IF NOT EXISTS "diff_meta" JSONB NOT NULL DEFAULT '{}';
        `);

        await prisma.$executeRawUnsafe(`
            CREATE TABLE IF NOT EXISTS "office_document_change_events" (
                "id" UUID NOT NULL DEFAULT gen_random_uuid(),
                "document_id" UUID NOT NULL,
                "revision_id" UUID,
                "author_id" UUID,
                "author_name" VARCHAR(200),
                "author_color" VARCHAR(32),
                "sheet_name" VARCHAR(120),
                "action_type" VARCHAR(64) NOT NULL DEFAULT 'edit',
                "cell_range" VARCHAR(64),
                "cells_changed" JSONB NOT NULL DEFAULT '[]',
                "summary" TEXT,
                "created_at" TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
                CONSTRAINT "office_document_change_events_pkey" PRIMARY KEY ("id"),
                CONSTRAINT "fk_office_change_events_doc"
                    FOREIGN KEY ("document_id") REFERENCES "office_documents"("id") ON DELETE CASCADE
            );
        `);

        await prisma.$executeRawUnsafe(`
            CREATE INDEX IF NOT EXISTS "idx_office_change_events_doc"
            ON "office_document_change_events"("document_id", "created_at" DESC);
        `);

        await prisma.$executeRawUnsafe(`
            CREATE INDEX IF NOT EXISTS "idx_office_change_events_rev"
            ON "office_document_change_events"("revision_id");
        `);

        await prisma.$executeRawUnsafe(`
            CREATE INDEX IF NOT EXISTS "idx_office_revisions_doc_ver"
            ON "office_document_revisions"("document_id", "version_number" DESC);
        `);

        await prisma.$executeRawUnsafe(`
            CREATE TABLE IF NOT EXISTS "document_conversion_jobs" (
                "id" UUID NOT NULL DEFAULT gen_random_uuid(),
                "school_id" UUID,
                "user_id" UUID,
                "input_file_name" VARCHAR(500) NOT NULL,
                "input_file_size" BIGINT NOT NULL DEFAULT 0,
                "from_format" VARCHAR(50) NOT NULL,
                "to_format" VARCHAR(50) NOT NULL,
                "status" VARCHAR(50) NOT NULL DEFAULT 'pending',
                "progress" INTEGER NOT NULL DEFAULT 0,
                "output_file_name" VARCHAR(500),
                "output_file_size" BIGINT DEFAULT 0,
                "output_data_base64" TEXT,
                "output_url" TEXT,
                "error_message" TEXT,
                "options" JSONB NOT NULL DEFAULT '{}',
                "created_at" TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
                "completed_at" TIMESTAMP(6),
                CONSTRAINT "document_conversion_jobs_pkey" PRIMARY KEY ("id")
            );
        `);

        await prisma.$executeRawUnsafe(`
            CREATE INDEX IF NOT EXISTS "idx_doc_conv_jobs_user_created"
            ON "document_conversion_jobs"("user_id", "created_at" DESC);
        `);

        await prisma.$executeRawUnsafe(`
            CREATE TABLE IF NOT EXISTS "office_document_shares" (
                "id" UUID NOT NULL DEFAULT gen_random_uuid(),
                "document_id" UUID NOT NULL,
                "target_user_id" UUID NOT NULL,
                "shared_by" UUID,
                "permission" VARCHAR(32) NOT NULL DEFAULT 'download',
                "message" TEXT,
                "expires_at" TIMESTAMP(6),
                "created_at" TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
                CONSTRAINT "office_document_shares_pkey" PRIMARY KEY ("id"),
                CONSTRAINT "uq_office_doc_share_user" UNIQUE ("document_id", "target_user_id"),
                CONSTRAINT "fk_office_shares_doc"
                    FOREIGN KEY ("document_id") REFERENCES "office_documents"("id") ON DELETE CASCADE
            );
        `);

        await prisma.$executeRawUnsafe(`
            CREATE INDEX IF NOT EXISTS "idx_office_doc_shares_user"
            ON "office_document_shares"("target_user_id", "document_id");
        `);

        await prisma.$executeRawUnsafe(`
            ALTER TABLE "office_documents"
            ADD COLUMN IF NOT EXISTS "version" INTEGER NOT NULL DEFAULT 1;
        `);

        await prisma.$executeRawUnsafe(`
            CREATE TABLE IF NOT EXISTS "office_document_share_links" (
                "id" UUID NOT NULL DEFAULT gen_random_uuid(),
                "document_id" UUID NOT NULL,
                "token" VARCHAR(128) NOT NULL UNIQUE,
                "permission" VARCHAR(32) NOT NULL DEFAULT 'view',
                "access_scope" VARCHAR(32) NOT NULL DEFAULT 'institution',
                "created_by" UUID,
                "expires_at" TIMESTAMP(6),
                "created_at" TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
                CONSTRAINT "office_document_share_links_pkey" PRIMARY KEY ("id"),
                CONSTRAINT "fk_office_share_links_doc"
                    FOREIGN KEY ("document_id") REFERENCES "office_documents"("id") ON DELETE CASCADE
            );
        `);

        await prisma.$executeRawUnsafe(`
            ALTER TABLE "office_document_share_links"
            ADD COLUMN IF NOT EXISTS "access_scope" VARCHAR(32) NOT NULL DEFAULT 'institution';
        `);

        await prisma.$executeRawUnsafe(`
            CREATE INDEX IF NOT EXISTS "idx_office_share_links_token"
            ON "office_document_share_links"("token");
        `);

        await prisma.$executeRawUnsafe(`
            CREATE TABLE IF NOT EXISTS "office_document_comments" (
                "id" UUID NOT NULL DEFAULT gen_random_uuid(),
                "document_id" UUID NOT NULL,
                "sheet_name" VARCHAR(120) NOT NULL DEFAULT 'Sheet1',
                "cell_key" VARCHAR(32) NOT NULL,
                "parent_id" UUID,
                "author_id" UUID,
                "author_name" VARCHAR(200),
                "body" TEXT NOT NULL,
                "mentions" JSONB NOT NULL DEFAULT '[]',
                "resolved" BOOLEAN NOT NULL DEFAULT FALSE,
                "created_at" TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
                "updated_at" TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
                CONSTRAINT "office_document_comments_pkey" PRIMARY KEY ("id"),
                CONSTRAINT "fk_office_comments_doc"
                    FOREIGN KEY ("document_id") REFERENCES "office_documents"("id") ON DELETE CASCADE
            );
        `);

        await prisma.$executeRawUnsafe(`
            CREATE INDEX IF NOT EXISTS "idx_office_comments_doc_sheet"
            ON "office_document_comments"("document_id", "sheet_name", "cell_key");
        `);

        await prisma.$executeRawUnsafe(`
            CREATE TABLE IF NOT EXISTS "school_locale_preferences" (
                "school_id" UUID NOT NULL,
                "locale" VARCHAR(20) NOT NULL DEFAULT 'en-IN',
                "timezone" VARCHAR(64) NOT NULL DEFAULT 'Asia/Kolkata',
                "currency" VARCHAR(10) NOT NULL DEFAULT 'INR',
                "date_format" VARCHAR(20) NOT NULL DEFAULT 'DD/MM/YYYY',
                "time_format" VARCHAR(10) NOT NULL DEFAULT '12h',
                "number_system" VARCHAR(20) NOT NULL DEFAULT 'en-IN',
                "paper_size" VARCHAR(10) NOT NULL DEFAULT 'A4',
                "first_day_of_week" INTEGER NOT NULL DEFAULT 1,
                "updated_at" TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
                CONSTRAINT "school_locale_preferences_pkey" PRIMARY KEY ("school_id")
            );
        `);

        await prisma.$executeRawUnsafe(`
            CREATE TABLE IF NOT EXISTS "user_locale_preferences" (
                "user_id" UUID NOT NULL,
                "locale" VARCHAR(20),
                "timezone" VARCHAR(64),
                "currency" VARCHAR(10),
                "date_format" VARCHAR(20),
                "time_format" VARCHAR(10),
                "number_system" VARCHAR(20),
                "paper_size" VARCHAR(10),
                "first_day_of_week" INTEGER,
                "updated_at" TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
                CONSTRAINT "user_locale_preferences_pkey" PRIMARY KEY ("user_id")
            );
        `);

        console.log('[OfficeInit] Office document and conversion tables verified.');
    } catch (err) {
        console.error('[OfficeInit] Error initializing office tables:', err.message);
        throw err;
    }
}

if (require.main === module) {
    initOfficeTables()
        .then(() => prisma.$disconnect())
        .then(() => process.exit(0))
        .catch(() => process.exit(1));
}

module.exports = initOfficeTables;

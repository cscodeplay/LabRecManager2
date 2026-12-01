const prisma = require('../config/database');

let schemaEnsuredPromise = null;

/**
 * Lazily ensures schema additions for collaborative spreadsheets (versioning,
 * public vs institutional share link scope, and cell comments) exist even if
 * startup script was bypassed in a test runner.
 */
async function ensureOfficeCollabSchema() {
    if (!schemaEnsuredPromise) {
        schemaEnsuredPromise = (async () => {
            await prisma.$executeRawUnsafe(`
                ALTER TABLE "office_documents"
                ADD COLUMN IF NOT EXISTS "version" INTEGER NOT NULL DEFAULT 1;
            `).catch(() => null);
            await prisma.$executeRawUnsafe(`
                ALTER TABLE "office_document_share_links"
                ADD COLUMN IF NOT EXISTS "access_scope" VARCHAR(32) NOT NULL DEFAULT 'institution';
            `).catch(() => null);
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
            `).catch(() => null);
            await prisma.$executeRawUnsafe(`
                CREATE INDEX IF NOT EXISTS "idx_office_comments_doc_sheet"
                ON "office_document_comments"("document_id", "sheet_name", "cell_key");
            `).catch(() => null);
        })();
    }
    return schemaEnsuredPromise;
}

function canAccessOfficeDoc(doc, user) {
    if (!user || !doc) return false;
    if (doc.created_by && doc.created_by === user.id) return true;
    if (doc.school_id && user.schoolId && doc.school_id === user.schoolId && ['admin', 'principal'].includes(user.role)) {
        return true;
    }
    return !doc.created_by && Boolean(doc.school_id && user.schoolId && doc.school_id === user.schoolId);
}

/**
 * Extracts share token from Express request or raw string token.
 */
function extractShareToken(reqOrToken) {
    if (!reqOrToken) return null;
    if (typeof reqOrToken === 'string') return reqOrToken.trim() || null;
    const raw =
        reqOrToken.headers?.['x-office-share-token'] ||
        reqOrToken.query?.shareToken ||
        reqOrToken.body?.shareToken ||
        null;
    return raw ? String(raw).trim() : null;
}

/**
 * Resolves effective office document permission ('edit' | 'download' | 'view' | null)
 * across owner, school admin/principal, user grants, institutional share links, and
 * Google Sheets-style public ('anyone with link') share links.
 */
async function resolveOfficeDocPermission(doc, user, reqOrToken = null) {
    if (!doc) return null;
    if (user && canAccessOfficeDoc(doc, user)) return 'edit';

    if (user?.id) {
        const shareRows = await prisma.$queryRawUnsafe(`
            SELECT "permission" FROM "office_document_shares"
            WHERE "document_id" = $1::uuid
              AND "target_user_id" = $2::uuid
              AND ("expires_at" IS NULL OR "expires_at" > NOW())
            LIMIT 1
        `, doc.id, user.id).catch(() => []);
        if (shareRows.length > 0) {
            return shareRows[0].permission || 'download';
        }
    }

    const token = extractShareToken(reqOrToken);
    if (token) {
        await ensureOfficeCollabSchema();
        const linkRows = await prisma.$queryRawUnsafe(`
            SELECT "permission", "access_scope" FROM "office_document_share_links"
            WHERE "document_id" = $1::uuid
              AND "token" = $2
              AND ("expires_at" IS NULL OR "expires_at" > NOW())
            LIMIT 1
        `, doc.id, token).catch(() => []);

        if (linkRows.length > 0) {
            const link = linkRows[0];
            const scope = link.access_scope || 'institution';
            if (scope === 'public') {
                return link.permission || 'view';
            }
            // Institutional scope requires authenticated user from the same school
            if (user && (!doc.school_id || !user.schoolId || doc.school_id === user.schoolId)) {
                return link.permission || 'view';
            }
        }
    }

    return null;
}

module.exports = {
    ensureOfficeCollabSchema,
    canAccessOfficeDoc,
    extractShareToken,
    resolveOfficeDocPermission
};

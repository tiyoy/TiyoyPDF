/**
 * scripts/check-cloudflare-limits.mjs
 *
 * Cloudflare Pages rejects a deployment when it exceeds its static limits:
 *   - 20,000 files per deployment
 *   - 25 MiB (26,214,400 bytes) per file
 *
 * `scripts/chunk-assets.mjs` already splits files above 24 MB, so this script
 * is a guardrail: it fails the build on Cloudflare (CF_PAGES=1) and only warns
 * elsewhere.
 */

import { readdirSync, statSync, existsSync } from 'fs';
import { join, relative, sep } from 'path';

const MAX_FILES = 20000;
const MAX_FILE_BYTES = 25 * 1024 * 1024;
const OUT_DIR = join(process.cwd(), 'out');

if (!existsSync(OUT_DIR)) {
    console.log('[cf-limits] out/ not found, skipping.');
    process.exit(0);
}

let fileCount = 0;
let totalBytes = 0;
const oversized = [];

function walk(dir) {
    for (const entry of readdirSync(dir)) {
        const filePath = join(dir, entry);
        const stat = statSync(filePath);
        if (stat.isDirectory()) {
            walk(filePath);
            continue;
        }

        fileCount += 1;
        totalBytes += stat.size;
        if (stat.size > MAX_FILE_BYTES) {
            oversized.push({
                path: relative(OUT_DIR, filePath).split(sep).join('/'),
                mb: (stat.size / 1024 / 1024).toFixed(1),
            });
        }
    }
}

walk(OUT_DIR);

const usedMb = (totalBytes / 1024 / 1024).toFixed(0);
console.log(`[cf-limits] ${fileCount} files · ${usedMb}MB total (limits: ${MAX_FILES} files, 25MiB/file)`);

let failed = false;

if (fileCount > MAX_FILES) {
    console.error(`[cf-limits] Too many files: ${fileCount} > ${MAX_FILES}`);
    failed = true;
}

for (const file of oversized) {
    console.error(`[cf-limits] File exceeds 25MiB: ${file.path} (${file.mb}MB)`);
    failed = true;
}

if (!failed) {
    process.exit(0);
}

if (process.env.CF_PAGES === '1') {
    console.error('[cf-limits] Cloudflare Pages deployment would be rejected.');
    process.exit(1);
}

console.warn('[cf-limits] This output would be rejected by Cloudflare Pages.');

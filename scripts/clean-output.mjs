/**
 * scripts/clean-output.mjs
 *
 * Final build-output cleanup + size report.
 *
 * Vercel (and most static hosts) store a complete copy of `out/` for every
 * deployment, so anything that is not requested by the browser at runtime is
 * pure deployment-storage cost.
 *
 * Removes:
 *   - `*.map` source maps (Debian devtools-only; ~10MB in this project)
 *   - leftover LibreOffice `.gz` originals and their chunks/manifests
 *     (`postbuild` already serves the decompressed `.bin` files)
 *
 * Then prints where the remaining bytes are so size regressions are visible
 * in the build log.
 */

import { readdirSync, statSync, unlinkSync, existsSync } from 'fs';
import { join, relative, sep } from 'path';

const OUT_DIR = join(process.cwd(), 'out');
const MB = 1024 * 1024;

if (!existsSync(OUT_DIR)) {
    console.log('[clean-output] out/ not found, skipping.');
    process.exit(0);
}

let removedFiles = 0;
let removedBytes = 0;

function remove(filePath) {
    try {
        removedBytes += statSync(filePath).size;
        unlinkSync(filePath);
        removedFiles += 1;
    } catch (err) {
        console.warn(`[clean-output] Could not remove ${filePath}:`, err.message);
    }
}

function walk(dir, onFile) {
    for (const entry of readdirSync(dir)) {
        const filePath = join(dir, entry);
        const stat = statSync(filePath);
        if (stat.isDirectory()) {
            walk(filePath, onFile);
        } else if (stat.isFile()) {
            onFile(filePath);
        }
    }
}

walk(OUT_DIR, (filePath) => {
    const normalized = filePath.split(sep).join('/');
    const inLibreOfficeWasm = normalized.includes('/libreoffice-wasm/');

    if (normalized.endsWith('.map')) {
        remove(filePath);
        return;
    }

    if (inLibreOfficeWasm && normalized.includes('.gz')) {
        // .gz, .gz.part_N, .gz.manifest.json — none of them are requested.
        remove(filePath);
    }
});

if (removedFiles > 0) {
    console.log(
        `[clean-output] Removed ${removedFiles} unused file(s) (${(removedBytes / MB).toFixed(1)}MB).`
    );
}

// Size report
const dirSizes = new Map();
let totalBytes = 0;

walk(OUT_DIR, (filePath) => {
    const size = statSync(filePath).size;
    totalBytes += size;

    const relativePath = relative(OUT_DIR, filePath).split(sep).join('/');
    const topDir = relativePath.includes('/') ? relativePath.split('/')[0] : '(root)';
    dirSizes.set(topDir, (dirSizes.get(topDir) || 0) + size);
});

const topDirs = [...dirSizes.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 8)
    .map(([name, size]) => `${name} ${(size / MB).toFixed(0)}MB`)
    .join(' · ');

console.log(`[clean-output] Deployment output: ${(totalBytes / MB).toFixed(0)}MB total`);
console.log(`[clean-output] Largest: ${topDirs}`);

/**
 * scripts/prune-vercel-deployments.mjs
 *
 * Vercel keeps a full copy of the build output for every deployment, and all of
 * them count against the project's deployment storage. This project's static
 * export is ~1.5 GB per deploy, so a handful of pushes is enough to reach
 * several gigabytes. This script deletes the oldest deployments and keeps only
 * the newest ones.
 *
 * Usage:
 *   VERCEL_TOKEN=... npm run deploy:prune                 # dry run (default)
 *   VERCEL_TOKEN=... npm run deploy:prune -- --yes        # actually delete
 *   VERCEL_TOKEN=... npm run deploy:prune -- --keep=2 --yes
 *
 * Required environment variables:
 *   VERCEL_TOKEN         Personal/team token with access to the project
 *   VERCEL_PROJECT_ID    Project ID (preferred) or...
 *   VERCEL_PROJECT       ...project name
 *   VERCEL_TEAM_ID       Optional, required for team-scoped projects
 */

const args = process.argv.slice(2);

function readArg(name, fallback) {
    const prefix = `--${name}=`;
    const match = args.find((arg) => arg.startsWith(prefix));
    return match ? match.slice(prefix.length) : fallback;
}

const KEEP = Math.max(1, Number(readArg('keep', '3')) || 3);
const APPLY = args.includes('--yes');
const TOKEN = process.env.VERCEL_TOKEN;
const TEAM_ID = readArg('team', process.env.VERCEL_TEAM_ID || process.env.VERCEL_ORG_ID || '');
const PROJECT_ID = readArg('project-id', process.env.VERCEL_PROJECT_ID || '');
const PROJECT_NAME = readArg('project', process.env.VERCEL_PROJECT_NAME || process.env.VERCEL_PROJECT || '');

const API = 'https://api.vercel.com';

if (!TOKEN) {
    console.error('[prune] VERCEL_TOKEN is not set. Create a token at https://vercel.com/account/tokens');
    process.exit(1);
}

if (!PROJECT_ID && !PROJECT_NAME) {
    console.error('[prune] Set VERCEL_PROJECT_ID (recommended) or VERCEL_PROJECT (name).');
    process.exit(1);
}

function withTeam(url) {
    if (!TEAM_ID) return url;
    const parsed = new URL(url);
    parsed.searchParams.set('teamId', TEAM_ID);
    return parsed.toString();
}

async function api(path, init = {}, attempt = 1) {
    const response = await fetch(withTeam(`${API}${path}`), {
        ...init,
        headers: {
            Authorization: `Bearer ${TOKEN}`,
            ...(init.headers || {}),
        },
    });

    if (response.status === 429 || response.status >= 500) {
        if (attempt <= 4) {
            const retryAfter = Number(response.headers.get('retry-after')) || attempt * 2;
            await new Promise((resolve) => setTimeout(resolve, retryAfter * 1000));
            return api(path, init, attempt + 1);
        }
    }

    if (!response.ok) {
        const body = await response.text().catch(() => '');
        throw new Error(`${init.method || 'GET'} ${path} -> ${response.status} ${body.slice(0, 300)}`);
    }

    return response.status === 204 ? null : response.json();
}

async function resolveProjectId() {
    if (PROJECT_ID) return PROJECT_ID;
    const project = await api(`/v9/projects/${encodeURIComponent(PROJECT_NAME)}`);
    if (!project?.id) throw new Error(`Project "${PROJECT_NAME}" not found.`);
    return project.id;
}

async function listDeployments(projectId) {
    const deployments = [];
    let until;
    let page = 0;

    while (page < 50) {
        const query = new URLSearchParams({ projectId, limit: '100' });
        if (until) query.set('until', String(until));
        const data = await api(`/v6/deployments?${query.toString()}`);
        const batch = Array.isArray(data?.deployments) ? data.deployments : [];
        deployments.push(...batch);

        const next = data?.pagination?.next;
        if (!next || batch.length === 0) break;

        until = next;
        page += 1;
    }

    return deployments.sort((a, b) => (b.created || 0) - (a.created || 0));
}

function formatDate(timestamp) {
    return timestamp ? new Date(timestamp).toISOString().replace('T', ' ').slice(0, 16) : 'unknown';
}

async function main() {
    const projectId = await resolveProjectId();
    console.log(`[prune] Project: ${projectId}${TEAM_ID ? ` (team ${TEAM_ID})` : ''}`);

    const deployments = await listDeployments(projectId);
    if (deployments.length === 0) {
        console.log('[prune] No deployments found.');
        return;
    }

    const keep = deployments.slice(0, KEEP);
    const remove = deployments.slice(KEEP);

    console.log(`[prune] Found ${deployments.length} deployment(s); keeping the newest ${keep.length}.`);

    for (const deployment of keep) {
        console.log(`[prune]   keep   ${deployment.url || deployment.id}  (${formatDate(deployment.created)})`);
    }

    if (remove.length === 0) {
        console.log('[prune] Nothing to delete.');
        return;
    }

    for (const deployment of remove) {
        const label = `${deployment.url || deployment.id}  (${formatDate(deployment.created)})`;
        if (!APPLY) {
            console.log(`[prune]   delete ${label}  [dry run]`);
            continue;
        }

        try {
            await api(`/v13/deployments/${encodeURIComponent(deployment.uid || deployment.id)}`, { method: 'DELETE' });
            console.log(`[prune]   deleted ${label}`);
        } catch (error) {
            console.error(`[prune]   failed to delete ${label}: ${error.message}`);
        }
    }

    if (!APPLY) {
        console.log(`\n[prune] Dry run complete. Re-run with --yes to delete ${remove.length} deployment(s).`);
    }
}

main().catch((error) => {
    console.error('[prune] Error:', error.message);
    process.exit(1);
});

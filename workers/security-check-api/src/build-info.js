// Commit the live Worker was built from, shown on GET /health.
// This committed default is replaced at deploy time by scripts/write-build-info.mjs (wrangler.toml [build]),
// from Workers Builds' WORKERS_CI_COMMIT_SHA. "unknown" means the build step did not run.
export const BUILD_SHA = "unknown";

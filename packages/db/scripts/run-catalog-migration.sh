#!/usr/bin/env bash
# run-catalog-migration.sh
#
# Applies all catalog-migration SQL migrations against $DATABASE_URL and refreshes
# the code-defined catalog (packages/db/src/model-catalog/{providers,models}/*.ts)
# from the final pre-slim DB state.
#
# Order:
#   0008 → 0009 → 0010 → 0011a → 0011b → 0012   (DB still has business columns)
#       ↓
#   pnpm catalog:generate                         (snapshot the final DB state into TS files)
#       ↓
#   show diff vs committed catalog                (drift = admin edited prod between code deploy
#                                                  and migration; user must resolve before continuing)
#       ↓
#   confirm                                       (single-direction from here)
#       ↓
#   0013                                          (DROP model_provider_groups + slim platform_model_templates)
#
# All migrations 0008-0011b are now idempotent (IF EXISTS / IF NOT EXISTS guards),
# so re-running on a database where some have already applied is safe. 0012 and
# 0013 use WHERE / IF EXISTS filters that no-op on already-migrated state.
#
# Usage:
#   DATABASE_URL='postgresql://user:pass@host/db?sslmode=require' \
#     bash packages/db/scripts/run-catalog-migration.sh
#
# Optional flags:
#   --yes           Skip the final-confirmation prompt (CI / scripted runs).
#                   Initial target-DB prompt is always required.
#   --skip-regen    Don't regenerate catalog. Useful when re-running on staging
#                   where catalog was already generated and committed.
#
# Requirements: psql, pnpm, repo working directory clean (so diff is meaningful).

set -euo pipefail

# ---------------------------------------------------------------------------
# pre-flight
# ---------------------------------------------------------------------------

# Locate repo root via this script's path so the script works from any cwd.
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(cd "$SCRIPT_DIR/../../.." && pwd)"
cd "$REPO_ROOT"

SKIP_REGEN=false
AUTO_YES=false
for arg in "$@"; do
  case "$arg" in
    --skip-regen) SKIP_REGEN=true ;;
    --yes|-y)     AUTO_YES=true ;;
    *)            echo "ERROR: unknown flag '$arg'" >&2; exit 1 ;;
  esac
done

if [[ -z "${DATABASE_URL:-}" ]]; then
  echo "ERROR: DATABASE_URL is not set." >&2
  echo "Usage: DATABASE_URL='postgresql://...' bash $0" >&2
  exit 1
fi

if ! command -v psql >/dev/null 2>&1; then
  echo "ERROR: psql not found in PATH. Install postgresql-client or libpq." >&2
  exit 1
fi

if ! command -v pnpm >/dev/null 2>&1; then
  echo "ERROR: pnpm not found in PATH." >&2
  exit 1
fi

# Mask password in printed URL
masked_url=$(printf '%s' "$DATABASE_URL" | sed -E 's|(://[^:/]+):[^@]+@|\1:***@|')

cat <<EOF
========================================================================
catalog-migration: full DB cutover script
========================================================================
Target DB    : $masked_url
Repo root    : $REPO_ROOT
Skip regen   : $SKIP_REGEN

This will apply 8 migrations:
  0008  ALTER FK CASCADE → RESTRICT on model_usage + generation_tasks
  0009  DROP requires_unlock / unlock_price_usd from model_provider_groups
  0010  CREATE TABLE model_display
  0011a ADD COLUMN platform_model_templates.code
  0011b BACKFILL code + add UNIQUE + index
  0012  Extract any inline api_keys → provider_keys (pure SQL, no decrypt)
  ─── catalog regenerated from DB here ───
  0013  DROP model_provider_groups, DROP title/pending_model_unlocks,
        DROP channel_default_models, SLIM platform_model_templates
        (single-direction; requires pgdump backup if this is prod)
  ─── post-slim dashboard migrations ───
  0014  CREATE TABLE game_members + backfill from games.user_id
        (per-game collaboration model for PR3; idempotent)

EOF

if ! $AUTO_YES; then
  read -r -p "Proceed with migrations 0008–0012? [yes/N] " confirm
  if [[ "$confirm" != "yes" ]]; then
    echo "Aborted before any migration ran."
    exit 1
  fi
fi

# ---------------------------------------------------------------------------
# phase 1: migrations 0008-0012
# ---------------------------------------------------------------------------

MIGRATIONS_PRE_SLIM=(
  "0008_alter_model_fk_to_restrict.sql"
  "0009_drop_unlock_fields.sql"
  "0010_create_model_display.sql"
  "0011a_platform_model_templates_add_code.sql"
  "0011b_backfill_platform_model_templates_code.sql"
  "0012_extract_inline_api_keys.sql"
)

for migration in "${MIGRATIONS_PRE_SLIM[@]}"; do
  path="packages/db/migrations/$migration"
  if [[ ! -f "$path" ]]; then
    echo "ERROR: migration file not found: $path" >&2
    exit 1
  fi
  echo ""
  echo "--- Applying $migration ---"
  psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -X -q -f "$path"
  echo "    ok"
done

# ---------------------------------------------------------------------------
# phase 2: regenerate catalog (DB still has business columns)
# ---------------------------------------------------------------------------

if $SKIP_REGEN; then
  echo ""
  echo "--- Skipping catalog regeneration (--skip-regen) ---"
else
  echo ""
  echo "--- Regenerating catalog from DB snapshot ---"
  # generate-catalog.ts reads DATABASE_URL from env (already exported).
  pnpm --filter=@playkit/db catalog:generate

  echo ""
  echo "--- Catalog diff vs committed state ---"
  if git diff --quiet packages/db/src/model-catalog/providers/ packages/db/src/model-catalog/models/; then
    echo "No drift — committed catalog matches DB."
  else
    echo "Drift detected. Review with:"
    echo "  git diff packages/db/src/model-catalog/{providers,models}/"
    echo ""
    echo "If staging: this is expected the first time; commit the updates."
    echo "If prod: this means someone edited prod DB between code deploy and now."
    echo "         Resolve before continuing — either roll forward (commit + redeploy)"
    echo "         or revert the DB edits."
    if ! $AUTO_YES; then
      read -r -p "Continue to 0013 anyway? [yes/N] " confirm_drift
      if [[ "$confirm_drift" != "yes" ]]; then
        echo "Aborted before 0013. Catalog regeneration is in working tree; commit / revert as appropriate."
        exit 1
      fi
    fi
  fi
fi

# ---------------------------------------------------------------------------
# phase 3: final slim 0013 (single-direction)
# ---------------------------------------------------------------------------

echo ""
echo "========================================================================"
echo "About to run 0013_slim_model_tables.sql."
echo "This DROPs model_provider_groups + slims platform_model_templates."
echo "Single direction. Recovery requires the pgdump backup."
echo "========================================================================"

if ! $AUTO_YES; then
  read -r -p "Run 0013 now? [yes/N] " confirm_slim
  if [[ "$confirm_slim" != "yes" ]]; then
    echo "Aborted before 0013. Migrations 0008-0012 already applied."
    echo "Re-run this script (or apply 0013 manually) when ready."
    exit 0
  fi
fi

echo ""
echo "--- Applying 0013_slim_model_tables.sql ---"
psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -X -q -f "packages/db/migrations/0013_slim_model_tables.sql"
echo "    ok"

# ---------------------------------------------------------------------------
# phase 4: post-catalog dashboard migrations
# ---------------------------------------------------------------------------
# These are additive (no DROPs), idempotent, and decoupled from the catalog
# work. They run after 0013 so the slim catalog state is the baseline.
# Add new dashboard migrations here in order.

MIGRATIONS_POST_SLIM=(
  "0014_create_game_members.sql"   # PR3: per-game collaboration + role
)

if [[ ${#MIGRATIONS_POST_SLIM[@]} -gt 0 ]]; then
  echo ""
  echo "--- Phase 4: post-catalog dashboard migrations ---"
  for migration in "${MIGRATIONS_POST_SLIM[@]}"; do
    path="packages/db/migrations/$migration"
    if [[ ! -f "$path" ]]; then
      echo "ERROR: migration file not found: $path" >&2
      exit 1
    fi
    echo ""
    echo "--- Applying $migration ---"
    psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -X -q -f "$path"
    echo "    ok"
  done
fi

echo ""
echo "========================================================================"
echo "Done."
echo "========================================================================"
echo "platform_model_templates is now an anchor table; catalog is the source"
echo "of truth. Test the running app with a chat / image / 3d / transcription"
echo "smoke test."
echo ""
if ! $SKIP_REGEN; then
  echo "If the catalog regeneration produced changes, commit them:"
  echo "  git add packages/db/src/model-catalog/"
  echo "  git commit -m 'catalog: refresh from DB snapshot'"
fi

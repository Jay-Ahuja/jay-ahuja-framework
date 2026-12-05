#!/usr/bin/env bash
# Deploy wizard (reference, for Vercel). /deploy copies this to scripts/deploy-wizard.sh and adapts it.
# It walks YOU through the steps only you can do. Secrets go straight from your keyboard into
# Vercel's own prompt: they never pass through this script's output or through chat.
#
#   bash scripts/deploy-wizard.sh            run it
#   bash scripts/deploy-wizard.sh --dry-run  print the steps and commands, change nothing
set -euo pipefail

DRY_RUN=false
[[ "${1:-}" == "--dry-run" ]] && DRY_RUN=true
ENV_FILE="${ENV_FILE:-.env.example}"
# Only production: preview deploys must NOT share the production database.
# For previews, create a separate database later and add its variables with: vercel env add NAME preview
TARGETS=(production)

bold() { printf '\n\033[1m%s\033[0m\n' "$*"; }
info() { printf '  %s\n' "$*"; }
run() {
  # Print a command; run it unless --dry-run.
  printf '  $ %s\n' "$*"
  if [[ "$DRY_RUN" == false ]]; then "$@"; fi
}
confirm() {
  # Ask before continuing; --dry-run never waits.
  if [[ "$DRY_RUN" == true ]]; then return 0; fi
  local reply
  read -r -p "  $1 [y/N] " reply
  [[ "$reply" =~ ^[Yy]$ ]] || { echo "  Stopped. Re-run the wizard when you're ready; finished steps are safe to repeat."; exit 1; }
}

[[ -f "$ENV_FILE" ]] || { echo "No $ENV_FILE found. Run this from the project root."; exit 1; }
# Variable names from .env.example: lines like NAME=... (comments and blank lines are skipped).
# A while-read loop rather than mapfile, so it also runs on macOS's bash 3.2.
VARS=()
while IFS= read -r name; do VARS+=("$name"); done < <(grep -E '^[A-Z][A-Z0-9_]*=' "$ENV_FILE" | cut -d= -f1)

bold "Deploy wizard$([[ "$DRY_RUN" == true ]] && echo ' (dry run: nothing will change)')"
if [[ ${#VARS[@]} -gt 0 ]]; then info "Variables from $ENV_FILE: ${VARS[*]}"; else info "No variables in $ENV_FILE."; fi

bold "Step 1/5  Vercel CLI and sign-in"
if ! command -v vercel >/dev/null 2>&1; then
  info "The Vercel CLI isn't installed."
  run npm install --global vercel
fi
if [[ "$DRY_RUN" == true ]] || ! vercel whoami >/dev/null 2>&1; then
  info "Sign in (opens your browser)."
  run vercel login
fi

bold "Step 2/5  Link this folder to a Vercel project"
info "Pick your account and create a new project, or choose an existing one."
run vercel link

bold "Step 3/5  Create the production database"
info "In the Vercel dashboard: your project > Storage > Create (or use Neon / Supabase directly)."
info "Copy its connection string. You'll paste it into Vercel's own prompt in the next step, not here."
confirm "Database created and connection string copied?"

bold "Step 4/5  Production settings (secrets are typed into Vercel's prompt)"
for name in ${VARS[@]+"${VARS[@]}"}; do # empty-array safe under set -u on bash 3.2
  for target in "${TARGETS[@]}"; do
    info "$name for $target:"
    run vercel env add "$name" "$target"
  done
done
info "Check that every variable is listed (values stay hidden):"
run vercel env ls production

bold "Step 5/5  Deploy on every push to main"
info "Connects this Git repository, so every push to main deploys and every pull request gets a preview URL."
run vercel git connect || info "If that failed: Vercel dashboard > your project > Settings > Git > Connect."

bold "Done"
info "Tell Claude the wizard finished. It will push main (with your approval) and run the live smoke tests."

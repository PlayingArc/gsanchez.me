#!/usr/bin/env bash
# Publishes a cleaned copy of this repo's main branch to the public mirror
# (PlayingArc/gsanchez.me), which the site links to as its source code.
#
# Cleaning, on a fresh clone so this checkout is never touched:
#   - drops .wrangler/ (local Wrangler state, once committed by mistake; it holds local paths)
#   - drops .github/dependabot.yml, or Dependabot would open its pull requests on the mirror too
#   - rewrites personal Gmail addresses to the GitHub noreply address, in commit metadata and in
#     every file and message (an earlier version of this script spelled one out)
# then scans the result with gitleaks and refuses to push if it finds anything.
#
# The rewrite is deterministic, so rerunning it after new commits on main only adds commits
# on the mirror. Needs git-filter-repo and gitleaks on PATH (or in $TOOLS).
#
# Tools are only looked up where you say. The default used to be a folder in /tmp, where anyone on
# the machine can leave a "git" for this script to run with your keys.
#
# CI runs this after every push to main whose checks pass (.github/workflows/checks.yml). By hand:
#
#   scripts/publish-mirror.sh            # clean, scan, push
#   DRY_RUN=1 scripts/publish-mirror.sh  # clean and scan only
set -euo pipefail

SRC=${SRC:-git@github.com:PlayingArc/portfolio.git}
DEST=${DEST:-git@github.com:PlayingArc/gsanchez.me.git}
NOREPLY='133719393+PlayingArc@users.noreply.github.com'
PERSONAL='[A-Za-z0-9._%+-]+@gmail\.com'
[[ -z ${TOOLS:-} ]] || PATH="$TOOLS:$PATH"

for bin in git-filter-repo gitleaks; do
  command -v "$bin" >/dev/null || { echo "missing $bin (put it on PATH or in \$TOOLS)" >&2; exit 1; }
done

work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT

git clone --quiet --single-branch --branch main "$SRC" "$work/repo"
cd "$work/repo"

git log --all --format='%ae%n%ce' | sort -u | { grep -E "^$PERSONAL\$" || true; } | sed "s/.*/<$NOREPLY> <&>/" >"$work/mailmap"
echo "regex:$PERSONAL==>$NOREPLY" >"$work/replace"

git filter-repo --quiet --force \
  --path .wrangler/ --path .github/dependabot.yml --invert-paths \
  --mailmap "$work/mailmap" --replace-text "$work/replace" --replace-message "$work/replace"

# grep -c reads to the end: with -q it stops at the first match, git dies of SIGPIPE, and pipefail
# would turn "found" into "not found".
if git log --all -p --text --format='%ae%n%ce%n%B' | grep -cE "$PERSONAL" >/dev/null; then
  echo "personal email still in history; not pushing" >&2
  exit 1
fi
gitleaks git --no-banner --redact --log-opts=--all .

if [[ -n ${DRY_RUN:-} ]]; then
  echo "clean: $(git rev-list --count HEAD) commits, head $(git rev-parse --short HEAD) (dry run, not pushed)"
  exit 0
fi

git push --force "$DEST" main:main
echo "published $(git rev-parse --short HEAD) to $DEST"

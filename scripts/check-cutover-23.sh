#!/usr/bin/env bash
# Build and reverse only in a temporary directory. Never update Pages.
set -euo pipefail
umask 077
skid=$(realpath "${1:?Skidmatch checkout}")
base=$(git rev-parse origin/main)
git merge-base --is-ancestor "$base" HEAD
git diff --exit-code "$base" -- index.html vendor
dir=$(mktemp -d /tmp/skid-cutover.XXXXXXXX)
mkdir "$dir/original" "$dir/trial"
git archive "$base" | tar -xf - -C "$dir/original"
cp -a "$dir/original/." "$dir/trial/"
cmp index.html "$dir/original/index.html"
node scripts/build-pages-23.mjs "$skid" "$dir/candidate"
for f in skidmatch21.css skidmatch21.mjs;do test ! -e "$dir/trial/$f";done
cmp "$dir/candidate/vendor/supabase-2.120.0.umd.js" "$dir/original/vendor/supabase-2.120.0.umd.js"
(
 cd "$dir/trial"
 git init -q
 git add -f index.html
 git -c user.name=Codex -c user.email=codex@localhost commit -qm base
 cp "$dir/candidate/"{index.html,skidmatch21.css,skidmatch21.mjs} .
 git add -f index.html skidmatch21.css skidmatch21.mjs
 git diff --cached --binary >"$dir/integrate.patch"
 git apply --reverse --index "$dir/integrate.patch"
 git apply --index "$dir/integrate.patch"
 cmp index.html "$dir/candidate/index.html"
 git apply --reverse --index "$dir/integrate.patch"
)
diff -qr --exclude=.git "$dir/original" "$dir/trial"
echo "Verified forward and reverse patch against $base in $dir"

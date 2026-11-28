#!/usr/bin/env bash
# Put the two games into www/ as ONE app bundle (ship round 8).
#   HOUSE=/path/to/house-next  COUCH=/path/to/game-next  tools/assemble.sh
# The house is the app's first page (www/index.html); Couch World lives beside it in www/couch/ and the two open each
# other with plain relative links. Both are STORE builds: no ready-made pair, no real names, saves under "tth.".
# Always link to a file name (index.html): inside the app a folder link would open the house again.
set -euo pipefail
APPDIR="$(cd "$(dirname "$0")/.." && pwd)"
HOUSE="${HOUSE:-/mnt/project-files/house-next}"; COUCH="${COUCH:-/mnt/project-files/game-next}"
( cd "$HOUSE" && VITE_STORE=1 VITE_APP=1 VITE_JUMPER=couch/index.html npx vite build --outDir dist-app --emptyOutDir >/dev/null )
( cd "$COUCH" && VITE_STORE=1 VITE_APP=1 VITE_HOUSE=../index.html npm run build -- --outDir dist-app --emptyOutDir >/dev/null )
rm -rf "$APPDIR/www"; mkdir -p "$APPDIR/www/couch/assets"
cp -r "$HOUSE/dist-app/." "$APPDIR/www/"
rm -f "$APPDIR/www/face-keira.jpg" "$APPDIR/www/face-mila.jpg"          # the store rule: the family's faces stay out
cp "$COUCH/dist-app/keira.html" "$APPDIR/www/couch/index.html"
# Couch World's page and everything it loads; the old jumper page and the workshop stay out
for f in "$COUCH"/dist-app/assets/*; do case "$(basename "$f")" in workshop-*) ;; *) cp "$f" "$APPDIR/www/couch/assets/";; esac; done
du -sh "$APPDIR/www" | sed 's/^/bundle: /'

#!/bin/sh
# Publie le dernier commit local sur https://nasmo-elite.github.io/frio/
# N'envoie que les fichiers de la carte : ni l'historique de travail, ni les anciens rapports de docs/.
# Les prix et la disponibilité changés par le propriétaire dans admin.html restent ceux du site.
set -e
cd "$(dirname "$0")/.."
remote=${FRIO_REMOTE:-https://github.com/nasmo-elite/frio.git}
message=$(git log -1 --format=%B)
parent=$(git ls-remote "$remote" refs/heads/main | cut -f1)
[ -z "$parent" ] || git fetch -q "$remote" main
export GIT_INDEX_FILE="$(git rev-parse --absolute-git-dir)/index-publication"
travail="$GIT_INDEX_FILE-catalogue"
trap 'rm -f "$GIT_INDEX_FILE" "$travail".*' EXIT
rm -f "$GIT_INDEX_FILE"
git read-tree HEAD
git rm -r -q --cached --ignore-unmatch docs/screenshots 'docs/*.md' ':!docs/reference'
if [ -n "$parent" ]; then
  git show "$parent:catalog.js" > "$travail.site"
  git show HEAD:catalog.js > "$travail.local"
  awk '
    function champ(nom) { return match($0, "\"" nom "\": [^,}]+") ? substr($0, RSTART, RLENGTH) : "" }
    { id = champ("priceDZD") == "" ? "" : champ("id") }
    NR == FNR { if (id != "") { prix[id] = champ("priceDZD"); dispo[id] = champ("available") } next }
    id in prix {
      if (champ("priceDZD") != prix[id] || champ("available") != dispo[id]) print "gardé du site : " id ", " prix[id] ", " dispo[id] > "/dev/stderr"
      sub(/"priceDZD": [^,}]+/, prix[id]); sub(/"available": [^,}]+/, dispo[id])
    }
    { print }' "$travail.site" "$travail.local" > "$travail.publie"
  git update-index --cacheinfo "100644,$(git hash-object -w --no-filters "$travail.publie"),catalog.js"
fi
tree=$(git write-tree)
commit=$(printf '%s\n' "$message" | git commit-tree "$tree" ${parent:+-p "$parent"})
[ "$1" = "--essai" ] && { git ls-tree -r --name-only "$commit"; exit 0; }
git push "$remote" "$commit:refs/heads/main"

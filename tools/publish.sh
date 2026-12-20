#!/bin/sh
# Publie le dernier commit local sur https://nasmo-elite.github.io/frio/
# N'envoie que les fichiers de la carte : ni l'historique de travail, ni les anciens rapports de docs/.
set -e
cd "$(dirname "$0")/.."
remote=https://github.com/nasmo-elite/frio.git
message=$(git log -1 --format=%B)
export GIT_INDEX_FILE="$(git rev-parse --absolute-git-dir)/index-publication"
rm -f "$GIT_INDEX_FILE"
git read-tree HEAD
git rm -r -q --cached --ignore-unmatch docs/screenshots 'docs/*.md' ':!docs/reference'
tree=$(git write-tree)
rm -f "$GIT_INDEX_FILE"
unset GIT_INDEX_FILE
parent=$(git ls-remote "$remote" refs/heads/main | cut -f1)
[ -z "$parent" ] || git fetch -q "$remote" main
commit=$(printf '%s\n' "$message" | git commit-tree "$tree" ${parent:+-p "$parent"})
[ "$1" = "--essai" ] && { git ls-tree -r --name-only "$commit"; exit 0; }
git push "$remote" "$commit:refs/heads/main"

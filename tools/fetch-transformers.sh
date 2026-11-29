#!/usr/bin/env bash
# 1.7.3 : transformers.js (Hugging Face, licence Apache 2.0) pour les sous-titres instantanés : la version navigateur
# est prise dans le paquet npm officiel au moment de la construction (pas gardée dans le dépôt).
# Usage : tools/fetch-transformers.sh [dossier assets/transformers]
set -euo pipefail
OUT="${1:-assets/transformers}"; VER=4.3.2
[ -s "$OUT/transformers.web.min.js" ] && exit 0
T=$(mktemp -d); trap 'rm -rf "$T"' EXIT
( cd "$T" && npm pack "@huggingface/transformers@$VER" --silent >/dev/null && tar xzf huggingface-transformers-$VER.tgz )
mkdir -p "$OUT"; cp "$T/package/dist/transformers.web.min.js" "$OUT/"; cp "$T/package/LICENSE" "$OUT/LICENSE"
echo "transformers.js $VER → $OUT"

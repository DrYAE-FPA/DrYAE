#!/usr/bin/env bash
# Lance les tests de DrYAE (Electron + Playwright, écran virtuel) et échoue si une ligne « ÉCHEC » apparaît.
# Utilisé par GitHub Actions (.github/workflows/tests.yml) et à la main : ./tools/run-tests.sh
set -u
cd "$(dirname "$0")/.."
# les tests du traducteur de scans regardent le texte envoyé à un faux traducteur : ils gardent le traducteur des réglages
export DRYAE_SCAN_TR=settings DRYAE_NO_BUGASK=1
TESTS="${TESTS:-v168start v169dl v169tor v169bm v169a11y v169priv v169tabs v169pdf v169scan2 v169scan3 v169fr v170work v170open v170adtab v170lecture v170crlf v170extsw v170win v170localmt v170bd v171lex v171glogin v171longtr v171lights v171tabdrag v171doclights v171pdfopen v171empty v171torrentport v171bugs v172turbo v172menu v171export v171taddtorrent v171imgopen v172pairs v172scans v172scans2 v172home v172reports v172scanbugs v172textpage v172ytauto v172tiktok v172tabsound v172menuscroll v172media v173media v173formats v173follow v173side v173yt v173scanpick v173erase v174pdf v174pdf2 v175sec v175bench v174fix v174rec v175perso v175perso2 v175exe v175logo v175seed v175resume v175export v175nav v175news v175rail v175dlwin v175default v175close v175hl v175seq}"
fail=0
for t in $TESTS; do
  echo "::group::$t"
  out=$(timeout 300 xvfb-run -a node "test/$t.test.js" 2>&1); code=$?
  echo "$out" | grep -E "^(OK|ÉCHEC)|Error" || true
  if [ $code -ne 0 ] || echo "$out" | grep -q "^ÉCHEC"; then echo "✗ $t"; fail=1; else echo "✓ $t"; fi
  echo "::endgroup::"
done
exit $fail

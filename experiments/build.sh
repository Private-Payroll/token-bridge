#!/bin/sh
# Compiles one design's contracts, makes the verifier keys that the local tests compare, and prints every circuit's size.
# Usage: ./build.sh mpc-custody-contracts|lockbox-contracts [compile|keys|sizes]. With no step it does all three.
# The keys take some minutes: "./build.sh lockbox-contracts keys" resumes where it stopped.
# Needs the Compact 0.37.0 tools (compactc and zkir-v3): set COMPACT_TOOLS to the folder they were unpacked in.
set -eu
cd "$(dirname "$0")"
: "${COMPACT_TOOLS:?set COMPACT_TOOLS to the folder that holds compactc and zkir-v3}"
design=${1:?name the folder: mpc-custody-contracts or lockbox-contracts}
[ "$("$COMPACT_TOOLS/compactc" --version | cut -d' ' -f1)" = 0.37.0 ] || { echo "this needs compactc 0.37.0" >&2; exit 1; }

# Sig Network's published Compact module: one file of their package is used, and its hash is checked.
module=build/lib/@sig-net/midnight/src/Signet.compact
if [ ! -f "$module" ]; then
  mkdir -p build/package "$(dirname "$module")"
  npm pack --silent --pack-destination build/package @sig-net/midnight@0.27.0 > /dev/null
  tar -xzf build/package/sig-net-midnight-0.27.0.tgz -C build/package package/src/Signet.compact
  cp build/package/package/src/Signet.compact "$module"
fi
node -e 'const h = require("crypto").createHash("sha256").update(require("fs").readFileSync(process.argv[1])).digest("hex");
  if (h !== "b406d3909f222b5d048fb2113548900478810167e0a0b932133b0bbf22a9b996") { console.error("Signet.compact is not the 0.27.0 file"); process.exit(1); }' "$module"
export COMPACT_PATH="$PWD/build/lib"

compile() {
  for c in shared/mocks/signer shared/mocks/attestations "$design/ethereum/requester" "$design/ethereum/token" "$design/tron/requester" "$design/tron/token"; do
    "$COMPACT_TOOLS/compactc" --skip-zk "$c.compact" "build/$c"
  done
}

# Only called contracts are compared by key. The prover keys are up to 220 MB each and no proof is made here, so they are discarded.
key() {
  out="build/keys/$1/$2.verifier"
  if [ "$out" -nt "build/$1/zkir/$2.zkir" ]; then return; fi
  mkdir -p "build/keys/$1"
  "$COMPACT_TOOLS/zkir-v3" compile "build/$1/zkir/$2.zkir" /dev/null "$out.part" > /dev/null 2>&1
  mv "$out.part" "$out"
}

keys() {
  key shared/mocks/signer signBidirectional
  for n in ethereum tron; do
    case "$design:$n" in
      mpc-custody-contracts:ethereum) called="requestCredit reclaimDeposit openPayoutAddress withdraw resubmitWithdrawal" ;;
      mpc-custody-contracts:tron) called="requestCredit reclaimDeposit openPayoutAddress withdraw resubmitWithdrawal" ;;
      *) called="requestCredit withdraw resubmitWithdrawal" ;;
    esac
    for c in $called; do key "$design/$n/token" "$c"; done
  done
}

sizes() {
  for z in ethereum/requester ethereum/token tron/requester tron/token; do
    for f in "build/$design/$z"/zkir/*.zkir; do
      size=$("$COMPACT_TOOLS/zkir-v3" mock-compile "$f" 2>&1 | sed -n 's/.*(k=\([0-9]*\), rows=\([0-9]*\)).*/\2 rows, k \1/p')
      echo "$z $(basename "$f" .zkir): $size"
    done
  done
}

if [ $# -eq 1 ]; then compile; keys; sizes; else "$2"; fi

#!/bin/sh
# The container always serves its own fictional fixture with a separate DKG home.
set -eu
umask 077
export DKG_HOME="$(mktemp -d)"
cp /app/ops/local-node.json "$DKG_HOME/config.json"
export DKG_API_URL=http://127.0.0.1:19721 ZOTERO_DKG_DEMO_GRAPH=zotero-demo
export ZOTERO_DKG_DEMO_PUBLIC=1 ZOTERO_DKG_DEMO_PORT="${PORT:-8787}"
/opt/dkg/node_modules/.bin/dkg start --foreground &
daemon=$!
demo=
cleanup() {
  if [ -n "$demo" ]; then kill "$demo" 2>/dev/null || true; fi
  kill "$daemon" 2>/dev/null || true
}
trap cleanup EXIT
trap 'exit 143' INT TERM
i=0
until node --input-type=module -e 'const r=await fetch(process.env.DKG_API_URL+"/api/status",{signal:AbortSignal.timeout(1000)}); if(!r.ok) process.exitCode=1;' >/dev/null 2>&1; do
  kill -0 "$daemon" 2>/dev/null || exit 1
  i=$((i+1)); [ "$i" -lt 60 ] || exit 1
  sleep 1
done
export DKG_AUTH_TOKEN="$(awk 'NF && /^[[:space:]]*#/ == 0 {print; exit}' "$DKG_HOME/auth.token")"
node --input-type=module - <<'NODE'
const r=await fetch(process.env.DKG_API_URL+'/api/context-graph/create',{
 method:'POST',headers:{Authorization:'Bearer '+process.env.DKG_AUTH_TOKEN,'Content-Type':'application/json'},
 body:JSON.stringify({id:process.env.ZOTERO_DKG_DEMO_GRAPH,name:'Fictional Zotero fixture'}),
 signal: AbortSignal.timeout(15000),redirect:'error',
});
if(!r.ok) throw new Error('Fixture project creation failed (HTTP '+r.status+')');
NODE
node /app/src/demo.mjs &
demo=$!
wait "$demo"

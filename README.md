# Zotero DKG

Review a Zotero bibliography as a versioned, citable snapshot before handing it to a research agent. The CLI imports an **explicitly exported CSL JSON collection** into a single DKG v10 Context Graph's private Working Memory. It does not call Zotero, share to peers, publish on-chain, or use a model.

## Quick start

Requirements: Node.js 22+, a running local DKG v10 node, and an existing project. From Zotero choose **Export Collection → CSL JSON**. Try the fictional sample first:

```sh
node src/cli.mjs preview --file fixtures/reading-list.json --label "Demo library"
node --test
```

To compare two exports without talking to the node:

```sh
node src/cli.mjs diff --before older.json --file newer.json --label "Lab reading list"
```

Set `DKG_AUTH_TOKEN` in your local shell per the [DKG node instructions](https://github.com/OriginTrail/dkg/blob/main/packages/cli/skills/dkg-node/SKILL.md). Do not include it in a project file, command history, log, or screenshot. The API must be on loopback (`http://127.0.0.1:9200` by default, or override via `DKG_API_URL`).

```sh
node src/cli.mjs import --file fixtures/reading-list.json --label "Demo library" --graph YOUR_PROJECT_ID
node src/cli.mjs read --snapshot DIGEST_FROM_IMPORT --graph YOUR_PROJECT_ID
```

The import command returns an assertion name, snapshot identifier and verified triple count. It verifies read-back from the same project and assertion. The exact same normalized export returns `unchanged: true` with no writes; changed metadata gets a new immutable-by-convention snapshot, without deleting older ones. Prefer providing just one collection per file. Conflicting normalized duplicate DOIs are rejected in preview rather than arbitrarily selecting a winner.

**Data policy:** Imports only title, type, author names and order, publication date, venue, and DOI by default. Notes, attachments, abstracts, tags, Zotero credentials and filesystem paths are not imported. `--include-urls` optionally adds HTTP(S) bibliographic links after dropping credentials, query strings and fragments (check the remaining paths with preview). The app never resolves these links. Preview and diff are entirely offline.

See [design brief](docs/DESIGN.md) for promotion, limitations, and agent workflow.

## Local live demo

With the same local node settings, set `ZOTERO_DKG_DEMO_GRAPH` to a project you created **for the fictional fixture only** and run `node src/demo.mjs`. Open `http://127.0.0.1:8787`. The demo imports only its bundled data at startup; its read-only receipt endpoint queries the actual node on each request. It cannot select or upload a user's collection. It binds to loopback and is not a publicly hosted demo.

For the opt-in real-node smoke test, set `ZOTERO_DKG_TEST_GRAPH` to a separate
disposable local project and run `node docs/live-smoke.mjs`. It creates two
synthetic private snapshots and does not clean up or delete any data.

## Container distribution

The manual **Build and attest Docker release** workflow tests the container
against a local DKG v10.1.3 node, pushes the tested image to GHCR, and attaches
a GitHub Actions build attestation. Use the digest from the registry entry,
not a floating tag. Verify with:

```sh
gh attestation verify "oci://ghcr.io/hanzxrr/zotero-dkg@$DIGEST" \
  --repo hanzxrr/zotero-dkg
```

Run the fictional demo locally with:

```sh
docker run --rm -p 127.0.0.1:8787:8787 "ghcr.io/hanzxrr/zotero-dkg@$DIGEST"
```

For an offline CLI preview, add `--entrypoint node` before the image name
and `/app/src/cli.mjs preview --file /app/fixtures/reading-list.json --label Example`
after it. To work with your own collection and local DKG instance on macOS,
use the native quick start above so the integration and node share loopback.

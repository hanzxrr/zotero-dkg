# Registry handoff (not submitted)

- Program: [OriginTrail DKG v10 Round 1](https://github.com/OriginTrail/dkg/blob/main/docs/active-now/dkg-v10-bounty.md)
- Registry: [OriginTrail/dkg-integrations](https://github.com/OriginTrail/dkg-integrations)
- Draft registry title: `Add Zotero DKG [cfi-dkgv10-r1]`
- Draft entry: `docs/registry-entry.draft.json`

Before opening the registry PR, confirm the maintainer and their six-month
support window, publish the source repository, publish a reproducible package
with provenance from that repository, and make the sample-only live demo
reachable by reviewers. Then replace the draft commit, repository, maintainer,
package version, design URL and demo URL with verified values. Never expose the
node API or a DKG bearer token on the public demo. Put HTTPS in front of the
sample-only app and proxy only its two read routes. Keep the daemon loopback-only.
Recheck the open round status and its public registry before submitting.

Validated locally against DKG v10.1.3 (edge node with mock chain, no relays):
10 automated tests passed; native API import and exact read-back returned 30
triples for two fictional works; replay did not rewrite; a revised import
preserved the previous snapshot; the live HTTP demo returned a receipt from the
node and refused POST. No public DKG submission, package publication, GitHub PR
or mainnet action was performed.

## Release preparation

The intended public repo is `hanzxrr/zotero-dkg`. Run the tests there before
staging the npm package; the included `npm-stage.yml` is manual and only stages
on the default branch of that repository. It needs npm authentication or a
trusted publisher configuration, plus the npm account holder's review before
publication. Never add a token to the repository, release notes, or issue.

The Dockerfile runs a dedicated mock-chain fixture node and exposes only the
read-only demo app. The verified local node did not need public credentials.
The Docker image and public hosting still need a deployment smoke test; do not
submit the draft registry entry until the public demo receipt opens without
authentication and the npm version has verified provenance.

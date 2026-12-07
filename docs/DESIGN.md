# Zotero DKG: a reviewable bibliography handoff

## Problem and user

A lab's bibliography usually changes between research runs. An assistant reading a pile of PDFs cannot tell which version of the reading list a claim was based on or whether a corrected citation replaced its predecessor. Zotero DKG gives a researcher and their agents a deliberately scoped bibliographic snapshot, not a mirror of an entire personal library. An agent can run the CLI, keep the project and assertion identifiers, and cite the precise record in that snapshot. No proprietary service is required.

## Data model

A user exports a collection in CSL JSON and chooses a Context Graph. Preview shows the exact normalized payload; diff lists additions, removals and field changes between exports without network access. DOI-normalization deduplicates equivalent records; a deterministic bibliographic fingerprint is used without a DOI. Zotero's transient export IDs are not treated as global identifiers. A DOI-less metadata correction can appear as a remove/add in a diff.

A canonical, sorted representation of the approved bibliographic metadata plus its collection label defines a SHA-256 digest. Each snapshot has a stable root IRI, and each member has a snapshot-specific IRI and a PROV-O specialization link to the work's stable identifier. The model uses Dublin Core and Schema.org fields (including ordered author nodes) and distinguishes the source's identifiers from DKG UALs. The digest attests to the normalized import, not the authenticity or contents of an article.

## DKG operations and authority

This CLI calls the supported HTTP API directly. It checks that the local node is v10, creates a named Knowledge Asset draft inside the selected, already-existing Project, writes known RDF triples into Working Memory only, and reads back that exact draft. An existing populated draft must match; mismatched existing data is not replaced. A replay of matching data performs reads only. There is no registration, finalization, deletion, SHARE, or PUBLISH route. The program accepts only loopback HTTP, refuses redirects, never logs the bearer token or sends telemetry, and does not fetch remote source URLs. Site and package credentials are not needed for the runtime.

## Promotion path

The initial use case is an LLM Wiki / autoresearch agent grounding summaries in one reviewed Zotero snapshot. A researcher can review the delta and publish a **separate deliberately selected** collection snapshot in Working Memory. A designated Curator can then use the node's ordinary UI/CLI to review and explicitly seal/share that draft into Shared Working Memory. The operator controls the project and access; a local import or a successful read-back is not consent to share. If later publication is justified, the Curator can publish the shared draft into Verifiable Memory under the DKG's rules and record the returned UAL as an external receipt. This integration does not mint or claim a UAL. A context oracle can key inputs on the scoped dataset digest, work IDs, collection membership and ordered authors, allowing it to cite a stable snapshot without relying on raw file paths or an agent's private memory.

## Limits

Version 0.1 is one-shot import, not background sync: users control when they export, diff, and import. It does not parse attachments, import notes, verify article claims, or infer similarity between corrected DOI-less titles. Large exports must be split. A named maintainer and ongoing support commitment are required separately for bounty submission.

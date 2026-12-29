# SIMGRAB research engine — implementation contract

## Product objective

SIMGRAB is a researcher-only protocol and retrieval laboratory inside Learn with Simrah. The objective is realistic, reproducible observation of publicly accessible HTTP(S) resources and authorised test resources, not a deliberately weakened demo.

## Research capabilities

- HTTP method and response inspection: GET, HEAD, status, redirect chain, final URL, timing, content type/length, validators, cache and range headers.
- Retrieval experiments: streaming, retry, cancellation, resume with validated byte ranges and validators, and segmented transfer experiments where the server demonstrably supports ranges.
- Media research: HLS and DASH manifest parsing, variant/representation inventory, segment references, live/VOD indicators and protection metadata. No decryption or circumvention of protected streams.
- Comparative runs: repeatable test profiles, captured request/response metadata, throughput and timing summaries, and exportable experiment records.
- Browser compatibility: native browser mode with clear CORS limitations; controlled server-gateway mode for approved targets.

## Access control

The browser UI check is presentation only and is never an authorization boundary. Every gateway and experiment API must authenticate the session server-side and verify a trusted researcher entitlement stored or derived server-side. The server must not trust role fields supplied by the browser.

Until an administrator-managed researcher entitlement is implemented and tested, the server gateway must remain disabled. Existing admin access may be used for administration, but must not silently grant broad network-fetch capability.

## Network safety requirements

The gateway must not become an unrestricted proxy. Before any outbound connection it must:
- accept only HTTP and HTTPS and reject URL credentials;
- enforce approved ports and explicit request/response size and time limits;
- resolve DNS and reject loopback, private, link-local, multicast, reserved and otherwise non-public addresses for IPv4 and IPv6;
- pin the validated address for the actual connection to prevent DNS rebinding;
- revalidate every redirect target and cap redirect depth;
- reject ambiguous or unsafe IP representations;
- avoid forwarding browser cookies or arbitrary credentials;
- apply per-user concurrency, rate and byte quotas;
- record the researcher, target, experiment ID, timestamps, outcome and byte counts.

A controlled-target allowlist should support private lab endpoints only when an administrator explicitly registers them and the gateway has a separately configured network policy. Public-target mode and private lab mode must be distinct.

## Transfer correctness

Resume is valid only when the server returns 206 and Content-Range begins at the exact requested offset. Prefer If-Range with a strong ETag; use Last-Modified only as a weaker validator. If the validator changes, the range is ignored, or the representation encoding makes offsets ambiguous, stop and require a clean restart. Never append a full 200 response to a partial file.

Segmented transfer must verify each segment's requested and returned range, validator consistency, total length, and exact byte count before assembly. It must be opt-in per experiment and limited by a conservative concurrency cap.

## Data and privacy

Persist experiment metadata and metrics, not downloaded content by default. Content capture must be an explicit researcher choice for authorised test data, with retention limits and deletion controls. Never store credentials or sensitive request headers in experiment logs; redact them.

## Delivery gates

1. Inspect and document existing authentication, researcher onboarding and database migration conventions.
2. Implement server-side researcher entitlement and tests; deny by default.
3. Implement the outbound network policy and SSRF regression tests before enabling gateway requests.
4. Implement a bounded streaming gateway with cancellation and audit records.
5. Correct and test browser streaming, resume and cancellation behaviour.
6. Add range-segment experiments and HLS/DASH analysis with protected-content boundaries.
7. Add reproducible experiment export and admin controls.
8. Run unit, integration and browser tests; verify package/update installation on a staging copy before release.

## Current known limitations

The existing SIMGRAB view is browser-only and its researcher check is client-side. Browser CORS rules still apply. Its queue, pause/resume and manifest parsing have not yet passed automated or browser integration tests. It must not be described as production-ready or exposed as a secure gateway until the delivery gates above pass.

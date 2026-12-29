# SIMGRAB research engine — implementation contract

## Product objective

SIMGRAB is a researcher-only protocol and retrieval laboratory inside Learn with Simrah. The objective is realistic, reproducible observation of publicly accessible HTTP(S) resources and authorised test resources, not a deliberately weakened demo.

## Research capabilities

- HTTP method and response inspection: GET, HEAD, status, redirect chain, final URL, timing, content type/length, validators, cache and range headers.
- Retrieval experiments: streaming, retry, cancellation, resume with validated byte ranges and validators, and segmented transfer experiments where the server demonstrably supports ranges.
- Media research: HLS and DASH manifest parsing, variant/representation inventory, segment references, live/VOD indicators and protection metadata. No decryption or circumvention of protected streams.
- Comparative runs: repeatable test profiles, captured request/response metadata, throughput and timing summaries, and exportable experiment records.
- Browser compatibility: native browser mode with clear CORS limitations; an authenticated server gateway for public HTTP(S) targets where browser CORS prevents inspection.

## Access control

The browser UI check is presentation only and is never an authorization boundary. Every gateway and experiment API must authenticate the session server-side and verify a trusted researcher entitlement stored or derived server-side. The server must not trust role fields supplied by the browser.

The current gateway uses the same server-side researcher profile and research-feature checks as the existing Academic Research API. Administrators can inspect audit records. Administrator access is explicit and does not grant arbitrary network access: destination and transfer policies still apply.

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
- record the researcher, target hostname, method, response status, elapsed time, outcome and byte count without storing request credentials or full query strings.

The current gateway intentionally supports public targets only. Private lab endpoints are not enabled. A future private-lab mode must use an administrator-managed allowlist and a separately configured network policy; it must never be inferred from a researcher-supplied URL.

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

The server gateway is implemented but has not yet passed CI or live security testing. Quotas are process-local and therefore need shared enforcement if the deployment runs multiple Node workers. The gateway only supports public HTTP(S) destinations and a narrow request-header allowlist; it does not forward credentials. The browser queue, pause/resume and manifest parser also remain unverified in real browsers. Do not deploy this branch until the regression suite and staging checks pass.

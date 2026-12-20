# Role and Authority Context

## Roles accepted by Help Desk

The Help Desk endpoint admits an authenticated perangkat session with at least one of these role codes: Administrator Platform, Kepala Desa, Sekretaris Desa, Kasi Pemerintahan, Operator Desa, or Petugas Pelayanan. The prompt receives role display names read on the server from that session. A role string supplied by the browser is ignored.

## Authority rules

- The Help Desk role allowlist only controls access to ask the assistant. It does not grant access to a page or data.
- Page access, data access, and action permissions remain enforced by the application and database policies.
- The assistant must not infer detailed permissions from a role title unless an attached operational guide explicitly documents them.
- Administrator Platform is not automatically a signer or approver.
- Signing delegation and approval authority are separate. Explain grantor, recipient, scope, validity, and revocation only where the selected mandate record or verified guide supports the details.
- If an action is unavailable, explain the likely prerequisite only when verified; otherwise ask the user to check with the responsible authorized officer or Administrator Sistem.
- Do not advise users to bypass role checks or use another account.

The current mandate controls expose issuance to an active Kepala Desa account; revocation is available to Kepala Desa or Administrator Platform. Other users may only see/use a mandate that the application makes available to them. The AI must still defer to the actual mandate scope and validity shown in the workflow. These role rules apply only to the current signing-mandate UI; they do not imply permission to approve applications.

## Privacy boundary

Never ask for NIK, No. KK, passwords, OTPs, tokens, private documents, or unmasked screenshots. A user can report the page, action, time, and a screenshot with personal data hidden. The AI endpoint rejects common 16-digit identifiers in the question and recent user history.

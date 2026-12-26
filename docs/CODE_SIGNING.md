# Code Signing

Bazar Ledger installers currently build **unsigned** on Linux, macOS, and
Windows (release workflow dispatch run 51915926982 proved all three build).
Unsigned macOS builds show a Gatekeeper warning and unsigned Windows builds
show a SmartScreen warning. The release workflow is already wired for signing:
it activates automatically when the GitHub secrets below exist, and keeps
building unsigned when they do not. No certificate or secret is ever committed
to this repository.

Signing itself is blocked on the owner providing the accounts/certificates
below (recorded as BLK-012 in `project-management/BLOCKERS.md`).

## macOS signing + notarization

Requires a paid Apple Developer Program membership.

1. In the Apple Developer portal, create a **Developer ID Application**
   certificate and export it from Keychain Access as a `.p12` file with a
   password.
2. Create an app-specific password for the Apple ID used for notarization.
3. Add these GitHub repository secrets
   (Settings → Secrets and variables → Actions):
   - `APPLE_CERTIFICATE` — base64 of the `.p12` file
     (`base64 -i certificate.p12 | pbcopy`)
   - `APPLE_CERTIFICATE_PASSWORD` — the `.p12` export password
   - `APPLE_SIGNING_IDENTITY` — e.g.
     `Developer ID Application: Your Name (TEAMID)`
   - `APPLE_ID` — Apple ID email used for notarization
   - `APPLE_PASSWORD` — app-specific password (not the account password)
   - `APPLE_TEAM_ID` — 10-character Apple Developer team ID
4. Run the Release workflow manually. The macOS job logs
   "macOS signing secrets found" and Tauri signs + notarizes the universal
   `.dmg`. Verify with `spctl -a -vv "Bazar Ledger.app"` on a Mac.

## Windows signing

Requires a code-signing certificate (OV or EV) from a public CA, exported as
a `.pfx` file. EV certificates are usually issued on a hardware token or
cloud HSM; if the CA cannot export a `.pfx`, use their cloud-signing action
instead and adapt the workflow step.

1. Add these GitHub repository secrets:
   - `WINDOWS_CERTIFICATE` — base64 of the `.pfx` file
     (`[Convert]::ToBase64String([IO.File]::ReadAllBytes("cert.pfx"))`)
   - `WINDOWS_CERTIFICATE_PASSWORD` — the `.pfx` password
2. Run the Release workflow manually. The Windows job imports the certificate
   into the runner's certificate store, generates
   `src-tauri/tauri.windows.conf.json` (git-ignored, CI-only) with the
   certificate thumbprint, SHA-256 digest, and a DigiCert timestamp URL, then
   builds signed `.msi`/NSIS installers. Verify with
   `Get-AuthenticodeSignature` in PowerShell.

## Linux

Linux packages (AppImage/deb/rpm) are not code-signed by default; publish
SHA-256 checksums with each release instead.

## After adding secrets

1. Dispatch the Release workflow and confirm all three jobs pass with the
   "signing secrets found" log lines on macOS/Windows.
2. Install the signed artifacts on real macOS/Windows machines and confirm no
   Gatekeeper/SmartScreen warning appears.
3. Update `project-management/BLOCKERS.md` BLK-012 and
   `docs/RELEASE_CHECKLIST.md` with the run ID and verification evidence.

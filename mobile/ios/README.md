# BeautyBoss iPhone prototype (not for store submission)

This SwiftUI prototype is separate from the live web app. By default it uses fixed examples, local demo history, native sharing and a demo Pro switch. No network requests or payments are made in demo mode.

## Open on macOS
With Xcode and XcodeGen available, run `xcodegen generate` in `mobile/ios`, open the generated BeautyBoss.xcodeproj, select an iOS 17+ simulator and run. Use a temporary local identifier; simulator testing does not need paid signing. Xcode is unavailable in the current environment: compilation and device behavior remain unverified.

## Optional connected staging build
The native client implements email OTP request and verification, session-based account refresh, six-tool generation, Pro history, native share, logout and a per-request AI disclosure/consent switch. It uses HTTPS, an ephemeral cookie session, rejects redirects and does not contain server secrets or payment endpoints. The server continues to enforce membership and quota. Sessions are intentionally not persisted across app launches in this prototype.

Before opting in, provision and verify a **dedicated isolated staging backend** using separate Supabase data/auth, test Stripe and a limited AI budget. A Vercel preview alone is not sufficient: the current API may share account, usage and history storage with production. Do not use the existing live app or any of its deployment aliases. No staging backend has been provisioned or authorized by this change.

Set `INFOPLIST_KEY_BeautyBossStagingOrigin` in project.yml to the isolated HTTPS origin (no path/query/credentials), regenerate the project, and use a test email. A blank or invalid setting keeps demo mode; two known public live hostnames are explicitly refused, but the developer must still verify that any other hostname is genuinely isolated. Do not put credentials in the URL or app bundle. No purchase UI is available in connected mode.

## Test gates (pending actual simulator/device)
- Confirm demo mode makes no network requests.
- Verify email OTP request/verification, cookie session, invalid and expired code handling, refresh, logout and relaunch.
- Free user: four core tools only; quota exhaustion correctly enforced. Pro test user: six tools and server history; cancellation or downgrade removes access after refresh.
- Confirm AI consent prevents generation until enabled, and verify a test prompt/result without personal data.
- Confirm redirects and invalid server responses are rejected; no sensitive information in logs.
- Verify StoreKit, restoration, server-verified entitlements and account deletion separately before any release.
- Add compliant AppIcon assets, privacy policy and consent review, support/reporting, accessibility, review account and public seller details.
- Keep web Stripe subscriptions intact. No real charges, paid developer enrollment or submission without explicit approval. See issue #9.

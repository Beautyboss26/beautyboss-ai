# BeautyBoss iPhone prototype (not for store submission)

This SwiftUI prototype is intentionally separate from the live web app. It demonstrates native tabs, six tool screens, share sheets, session-local example history and a demo Pro preview. It uses fixed examples, no network requests, no real authentication and no payments.

## Open on macOS
With Xcode and XcodeGen available, run `xcodegen generate` in `mobile/ios`, open the generated BeautyBoss.xcodeproj, select an iOS 17+ simulator and run. Use a temporary local identifier and no paid signing for simulator tests. The current environment does not contain Xcode, so compilation and device behavior remain unverified.

## Next implementation gates
1. Introduce secure native authentication against a dedicated staging backend; do not embed server secrets or use production accounts for development.
2. Connect all six tools to existing server-side generation, quotas, and authenticated history APIs; preserve backend enforcement.
3. Add StoreKit 2 purchasing, restore and server verified entitlements; keep web Stripe subscriptions intact. No real charges or store enrollment until explicitly approved.
4. Add account deletion, privacy disclosure and AI consent, support/reporting, accessibility and store assets. Confirm publisher identity and bundle identifier before enrollment. The included icon is a UI resource; prepare a compliant AppIcon asset separately.
5. Test with a simulator, physical iPhone and sandbox purchases before submitting. See issue #9 for full launch requirements. Do not publish this demonstration as a functional app.

# The Thirteenth Hour: the app (ship round 8)

This branch (`app-build`) holds the wrapper that turns the web game into an app for iPad, iPhone, Android and Fire
tablets. The game itself is the built bundle in `www/` (the house at `www/index.html`, Couch World at
`www/couch/index.html`); its source is not in this repository. The working copy of this folder is
`/mnt/project-files/app`.

- `capacitor.config.json`: the app's name and id, night background, opening picture, hidden system bars.
- `android/`, `ios/`: the two native projects (Capacitor 8). Commit them; `npx cap sync` only refreshes the bundle and plugins.
- `tools/assemble.sh`: builds both games as store builds and fills `www/`.
- `tools/icon.cjs`: draws the clock icon and the opening picture at every size.
- `tools/ci/selftest.js`, `tools/ci/drive.cjs`: the self-test that plays inside the real app on the cloud's test devices.
- `.github/workflows/app.yml`: on every push here, builds the Android test file, the unsigned store bundle and the Apple
  build, then starts the app on a test Android tablet and a test iPad and plays through it.

Results of the last run: branch `app-shots-android` (screenshots and the self-test's words). The iPad self-play only runs when the commit message holds `[ipad-play]`: the cloud Mac draws in software and did not finish in 45 minutes on 2026-11-28, so it is still UNVERIFIED (results would land on `app-shots-ios`). The two Apple builds run on every push.
Test file for the family's Android and Fire tablets: the `app-test` release page.

The app id `com.thirteenthhour.game` can still be changed until the first upload to a store (capacitor.config.json,
android/app/build.gradle `applicationId`, ios `PRODUCT_BUNDLE_IDENTIFIER`). After that it is fixed for good.
`android/test.keystore` signs TEST builds only. The store key never goes into the repository.

## Ship round 9: store-ready

- THE STORE PLUGIN (our own, no npm package): `android/app/src/main/java/com/thirteenthhour/game/StorePlugin.java` (registered in MainActivity) and `ios/App/App/StorePlugin.swift` (registered by `GameViewController`, which SceneDelegate makes the root). On the page it is `Capacitor.Plugins.Store`; the games reach it only through `src/app.ts`.
  - `review()` asks the store for its own rating card: Play In-App Review, Apple `requestReview`, and on Amazon devices the store page of the app. Answers `{how}`.
  - AGE RANGE: a few seconds after start the native side asks the store whether a law here requires an age-range request, and only then makes it (Play Age Signals 0.0.6, Apple DeclaredAgeRange on iOS 26.2+, Amazon's `getUserAgeData` provider, tried first on Amazon devices). `age()` hands the page ONE WORD (waiting, none, asked, shared, declined, off). The range itself is never kept, sent or given to the page. These tools only answer for an app installed from the real store: untested until the accounts exist.
- `ios/App/App/PrivacyInfo.xcprivacy` (no tracking, nothing collected, the one required-reason entry for UserDefaults), `ios/App/App/App.entitlements` (declared age range), `ITSAppUsesNonExemptEncryption` false. Android manifest: a `<queries>` entry for Amazon's provider.
- VERSION: players see 1.0.0 (`versionName`, `MARKETING_VERSION`, and `VERSION` in the house's src/grownups.ts: change all three together). The build number is the cloud run number (`TTH_BUILD`).
- STORE BUILDS: a plain push makes test builds only. `[store]` in the commit message also makes the signed Android bundle and file (artifact `android-store`, kept 7 days) and the signed Apple archive; `[testflight]` as well sends the Apple build to TestFlight. Both need the keys in the repository's Actions secrets: `ANDROID_KEYSTORE_B64`, `ANDROID_KEYSTORE_PASSWORD`, `ASC_KEY_ID`, `ASC_ISSUER_ID`, `ASC_KEY_P8`, `APPLE_TEAM_ID`. No key is ever in a file here. Use the markers only when Luke has said go. The Apple signing steps have never run (no account yet): expect to fix them the first time. `ios/ExportOptions.plist` is their template.
- The app id `com.thirteenthhour.game` becomes permanent at the first store upload.
- The self-test (`tools/ci/selftest.js`) also opens the grown-ups' page, closes it with the back key, checks the plugin is on the page, and compares the save copy name by name.

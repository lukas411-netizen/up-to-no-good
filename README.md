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
`android/test.keystore` signs TEST builds only; the store key is made in round 9 and never goes into the repository.

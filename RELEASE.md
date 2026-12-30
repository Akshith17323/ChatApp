# Release Pipeline Setup (Android APK)

Manual, one-click release pipeline for the Chat App: builds an Android APK on
EAS cloud, publishes it to GitHub Releases, and links every release to the exact
commit that produced it.

Status: **implemented** on `main` (2026-12-22). Remaining before the first
release: add the `EXPO_TOKEN` GitHub secret and (if the backend is deployed)
set the `EXPO_PUBLIC_API_URL` EAS variable. See "Open items" at the end.

---

## 1. What it does

| Item | Value |
|---|---|
| Platform | Android APK (EAS `preview` profile, `buildType: apk`) |
| Trigger | Manual only: GitHub Actions -> **Release Android APK** -> **Run workflow** |
| Branch built | `main` (always checked out explicitly) |
| Version | Typed by hand in the run form, e.g. `1.0.0` |
| Release tag / title | `V1.0.0` |
| APK asset name | `MyApp-1.0.0-<7-char-sha>.apk` (app name + version + commit SHA), plus `MyApp-latest.apk` for direct downloads |
| Release notes | Full commit SHA and a direct download link to the versioned APK |
| Signing | EAS-managed Android keystore (already exists on the Expo project) |
| Build service | EAS cloud build (`@akshith_17/MyApp`, project `b8b08ddc-4f42-4562-b4c0-df08c13436cd`) |
| Public visibility | Repository is public, so releases and assets are public |

Why EAS cloud build instead of building on the GitHub runner: signing and
Android SDK setup are handled by EAS, and the project is already configured
(`eas.json` + `projectId`). Cost: uses EAS build credits.

---

## 2. One-time setup (before the first release)

### 2.1 GitHub secret

Add only one secret to the repository (Settings -> Secrets and variables ->
Actions):

| Secret | What | How to get it |
|---|---|---|
| `EXPO_TOKEN` | Authenticates the workflow with Expo/EAS | expo.dev -> Account settings -> Access tokens -> Create token |

Or from the CLI:

```sh
gh secret set EXPO_TOKEN
# paste the token when prompted
```

### 2.2 EAS environment variables (`preview` environment)

EAS cloud builders do **not** read GitHub Actions environment variables. Values
needed during the build must be defined on Expo servers for the `preview`
environment.

| Name | Type | Visibility | Value |
|---|---|---|---|
| `EXPO_PUBLIC_API_URL` | string | plaintext | Production backend URL (embedded in the app bundle, not a secret) |
| `GOOGLE_SERVICES_JSON` | file | secret | The local `google-services.json` (project `chatapp-2ffd5`) |

`GOOGLE_SERVICES_JSON` is already created on the Expo project for the `preview`
environment (2026-12-22). `EXPO_PUBLIC_API_URL` is not set yet; users can also
set the server address in the app from **Settings → Server URL**.

Create them (run from the repo root; requires `eas login`):

```sh
npx eas-cli env:create --name GOOGLE_SERVICES_JSON --type file \
  --value ./google-services.json --visibility secret \
  --environment preview --scope project --non-interactive

npx eas-cli env:create --name EXPO_PUBLIC_API_URL --type string \
  --value "https://<your-backend-host>" --visibility plaintext \
  --environment preview --scope project --non-interactive
```

Verify:

```sh
npx eas-cli env:list --environment preview
```

Why `GOOGLE_SERVICES_JSON` is needed: `google-services.json` is gitignored
(since 2026-12-19) and EAS uploads only files not excluded by `.gitignore`, so
without this variable the cloud build fails with
`google-services.json is missing`.

### 2.3 Convert `app.json` to dynamic `app.config.js`

Needed so the build can read the `GOOGLE_SERVICES_JSON` file path supplied by
EAS (the file lives outside the project directory on the build server). Keep
`app.json` as the base config and add `app.config.js` next to it:

```js
// app.config.js
module.exports = ({ config }) => ({
  ...config,
  android: {
    ...config.android,
    googleServicesFile: process.env.GOOGLE_SERVICES_JSON ?? './google-services.json',
  },
});
```

Local development is unaffected: without the EAS variable it falls back to the
local `./google-services.json`.

### 2.4 `eas.json` preview profile

Add the environment explicitly (EAS would infer `preview` anyway, but explicit
is safer):

```json
"preview": {
  "distribution": "internal",
  "environment": "preview",
  "android": {
    "buildType": "apk"
  }
}
```

---

## 3. Workflow file: `.github/workflows/release.yml`

```yaml
name: Release Android APK

on:
  workflow_dispatch:
    inputs:
      version:
        description: 'Release version (e.g. 1.0.0)'
        required: true
        type: string

permissions:
  contents: write

jobs:
  release:
    name: Build and publish release APK
    runs-on: ubuntu-latest
    steps:
      - name: Checkout main
        uses: actions/checkout@v4
        with:
          ref: main

      - name: Validate version and tag
        env:
          VERSION: ${{ inputs.version }}
        run: |
          if ! [[ "$VERSION" =~ ^[0-9]+\.[0-9]+\.[0-9]+$ ]]; then
            echo "::error::Version must look like 1.0.0"
            exit 1
          fi
          if git ls-remote --exit-code --tags origin "refs/tags/V$VERSION" > /dev/null 2>&1; then
            echo "::error::Tag V$VERSION already exists"
            exit 1
          fi

      - name: Set app version
        env:
          VERSION: ${{ inputs.version }}
        run: |
          node -e '
            const fs = require("fs");
            const app = JSON.parse(fs.readFileSync("app.json", "utf8"));
            const [major, minor, patch] = process.argv[1].split(".").map(Number);
            app.expo.version = process.argv[1];
            app.expo.android = {
              ...app.expo.android,
              versionCode: major * 10000 + minor * 100 + patch,
            };
            fs.writeFileSync("app.json", JSON.stringify(app, null, 2) + "\n");
          ' "$VERSION"

      - name: Set up Node.js
        uses: actions/setup-node@v4
        with:
          node-version: 22
          cache: npm

      - name: Set up Expo and EAS CLI
        uses: expo/expo-github-action@v8
        with:
          eas-version: latest
          token: ${{ secrets.EXPO_TOKEN }}

      - name: Install dependencies
        run: npm ci

      - name: Build Android APK with EAS
        id: build
        run: |
          eas build --platform android --profile preview --non-interactive --wait --json > build.json
          ARTIFACT_URL=$(jq -r '.[0].artifacts.applicationArchiveUrl' build.json)
          if [ -z "$ARTIFACT_URL" ] || [ "$ARTIFACT_URL" = "null" ]; then
            echo "::error::No APK artifact URL in EAS build output"
            cat build.json
            exit 1
          fi
          echo "artifact_url=$ARTIFACT_URL" >> "$GITHUB_OUTPUT"

      - name: Download APK
        env:
          ARTIFACT_URL: ${{ steps.build.outputs.artifact_url }}
          VERSION: ${{ inputs.version }}
        run: |
          SHA=$(git rev-parse --short=7 HEAD)
          APP_NAME=$(node -p "require('./app.json').expo.name")
          ASSET="${APP_NAME}-${VERSION}-${SHA}.apk"
          curl -fsSL "$ARTIFACT_URL" -o "$ASSET"
          LATEST_ASSET="${APP_NAME}-latest.apk"
          cp "$ASSET" "$LATEST_ASSET"
          echo "ASSET=$ASSET" >> "$GITHUB_ENV"
          echo "LATEST_ASSET=$LATEST_ASSET" >> "$GITHUB_ENV"
          echo "COMMIT_SHA=$(git rev-parse HEAD)" >> "$GITHUB_ENV"

      - name: Create GitHub Release
        env:
          GH_TOKEN: ${{ github.token }}
          VERSION: ${{ inputs.version }}
        run: |
          gh release create "V${VERSION}" "$ASSET" "$LATEST_ASSET" \
            --title "V${VERSION}" \
            --target "$COMMIT_SHA" \
            --latest \
            --notes "Built from commit ${COMMIT_SHA}

          Download: https://github.com/${GITHUB_REPOSITORY}/releases/download/V${VERSION}/${ASSET}"
```

Step-by-step, what a run does:

1. Checks out `main`.
2. Validates the typed version is `X.Y.Z` and that tag `V<version>` does not exist yet.
3. Writes the version into `app.json` (`expo.version`, and `expo.android.versionCode`
   as `major*10000 + minor*100 + patch`, e.g. `1.0.0` -> `10000`). EAS uploads the
   working tree, so the build picks up this change without a commit.
4. Logs in to EAS with `EXPO_TOKEN`.
5. Runs the EAS cloud build and waits for it; reads the APK URL from the JSON output.
6. Downloads the APK as `MyApp-<version>-<sha7>.apk` and copies it to
   `MyApp-latest.apk`.
7. Creates the GitHub Release `V<version>` pointing at the built commit, marked
   as **Latest**, with both APKs attached and the full SHA plus a direct download
   link in the notes.

The landing page (`site/index.html`) links its "Download APK" button to
`https://github.com/Akshith17323/ChatApp/releases/latest/download/MyApp-latest.apk`
and "All downloads" to `https://github.com/Akshith17323/ChatApp/releases/latest`.

---

## 4. Fix stale CI branches (issue #49)

In `.github/workflows/ci.yml`, replace the deleted `auth` and `testing` branches
with `UI-UX`:

```yaml
on:
  push:
    branches: [main, UI-UX]
  pull_request:
    branches: [main, UI-UX]
```

---

## 5. Running a release

1. Merge the `CI-CD` branch into `main` (needed once: GitHub only shows the
   **Run workflow** button when the workflow file exists on the default branch).
2. GitHub -> **Actions** -> **Release Android APK** -> **Run workflow**.
3. Pick branch `main`, type the version (e.g. `1.0.0`), click **Run workflow**.
4. Wait for the run to finish, then open **Releases**:
   - tag/title `V1.0.0`, marked **Latest**
   - assets `MyApp-1.0.0-<sha7>.apk` and `MyApp-latest.apk`
   - notes with the full commit SHA and a direct download link
5. Install the APK on an Android device to confirm it opens and talks to the
   backend URL configured in `EXPO_PUBLIC_API_URL` (or set it in the app from
   **Settings → Server URL**).

Expected failures and their causes:

| Failure | Cause |
|---|---|
| `google-services.json is missing` | `GOOGLE_SERVICES_JSON` EAS variable missing or `app.config.js` not added |
| `EXPO_TOKEN` / auth error | GitHub secret missing or expired |
| `Tag V... already exists` | Version already released; pick a new version |
| APK opens but cannot reach the server | `EXPO_PUBLIC_API_URL` wrong or unset (falls back to `localhost:3000`); set the right address in **Settings → Server URL** |

---

## 6. Open items

- Add the `EXPO_TOKEN` GitHub secret (`gh secret set EXPO_TOKEN`); required
  before the first workflow run.
- Production `EXPO_PUBLIC_API_URL` value is not decided yet. If the backend is
  not deployed, skip that EAS variable for now (APK will use localhost until
  the server URL is set in **Settings → Server URL**).
- The first test run needs the workflow file on `main` (already merged) and the
  `EXPO_TOKEN` secret set.

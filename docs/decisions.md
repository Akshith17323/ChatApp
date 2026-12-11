# Architecture & Design Decisions

### 2026-12-11: Exact inbox unread counts
- **Options considered:** Reuse per-message read receipts or add a per-chat, per-person read cursor.
- **Decision:** On `bugfix`, reuse receipts for exact counts in DMs and groups, and mark through the newest loaded message on open.
- **Why:** No schema migration or receipt backfill; atomic updates keep group members' receipts independent.
- **My reasoning:** "exact count"; "option A quick".
- **Revisit if:** Long histories make counting unread messages noticeably slow.

### 2026-12-08: Dev Graphite Visual Direction (Single Theme First)
- **Options Considered:**
  - Option A: Replace the default iOS-clone palette with a cohesive Dev Graphite theme (Light + Dark)
  - Option B: Build a runtime Theme Presets system (`Dev Graphite` + `Classic`) in `ThemeContext` and `SettingsScreen`
- **Decision:** Option A. Apply the Dev Graphite palette, monospace metadata layer, 4px spacing grid, and single easing curve across the React Native screens first; defer Theme Presets to `docs/upcoming-features.md`.
- **Why:** Establishes a distinct, lightweight identity without iMessage imitation or extra state/UI complexity before the core design is validated.
- **My reasoning:** "to add a uniqueness and i messsages is being cpoied and feel like more gpu consuming beacuse of galssmorphism"
- **What would make us revisit:** If users request switching back to the classic iOS palette or multiple curated themes in Settings.

### 2026-12-05: Keyboard Handling in the Chat Composer
- **Options Considered:**
  - Option A: `KeyboardAvoidingView` with `behavior="padding"` on both platforms
  - Option B: `android.softwareKeyboardLayoutMode: "pan"` in `app.json`
  - Option C: Add `react-native-keyboard-controller` plus a provider at the app root
- **Decision:** Option A. One-line change in `src/screens/ChatRoomScreen.js`; iOS keeps `headerHeight` as the vertical offset, Android uses `0`.
- **Why:** Android edge-to-edge (mandatory from Android 15, and in Expo SDK 54+) means the OS no longer shrinks the window for the keyboard. RN 0.86+ fixed `KeyboardAvoidingView` for that case, so no new dependency is needed.
- **My reasoning:** "option A"
- **What would make us revisit:** If Android still hides the composer after testing, or the composer jumps on IME height changes (emoji panel).

### 2026-11-30: JWT Token-Based Authentication & Server IP Decoupling
- **Options Considered:**
  - Option A: Dual-Token Architecture (Access Token + Refresh Token with `expo-secure-store`)
  - Option B: Single Stateless JWT Bearer Token
- **Decision:** Option A. Implement `/auth/register`, `/auth/login`, and `/auth/refresh` in NestJS; store access token in memory and refresh token in `expo-secure-store`; decouple backend URLs to `EXPO_PUBLIC_API_URL` and remove hardcoded IPs and picker UI.
- **Why:** Industry standard for mobile apps. Minimizes blast radius of stolen access tokens (15-min lifespan) and allows server-side revocation of refresh tokens.
- **My reasoning:** "remove the saved ones and create new refresh token and user current screen are these how real apps work"
- **What would make us revisit:** If the project moves to a managed BaaS identity provider (such as Supabase or Firebase Auth).

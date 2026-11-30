# Architecture & Design Decisions

### 2026-11-30: JWT Token-Based Authentication & Server IP Decoupling
- **Options Considered:**
  - Option A: Dual-Token Architecture (Access Token + Refresh Token with `expo-secure-store`)
  - Option B: Single Stateless JWT Bearer Token
- **Decision:** Option A. Implement `/auth/register`, `/auth/login`, and `/auth/refresh` in NestJS; store access token in memory and refresh token in `expo-secure-store`; decouple backend URLs to `EXPO_PUBLIC_API_URL` and remove hardcoded IPs and picker UI.
- **Why:** Industry standard for mobile apps. Minimizes blast radius of stolen access tokens (15-min lifespan) and allows server-side revocation of refresh tokens.
- **My reasoning:** "remove the saved ones and create new refresh token and user current screen are these how real apps work"
- **What would make us revisit:** If the project moves to a managed BaaS identity provider (such as Supabase or Firebase Auth).

# ColorQuest Atlas Security Spec

## 1. Data Invariants
1. User data under `/users/{userId}` and `/users/{userId}/scenes/{sceneId}` is strictly owner-only (`request.auth.uid == userId`), with verified email required on all writes.
2. Private PII (`email`) stays isolated in `/users/{userId}` and is never exposed in `dailyTasks` or `catalogScenes`.
3. Only the verified studio admin (`request.auth.token.email_verified == true && request.auth.token.email == 'iaamfirst@gmail.com'`) can create, update, or delete `/dailyTasks/{dateKey}` and `/catalogScenes/{sceneId}`.
4. Regular users can only read `dailyTasks` and published `catalogScenes` (`published == true`); unpublished drafts are visible only to the admin.
5. `dateKey` strictly matches `^\d{4}-\d{2}-\d{2}$`; `sceneId` matches `^[a-zA-Z0-9_\-]+$`.
6. Cloud scene image URLs enforce `https://` for `previewImage` (and `lineArtImage` when non-empty).
7. All `createdAt` / `updatedAt` timestamps must equal `request.time`.

## 2. Adversarial Tests (Dirty Dozen + Admin Gates)
- Non-admin user creating/updating/deleting a `dailyTasks` document -> DENIED.
- Spoofed admin email with `email_verified: false` -> DENIED.
- Non-admin user reading an unpublished `catalogScenes` draft -> DENIED.
- Invalid `previewImage` using `javascript:` or `http://` -> DENIED.
- Shadow field injected into `dailyTasks` or `catalogScenes` -> DENIED by `hasOnly`.
- Path/field mismatch (`dateKey` != doc ID, or `sceneId` != doc ID) -> DENIED.
- Oversized string or `completedRegionIds` (> 2000) -> DENIED.
- Mutating immutable `ownerId`, `createdAt`, `dateKey`, or `sceneId` -> DENIED.

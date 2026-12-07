# 6. Common Issues & Troubleshooting

This guide provides solutions to common problems you might encounter during development.

## Table of Contents

-   [Build Failure: "404 Not Found" on Startup](#build-failure-404-not-found-on-startup)
-   [Runtime Error: `useFirebase must be used within FirebaseProvider`](#runtime-error-usefirebase-must-be-used-within-firebaseprovider)
-   [Permissions Error: "Missing or insufficient permissions"](#permissions-error-missing-or-insufficient-permissions)
-   [AI / Genkit Error: "API key not valid"](#ai--genkit-error-api-key-not-valid)
-   [General Debugging Steps](#general-debugging-steps)

## Build Failure: "404 Not Found" on Startup

If the application shows a "404 Not Found" page immediately after starting the development server (`npm run dev`), it means the Next.js build failed. This is almost always caused by TypeScript errors.

**Solution:**

1.  **Check the Terminal**: Look at the terminal where you ran `npm run dev`. Scroll up to find the TypeScript error messages (they usually start with `⨯`).
2.  **Address the Errors**: The errors will point to specific files and lines. Common causes include:
    -   `Could not find a declaration file for module...`: This often points to an issue in your `tsconfig.json`. Ensure the `include` and `paths` are configured correctly.
    -   `Property '...' does not exist on type '...'`: This is a type mismatch. Ensure the data you're passing matches the type definition.
    -   `Argument of type '...' is not assignable to parameter of type '...'`: Similar to the above, check that function arguments match the expected types.

## Runtime Error: `useFirebase must be used within FirebaseProvider`

-   **Cause**: A component or hook is trying to access the Firebase context before it's available. This often happens due to module resolution issues with Next.js and "barrel" file exports (`index.ts`). A component that is supposed to be client-only might be getting partially executed on the server.
-   **Solution**:
    1.  Identify the component throwing the error from the call stack.
    2.  Check its imports. If it's importing a hook (like `useUser`, `useFirestore`) from a central barrel file (e.g., `@/firebase`), change the import to point directly to the hook's source file.
    -   **Example**: Change `import { useUser } from '@/firebase';` to `import { useUser } from '@/firebase/auth/use-user';`.

## Permissions Error: "Missing or insufficient permissions"

This error appears in the browser console when Firestore or Storage security rules block an action.

**Solution:**

1.  **Open Developer Console**: The error message in the console is detailed and will tell you exactly what operation (`get`, `list`, `create`, etc.) on which path (`/users/some-id/...`) was denied.
2.  **Review `firestore.rules` or `storage.rules`**: Open the relevant rules file.
3.  **Find the Matching Rule**: Locate the `match` block that corresponds to the path in the error.
4.  **Analyze the `allow` Condition**:
    -   Is the user authenticated? (`isSignedIn()`)
    -   Is the user the owner of the document? (`isOwner(userId)`)
    -   Does the user have the Admin role? (`isAdmin()`)
    -   Is the incoming data valid? (e.g., `isDocumentDataConsistent()`)
5.  **Use the Diagnostics Page**: Navigate to `/diagnostics` in the app. The tests for Firestore Connectivity and Admin User records can help pinpoint rule-related issues.

## AI / Genkit Error: "API key not valid" or "Permission denied"

-   **Cause**: Issues with your `GEMINI_API_KEY` or Google Cloud project settings.
-   **Solution**: Refer to the troubleshooting section in the [Genkit AI Flows guide](./05-genkit-ai-flows.md#troubleshooting-ai-errors) for detailed steps on how to fix API key and enablement issues.

## Custom Domain Shows `404 Site Not Found` (`x-fh-requested-host`)

-   **Symptom**: The default App Hosting URL (`https://studio--docuextract-q8vaa.us-central1.hosted.app`) returns `200 OK`, while `https://baitulmalsamajiksanstha-solapur.org` returns `404 Site Not Found` with header `vary: x-fh-requested-host`.
-   **Cause**: Traffic is hitting Classic Firebase Hosting (`199.36.158.100`, where `docuextract-q8vaa.web.app` is unused/returns `403`) or Firebase's unmapped Hosting edge (`vary: x-fh-requested-host`), rather than routing to the live App Hosting backend (`studio`, `studio--docuextract-q8vaa.us-central1.hosted.app`). Notice a DNS `A` record pointing to `199.36.158.100` (classic Hosting) instead of App Hosting's assigned IP (`35.219.200.2` + `fah-claim=...` TXT) bypasses App Hosting completely.
-   **Solution**:
    1. Open **Firebase Console -> Build -> Hosting** and remove the custom domain from classic Hosting if listed there.
    2. Open **Firebase Console -> Build -> App Hosting -> Backend `studio` -> Settings -> Domains** and add/re-verify both `baitulmalsamajiksanstha-solapur.org` and `www.baitulmalsamajiksanstha-solapur.org` until status shows **Connected / Active**.
    3. In Google Cloud DNS (`ns-cloud-d1..d4.googledomains.com`), update the `A` record away from `199.36.158.100` back to the exact `A` IP shown inside **App Hosting -> `studio` -> Domains** (alongside the `fah-claim` TXT record) and add the `www` record.

## General Debugging Steps

1.  **Check Server Logs**: The terminal where you ran `npm run dev` contains valuable server-side logs and error messages.
2.  **Check Browser Console**: The browser's developer console is essential for debugging client-side errors, including permission issues and component lifecycle problems.
3.  **Use the Diagnostics Page**: The `/diagnostics` page is your first stop for checking if core services (Firebase, Genkit) are configured and reachable.

## Filter Popovers or `<CommandItem>` Options Only Work With Keyboard `Enter` (Not Mouse Click or Mobile Tap)

-   **Cause**: `cmdk@1.0.0` sets `data-disabled="false"` on enabled `<CommandItem>` elements. Tailwind's `data-[disabled]:pointer-events-none` selector checks attribute presence rather than value, disabling pointer events across all `<CommandItem>` instances; attaching redundant `onPointerDown` + `onClick` + `onSelect` handlers can also double-toggle filters on a single tap.
-   **Solution**: Ensure `src/components/ui/command.tsx` uses `data-[disabled=true]:pointer-events-none data-[disabled=true]:opacity-50` and use the shared `MultiSelectFilter` (`src/components/multi-select-filter.tsx`) with `onSelect` only.

## Table Column Headers Not Visible, Covered on Scroll, or Page Serves Old Layout

-   **Cause 1 (Sticky & Scroll Layout)**: Wrapping tables inside `<ScrollArea>` with a non-scrolling `max-h-[...]` child, a sticky `CardHeader`, `animate-fade-in-zoom` / `backdrop-blur-md` on the table `Card`, or `<Table>`'s internal `overflow-auto` wrapper clips or covers `sticky top-0` table headers.
-   **Cause 2 (Stale Service Worker `public/sw.js`)**: An older Workbox `/sw.js` with `CacheFirst` rules on `/_next/static/**/*.js` can serve cached JS/CSS chunks even after server updates.
-   **Solution**: Use a unified `overflow-x-auto overflow-y-auto max-h-[68vh]` (or `70vh`) scroll container with CSS Grid `sticky top-0 z-20` headers (or `<Table containerClassName="overflow-visible">`) and high-contrast `bg-[hsl(var(--table-header-bg))] dark:bg-slate-900 text-[hsl(var(--table-header-fg))] dark:text-slate-100` tokens. Keep `public/sw.js` as a self-unregistering kill-switch (while preserving `public/firebase-messaging-sw.js`) and unregister `/sw.js` in `src/app/providers.tsx`.

## Firestore Internal Assertion Failure (`ID: ca9` `{"ve":-1}` / `ID: b815`)

-   **Cause**: `persistentMultipleTabManager()` IndexedDB cache in `@firebase/firestore` (`12.12.0`) combined with Next.js HMR re-initialization, React 18 `StrictMode` mount/unmount cycles, or full `user`-object dependency churn in `onIdTokenChanged` / `useMemoFirebase` can corrupt `WatchChangeAggregator` target state counters (`ve: -1`).
-   **Solution**: Initialize Firestore once on `globalThis.__firebaseFirestoreInstance` with `memoryLocalCache()` (`src/firebase/init.ts`), avoid toggling `isUserLoading` on same-UID background token refreshes (`src/firebase/provider.tsx`), key listener hooks on `user?.uid` (`src/hooks/use-public-data.ts`, `src/components/pwa-badge-handler.tsx`, `src/components/session-provider.tsx`), and guard `useCollection` / `useDoc` unsubscribe & timeout handlers safely.

---

[**◄ Back to Index**](../README.md)

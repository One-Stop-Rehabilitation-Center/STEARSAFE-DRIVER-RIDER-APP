# STEARSafe ride status banner (for the other apps)

This banner lets TEARSafe, T.E.A.R.S. Channel TV, TEA Radio and the Jeanell Land Odyssey show a
person's STEARSafe trip at the top of the screen: "Safe Ride: driver on the way" or
"Safe Ride pickup at 3:30 PM". Tapping it opens STEARSafe.

## What it needs: one STEARSafe account across all apps

Every app must use the **same Firebase project** as STEARSafe (`gen-lang-client-0931025744`) and the same
email/password sign-in. Then a person signs in once with the same email and password, and each app sees their trips.

1. In the Firebase console → Project settings → **Your apps**, add a Web app for each app
   (e.g. "TEARSafe", "TEARS Channel"). Copy its config into that app's `.env` as the `VITE_FIREBASE_*` values.
2. In Firebase → Authentication → Settings → **Authorized domains**, add each app's domain
   (tearschannel.online, onestoprehabilitationcenters.org, and the TEARSafe domain).
3. Copy `RideStatusBanner.tsx` into the app and place it at the top of the main screen:

```tsx
import { RideStatusBanner } from './RideStatusBanner';
// db = getFirestore(app); user = the signed-in Firebase user
<RideStatusBanner db={db} uid={user?.uid ?? null} />
```

No Firestore rule changes are needed. The existing rules let a person read only their own trips,
and the banner can't change anything.

## What it doesn't do

- It shows inside these apps only. On the lock screen, the reminders come from STEARSafe's own phone
  notifications (1 hour and 15 minutes before a scheduled pickup).
- iPhones don't let one app float a window over another app. A Live Activity on the lock screen and
  Dynamic Island is the Apple-approved way to do that, and it is planned as a native add-on to STEARSafe.

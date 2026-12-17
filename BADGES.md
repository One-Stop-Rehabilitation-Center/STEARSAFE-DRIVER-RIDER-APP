# STEARSafe Badges — how they work (STEARSafe keeps nothing)

**Who keeps what**
- The company’s own device is the badge office: names, photos, roles, badge records, and the company’s secret signing key. Back it up to the company’s own cloud storage (encrypted backup button). STEARSafe cannot recover it.
- The worker’s phone keeps its own badge and its own private key.
- Scanners keep only the list of companies they trust.
- STEARSafe servers receive none of it. Background checks and tax forms go through the company’s own providers, straight to the company.

**Badge types**
- Permanent (employees): good for 30 days, 90 days or 1 year, renewable, and on until turned off.
- Temporary (guests, contractors, housekeeping): 1 day to 1 week, and only on chosen days and hours.
- Phone badge (strongest): the QR code changes every 30 seconds and is signed by that phone, so a screenshot or a copy fails within about a minute. The screen shows a moving bar and a live clock.
- Printed card: company-signed, but it can be photocopied. Scanners show “compare the face carefully”.

**Turning a badge off**
- Tap “Turn off” on the person. Then “Download list” and replace the file on your website (badge numbers only, signed by your company). Every scanner that is online sees it on the next check.
- Without a hosted list, the badge still ends on its own date. Short periods limit risk.
- The list host must allow other websites to read the file (GitHub Pages does, by default).

**Trust**
- A badge from a company your phone doesn’t trust shows as “real badge, company not yet trusted”. Add the company with its company link, or after confirming its 8-character company code by phone.

**Getting a phone badge**
1. Worker: Settings → Badges → My badge → Set up this phone → show or send the phone code.
2. Company: Badges → Company → Add a person → paste or scan the phone code → Make badge → Send badge link.
3. Worker opens the link. The badge only works on that phone.
Links that include a photo are long; send them by email or a chat app if a text message cuts them off.

**Ring doorbells (later)**: once Ring certifies STEARSafe and agrees badge reading is allowed, a doorbell press can read the live code from the camera. Same checks; nothing saved.

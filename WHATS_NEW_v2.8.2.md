# STEARSafe v2.8.2: T.E.A.R.S. Channel and TEA Radio are back in the app

The v1 rebuild dropped the old TV and radio screens. They are back as one clean "Watch & Listen" screen (`src/v1/MediaScreen.tsx`).

- **Open it from:** the gold TV button in the top bar, the "T.E.A.R.S. Channel & TEA Radio" card under the home billboard, or Settings.
- **T.E.A.R.S. Channel (riders):** plays the live stream set in `VITE_TEARS_CHANNEL_STREAM` (HLS .m3u8 or .mp4). If no stream is set, or the phone can't play HLS (most Android/Chrome), it shows a "Watch on YouTube" button (`VITE_TEARS_CHANNEL_YOUTUBE`).
- **TEA Radio:** a live station from `VITE_TEA_RADIO_STREAM` when set, plus four built-in stations made on the phone, so they work with no signal. Volume control. Sound stops when you leave the screen.
- **Driver safety:** in Driver mode, video is locked. Drivers get audio only.
- The old screens' made-up viewer comments (named people and an official's quote) were not brought back.

Still to do before launch: put the real live stream addresses in `.env`. For Android playback of an HLS stream, add hls.js (`npm i hls.js`) or also publish an .mp4/DASH version.

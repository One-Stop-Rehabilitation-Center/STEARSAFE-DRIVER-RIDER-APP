# STEARSafe v2.9.5: languages, translation and ride preferences

- **Ride preferences** (rider chooses when booking; the driver sees them): Silent ride, Low talk, Moderate talk, Happy to chat; music: driver's choice, no music, or up to 5 genres; "I'll talk by text".
- **Text-to-talk in the driver's language:** trip messages are translated automatically (free). A rider who can't speak types; the driver reads it, or hears it read aloud, in the driver's own language, and the reverse.
- **Voice commands in your language:** "Hey STEARSafe" works in the language you choose in Settings; replies are spoken in that language.
- **Translator Day Pass, $25 a day** (1–14 days): live conversation translator anywhere the phone works. Language choices start with your phone's languages and the top 5 most spoken where you are (Wayne County: English, Arabic, Spanish, Bengali, Chinese).
- Setup: GOOGLE_TRANSLATE_API_KEY (Google Cloud Translation API). Webhook handles `kind=translator_pass`.

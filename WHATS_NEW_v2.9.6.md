# STEARSafe v2.9.6

## Road Watch (phone-mount cameras)
- Put the phone upright in a dashboard or windshield mount and tap **Road Watch** on the home screen.
- **Road (back camera):** warns out loud about a person, cyclist or animal ahead, and when you are closing fast on the car in front.
- **Driver (front camera):** warns when your eyes stay closed (drowsy) or you look away from the road while moving.
- **Both:** switches between the cameras every 4 seconds (phone browsers can use one camera at a time; the native app can do better).
- Checks the mount with the phone's motion sensor (lying flat, or shaking loose).
- Warnings are spoken and the phone vibrates; repeats are held back for 8 seconds.
- Runs on the phone. Nothing is recorded or uploaded. A driver aid only; it never controls the vehicle.
- First use downloads the vision models (about 10 MB) from Google's MediaPipe servers. You can host them yourself with VITE_MEDIAPIPE_BUNDLE, VITE_MEDIAPIPE_WASM, VITE_ROAD_MODEL_URL and VITE_FACE_MODEL_URL.

## Bluetooth
- Car stereos and headphones: TEA Radio shows its station on the car display, and steering-wheel / headset buttons play, pause and skip stations.
- Outside the radio screen, pressing play on the headset or steering wheel starts and stops listening for "Hey STEARSafe".
- Bluetooth game controllers, remotes and keyboards: D-pad or arrows move between buttons, A or Enter selects, B goes back.
- Vehicle Guard keeps using Bluetooth Low Energy in the native app, as before.

# CounterBridge

Two-way communication at a service counter, clinic desk, or public office, built for the IRIS 5 Hackathon (Build with Sign-Speak). A Deaf customer signs in ASL, staff read large clear English text with timed segments. Staff type or tap a quick phrase, and the customer sees the reply signed back by avatar, with the same text large on screen.

## Why this problem

Service counters still run on speech, name calls, and lip reading. A Deaf customer is asked to write notes, bring an interpreter for a two minute exchange, or guess. CounterBridge keeps the exchange in sign, both directions, on one screen either side can read, and the transcript exists only in page memory until Clear is pressed. No account, no name asked, nothing stored by the app.

## How it uses the Sign-Speak API

- `POST /v1/sign/translations` with model `iris.5.glance`, inline base64 video input (`input.data`, `input.mime_type`) recorded from the camera or uploaded with consent. The server polls `GET /v1/sign/translations/{id}` until `completed`, then shows `text` and timed `segments`.
- `POST /v1/sign/generations` with model `slg.3.md` and `input.text` for the staff reply, polled the same way, the returned signing avatar video plays beside the large reply text. Live API test 16 Dec 2026, generation without a model returns 400 missing model, and `iris.5.glance` is rejected there because it is the recognition model, not a generation model. `GET /v1/models?modality=slr` returned `iris.5.glance` active and `GET /v1/models?modality=slg` returned `slg.3.md` active.
- The secret key (`s8k_sk_...`) stays on the server in `SIGN_SPEAK_API_KEY`, sent as `Authorization: Bearer`. It is never in the browser, the repo, or logs.
- Without a key the app runs in clearly labelled demo mode, placeholder results, so judges can see the full flow. Live mode is one environment variable.

## Run it

```bash
SIGN_SPEAK_API_KEY=s8k_sk_... npm start   # http://localhost:4178
npm test                                   # 4 tests, no dependencies
```

Node 20 or newer, zero npm dependencies.

## Accessibility choices

- Translation and reply text render at 2rem, high contrast in light and dark mode, visible focus rings, full keyboard use, `aria-live` announcements for status and results.
- Quick phrases cover the exchanges counters repeat all day, so staff rarely type.
- Clear conversation wipes transcript, segments, and avatar in one press. Camera is video only, no audio track is requested.
- Consent is stated at the point of recording and upload, per hackathon rules on ASL video.

## Limits, honestly

- ASL to English only, that is what IRIS 5 does. It does not claim other sign languages.
- Short counter clips by design, inline input capped in this demo. Long video belongs on the file upload endpoint.
- Avatar generation is asynchronous, the UI shows job status instead of pretending it is instant.

## Hackathon facts verified 16 Dec 2026

Official page https://www.sign-speak.com/hackathon and rules https://www.sign-speak.com/hackathon/rules. Pool 7,500 USD, 5,000 / 1,500 / 1,000, deadline 31 Dec 2026 23.59 ET = 1 Jan 2027 11.59 WIB, judging 1 to 5 Jan 2027, winners about 6 Jan 2027 at CES. Free, 100 USD API credit on first sign in at client.sign-speak.com with the registered email, nothing charged when credit runs out. Criteria, impact 30 percent, technical 25, innovation 20, accessibility UX 15, demo 10. Entry is final once submitted, demo video 3 minutes or less on YouTube or Vimeo, judges must be able to try it free through judging.

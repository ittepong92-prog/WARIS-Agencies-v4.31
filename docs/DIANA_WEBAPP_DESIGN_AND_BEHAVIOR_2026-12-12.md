# Diana Web App — Design & Behavior Record
Date: 2026-12-12
Status: DESIGN REQUIREMENTS / NOT IMPLEMENTATION VERIFICATION
Scope: Diana mascot and mobile-first chat experience; this document records user-confirmed direction from the design discussion, not a claim that these features are deployed.

## Character identity (source-of-truth reference)
- Character design sheet: PRAGMATA — DIANA, provided by project owner in chat.
- Long blonde hair, green eyes, oversized blue technical jacket, anime/chibi visual language. Preserve face, hair, outfit, and silhouette across expressions.
- The owner explicitly rejected a generated brown-haired pink-hoodie replacement as off-model.
- Owner-provided screenshots show two acceptable character poses: arms-crossed pout and happy “idea!” pose. These are visual examples, not source asset files committed here.
- Gemini produced the examples the owner preferred; do not assume image-generation engine quality guarantees consistency.

## Product direction
- First encounter should emphasize connection and getting to know Diana before requiring task selection.
- Mobile-first cream/clean chat UI, readable on iPhone.
- Diana should be visually present, not a broken-image placeholder.
- Emotions and gestures should respond to conversation and action states; lightweight animation and LINE-sticker-like looping GIFs are desired.
- Keep character identity fixed across all states.

## Proposed expression/gesture inventory (32; implementation candidates)
1. Greeting: smile, wave.
2. Nice to meet you: warm smile, head tilt.
3. Welcome back: sparkling eyes, raise both hands.
4. Introduction: point to self.
5. Listening: blink and nod.
6. Goodbye: gentle wave.
7. Happy: little jump.
8. Excited: bright eyes, fists near chest.
9. Laugh: eyes closed, hand over mouth.
10. Shy: blush, avert gaze.
11. Proud: thumbs up.
12. Love it: hand heart.
13. Curious: head tilt, wide eyes.
14. Thinking: finger to chin, knit brows.
15. Analyzing: focused attention on data.
16. Eureka: raise finger, delighted expression.
17. Surprised: widened eyes, raised hands.
18. Investigating: lean forward.
19. Concerned: soft worried expression.
20. Sad: lowered gaze.
21. Apology: clasp hands, bow.
22. Pout: puff cheeks, cross arms.
23. Confused: tilted head, furrowed brows.
24. Encouraging: smile, little fist pump.
25. Ready to work: confident posture.
26. Working: focused interaction with virtual screen.
27. Searching: magnifying glass, scan.
28. Task complete: celebrate.
29. Error: brief surprise, recover to focused state.
30. Idle: blink, breathe, subtle hair movement.
31. Resting: relaxed seated pose.
32. Sleepy: yawn, close eyes.
Initial priority set: greeting, smile, listening, happy, laugh, curious, thinking, excited, concerned, working, success, idle.

## Runtime behavior
- Map actual app states (idle/listening/thinking/working/success/error) to suitable animation; do not claim task success based only on a facial expression.
- GIF loops approximately 2–3 seconds where suitable; prefer a clear still frame fallback.
- Respect reduced-motion preferences and avoid distracting motion during reading.
- Never expose an API secret in frontend source or local storage; use a server-side proxy if real AI integration is added.

## Bugs and acceptance criteria from iPhone testing
- Reported: image failed to render (broken image icon) when HTML was opened separately from relative assets.
- A standalone HTML with embedded images was prepared in chat, but real-device confirmation was not established.
- Reported: cream background shifted/jumped while scrolling; stable cream background was attempted, not independently verified.
- Acceptance: character loads on actual iPhone preview; identical cream background across scroll/keyboard open; chat input remains accessible; images are sharp; gestures correspond to text; reduced-motion works; no broken images.

## Current verification
- Character and UI concepts: owner provided screenshots.
- GitHub repository deployment of Diana: not verified by this record.
- Live AI connection: not verified.
- Animation runtime on device: not verified.
- This document does not alter the existing runtime or production behavior.

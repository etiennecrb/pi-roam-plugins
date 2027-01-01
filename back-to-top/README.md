# Back to top

An arrow under each finished answer, before Copy, back to where the answer starts: a long one is read from its first line
without scrolling up to look for it.

- **It glides**, as Pi's own arrow to the end does, over one screen at most however long the answer; at once if your device
  asks for less motion. Scroll on the way and it stops there.
- **It goes to the answer's first line**, not to your message. Where that line shows already, it does nothing.
- **What you are writing keeps the focus**, and on a phone the keyboard stays as it is.
- What the agent says between two steps of its work has no row under it in Pi, so no arrow either.

## Working on it

`web.tsx` adds the arrow to Pi's `AnswerFoot`, `glide.ts` scrolls. Pi's list holds its own end as an answer is written, and
has no API to go elsewhere: the glide first sends it a wheel's turn up, as if the reader had left. It finds the list by a
DOM marker (`data-transcript-scroller`), which an update of Pi may rename: the browser then goes to the answer by itself,
with no glide. If another plugin replaces `AnswerFoot` too, Pi keeps one of the two rows.

`npm run check` and `npm run test:browser` (the real app in Chromium). Apply on Pi's Plugins page loads an edit.

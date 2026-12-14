# How the "how it works" picture was made

The picture is `public/how-it-works.svg`. It is drawn as code (an SVG), not painted as pixels, so
every word in it is exact and the file sits in the repo beside the handoff note. It carries the
label "Sketch drawn with AI (Claude), checked by Doc." Claude Code drew it from the brief below, and I (Doc) opened it
and read every box against how the job really runs before the label was added, on Dec 14, 2026.

Everyone in it is made up. This file keeps the brief and every follow-up, word for word, in the order
they were used.

## The brief

```
Draw a simple SVG sketch that explains the weekly Digest to Ben, the owner of a barbershop, who is not a programmer. It goes in the handoff note and on the private page where he receives his weekly review.

Who it's for: Ben. He wants to know what happens to his shop's appointments each week and what he can do about the review he gets.

It must show, in this order:
1. Each week, the shop's appointments come in: who came, who didn't show, who cancelled.
2. An AI worker reads the week and counts each barber's visits and no-shows. For a client who keeps missing appointments, it suggests either asking for a deposit or letting it pass, or it sets the record aside if something looks off.
3. Doc checks every suggestion and approves or rejects it. Nothing changes for a client without Doc's yes.
4. Ben's weekly review reaches him on his own private page, prepared by the AI worker and checked by Doc.
5. On that page Ben can tap "Looks right" or "Fix this" (Fix this lets him say what should change). His answer changes nothing by itself.

Leave out: databases, servers, code, file names, settings, and technical terms like MCP, webhook, door or dry run.

Style: plain words, a few boxes and arrows, top to bottom, no more than 600 pixels wide so it reads on a phone, calm colors (the shop's palette: deep green, cream and warm wood tones). Use real text, not shapes drawn to look like text. Add a <title> and a <desc> so a screen reader can describe it. No scripts, no links, no external fonts or images. Put a small line at the bottom: "Illustration made with AI".

Reply with only the SVG code.
```

## Follow-ups

Follow-up 1 is the message I typed. Follow-ups 2 and 3 are fixes Claude Code made itself while
checking its own drawing, follow-up 4 was made after I checked and approved the picture, and
follow-up 5 came from checking the label where it shows. They are
written here as the follow-up prompts that describe each change, in the words used for it.

1. My instruction to Claude Code to draw it: `do the sketch`

2. After rendering the first version, one fix: `The two buttons in step 5 sit 4 pixels from the bottom edge of their box. Give that box more room so they aren't cramped. Keep everything else the same.`

3. After checking each step against how the job really runs, two fixes: `Step 4 must not say the AI worker prepared the review. The app builds it from the week's records and where each suggestion stands, using none of the worker's words, and Doc checks it first, so say that. In step 2, "letting it pass" can be misread, so say "a pass if they're a regular". Keep everything else the same.`

4. After I opened the picture and checked it, the label: `Change the footer line from "Illustration made with AI" to "Made with AI. Checked by Doc." Keep everything else the same.`

5. After a label check (a label must be readable where the picture shows, and say which AI): `Change the label to "Sketch drawn with AI (Claude), checked by Doc." Make it larger and bold, in its own rounded box at the bottom, so it is still readable when the picture is shrunk onto a phone screen. Keep everything else the same.`

## What I caught when I checked it

The brief itself was wrong in step 4. It said the AI worker prepared the review, but the app builds
every word of the review from counts and client codes, and nothing the worker wrote reaches Ben's
page. The first picture followed the brief and repeated the mistake. I caught it by checking the box
against how the job really runs (`lib/delivery/build.ts`), and fixed it in follow-up 3. I also caught
that "letting it pass" could be misread by a stranger, and the cramped buttons in step 5.

## Checked and safe to publish

The picture names Ben and Doc by first name only. It holds no link, key, address or sign-in page,
and no script, outside font or outside image. A guard test (`lib/status/guard.test.ts`) fails if that
ever changes.

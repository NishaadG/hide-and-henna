# Hide & Henna

Type a name and it disappears into a mehndi pattern, one letter at a time. Send the link and see how long they take to find it.

**Try it: https://hide-and-henna.amplify.app** or go straight to [a hunt that is waiting for you](https://hide-and-henna.amplify.app/h/demo).

![A name typed on the left, and on the right an open hand covered in mehndi with the letters hidden in it](docs/pictures/home.jpg)

At many Indian weddings the groom's name is hidden somewhere in the bride's mehndi, and he has to find it. This does the same for any name and any two people: a friend, a sister, a grandmother who reads only Tamil.

## What it does

* **Hides the letters.** Each letter gets a place on the hand that suits its size, takes the thickness of the lines around it and sits among curls and leaves that look a little like letters. Three patterns (gol tikki, Arabic bel, jaal), three levels, left or right hand.
* **Knows ten scripts:** Latin, Devanagari, Gujarati, Gurmukhi, Bengali, Tamil, Telugu, Kannada, Malayalam and Urdu. "निशाद" is three letters, not five characters.
* **Sends a hunt.** The other person gets a link, zooms in and taps the letters they find. When all are found, your note opens. You see how long it took, and how many hints they needed.
* **Goes on your own hand.** Hold a hand up to the camera or choose a photo, and the pattern bends to your fingers. The picture never leaves your device.
* **Prints at true size,** with a small ruler to check the scale, so it can be drawn with a real cone.

![Three phone screens: the invitation, two letters found, and the note that opens at the end](docs/pictures/hunt.jpg)

## How it works

### The drawing

There are no pictures and no templates. About 1,700 lines of geometry in [`shared/`](shared) draw every petal, vine and net from a number, the way a mehndi artist works: big shapes first, then borders, then filling. The same number always gives the same hand, in the browser and on the server.

Letters are shaped with HarfBuzz, so Indian vowel signs and joined consonants come out right. Each letter then claims its place, one after another and each with its own dice, so adding a letter never moves the ones before it.

### A link that does not know the answer

A hidden letter is no good if you can open the page source and read it. So the drawing is sent as a few long paths, sorted by line thickness, with every stroke from every motif shuffled together. Nothing in it says which strokes are letters.

The places are only in the database. When you tap, the server is asked one question, "is there a letter here?", and says yes or no. Three wrong taps in a row and it stops answering for five seconds, which makes tapping everywhere slower than looking.

![The server sends only the drawing. The places of the letters stay in the database, which answers each tap with yes or no](docs/pictures/how-it-works.png)

Could someone draw the shapes and run text recognition on them? Yes. It is a game for two people who like each other.

### Your own hand

1. MediaPipe finds 21 joints of the hand, in the browser, from files on this site's own address.
2. The joints say where there is certainly skin. The colours there become the measure for the rest of the picture, so there is no fixed idea of what colour skin is. That gives the true edges of the wrist and the width of the fingers.
3. The pattern is tied to guide points along each finger and around the palm, and bent with moving least squares. Letters are mirrored back on a left hand, so they always read the right way round.

![The same pattern on a light, a dark and a sideways hand](docs/pictures/hands.jpg)

These are computer-drawn hands from [`scripts/hands.ts`](scripts/hands.ts), so testing needs no photos of real people.

### On AWS Amplify

| Part | What runs there |
|---|---|
| Static site | React, built with Vite |
| `/api`, `/h`, `/m` | One small Hono server, packaged with `@aws-amplifygen3/adapter-nodejs` |
| Database | Amplify's Postgres, two tables, reached with short-lived sign-ins, so there is no password to leak |
| Clean-up | Hunts are deleted after 60 days; a daily request does it and keeps the free database awake |

It was built and deployed with the AWS Amplify skill from the AWS Agent Toolkit. The record of the install and the first deploy is in [`docs/proof`](docs/proof). It runs on the free plan.

## Privacy

No accounts, no cookies, no trackers. Everything is served from the app itself. The database holds the name you hide, your own name if you give it, the note, and how the hunt went. Your browser remembers the hunts you made, and you can delete them for everyone at any time.

## Run it yourself

You need Node 22.12 or newer. The database runs in memory, so there is nothing to set up.

```
npm install
npm run build
npm run dev:api
```

Then open http://localhost:8787. For live reloading, also run `npm run dev` and open http://localhost:5199.

`npm test` runs 37 tests: that every letter is really hidden and never overlaps another, that the answer never leaves the server, that broken requests are refused, and that the skin edges are found on light, brown and dark hands. The browser checks in [`scripts/`](scripts) (`play.mjs`, `fit.mjs`, `camera.mjs`, `print.mjs`, `access.mjs`) play a whole hunt, fit the hands, use the camera, measure the print and look for accessibility problems. They need Chromium; put its path in `BROWSER_PATH`.

To put it on your own AWS account: `aws amplifygen3 create --name <name>`, then `aws amplifygen3 deploy`.

## What it cannot do yet

* The hand fitting expects an open, flat hand. A fist or a hand seen from the side will look wrong.
* On a background that has the colour of your skin, the edges cannot be found and the pattern may run over them a little.
* Urdu letters are hidden one by one in their separate forms, not joined as in handwriting.

![The printed pattern, with the outline of the hand and a ruler](docs/pictures/print.png)

If you draw it on skin, use natural henna. "Black henna" can contain PPD, a hair dye that can cause blisters and lasting allergies.

## Thanks

Fonts: Rozha One, Mukta and its sisters Mahee, Malar and Vaani, Atma, Manjari, Kalam, Noto Sans Kannada and Telugu, Vazirmatn (all SIL Open Font License). Hand tracking: MediaPipe (Apache 2.0). Letter shaping: HarfBuzz (MIT).

Code: [MIT](LICENSE).

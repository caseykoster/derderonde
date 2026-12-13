# Derde Ronde Flashcards

A static flashcard site with no build step and no dependencies.

## How a session works
- Pick one or more chapters, or **Random 25** to draw 25 cards from all chapters.
- Tap the card to see the answer, then mark **Got it** or **Missed it**.
- A missed card is shuffled back into the remaining cards (never sooner than 3 cards later). It keeps coming back until you get it right.
- At the end you see the cards you missed most, with a button to study only those again.
- Cards always show the Dutch side first.
- Keyboard: `Space` flips the card, `←` or `1` marks it missed, `→` or `2` marks it right.

## Adding a chapter
1. Save the chapter's JSON in `data/`, for example `data/h01.json`.
2. Add a line for it in `data/chapters.json`, in the order you want the chapters listed:
   ```json
   { "id": "h01", "title": "Hoofdstuk 1 – ...", "file": "h01.json" }
   ```
3. Commit and push. Vercel redeploys on its own.

Chapter format (a list of cards, as in `data/les7.json`):
```json
[
  {
    "type": "noun",
    "dutch": "gezag",
    "article": "het",
    "english": "authority",
    "irregular_forms": null,
    "separable": false,
    "notes": "no plural in general use",
    "check_meaning": false
  }
]
```
Only `dutch` and `english` are required. `article` is shown in front of the word ("het gezag"). `type` appears at the top of the card. `irregular_forms` and `notes` appear once the card is flipped. `check_meaning: true` adds a "double-check this meaning" marker.
The loader also accepts other common shapes: a bare array, and keys like `dutch`/`english`, `nl`/`en`, `term`/`definition`, `word`/`translation`, or `example`/`hint` for notes.
A card missing either side is skipped.

## Running locally
Browsers block loading the JSON files when you open `index.html` straight from disk, so serve the folder instead. For example, with the Xcode command-line tools installed (`xcode-select --install`):
```sh
python3 -m http.server 8000
# then open http://localhost:8000
```
Or skip local testing and check Vercel's preview deployment after each push.

## Deploying
Push the repo to GitHub. In Vercel, import the repo with **Framework Preset: Other**, leave the build command empty, and use `.` as the output directory.

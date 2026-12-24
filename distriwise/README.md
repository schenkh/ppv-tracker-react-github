# Distriwise

A distribution engine for indie apps. It answers two questions for each app:

1. **What do the people I want say, in their own words?** It reads competitor App Store reviews and groups them into themes with real quotes and counts.
2. **Which channel is working, and when do I quit the ones that aren't?** It reads a ledger of what you posted and what came back, and gives each channel a verdict.

You do all the posting yourself. Distriwise finds, counts and judges.

It lives in this folder and shares nothing with the tracker app in the rest of the repository.

## Run it

Needs Node 20 or newer. No packages to install.

```sh
cd distriwise
npm run mine -- marigram      # fetch competitor reviews and build the themes
npm run verdict -- marigram   # print a verdict per channel from the ledger
npm run week -- marigram      # write out/marigram/week.html
npm test
```

Behind a proxy, put `NODE_USE_ENV_PROXY=1` in front of the `mine` command.

## One folder per app

`apps/<app>/profile.json` holds:

- **competitors**: App Store names and ids. The id is the number in the app's App Store link.
- **themes**: a label and a search pattern each. Add one whenever you spot a recurring complaint.
- **channels**: each place-plus-action you are testing, with optional rules of its own and a list of `changes` you have made.
- **rules**: the defaults for a test. Three weeks, nine placements and five installs unless a channel says otherwise.

`apps/<app>/ledger.csv` is your record. Copy `ledger.example.csv` to start. Each row is either a **placement** (one thing you sent or posted) or a **result** (numbers read from TestFlight, App Store Connect or the in-app "how did you hear about us?" question).

The ledger, the raw reviews and the generated pages are not committed. This repository is public, and they hold your results and other people's review text.

## How the verdict is decided

| Verdict | When |
|---|---|
| Not started | Nothing logged |
| Keep going | Fewer placements than the minimum, or the time box is still running |
| Continue | Installs reached the threshold and week 2 retention is acceptable |
| Change | First miss. It names the stage to fix: reach, the ask, the store page or retention |
| Stop | A miss after you already made a change |

Installs are the larger of tracked and self-reported, never the sum, because both count the same people. Every verdict says which kind of evidence it rests on. When you make a change, add it to the channel's `changes` list in the profile, so the next miss becomes a stop.

## Limits

- Apple's review feed is undocumented. It gives at most the newest 500 reviews per app per country and could change.
- Theme counts are keyword matches, so they are rough minimums.
- Apple hides campaign numbers below five downloads, and people who see a post and then search the App Store cannot be traced. Verdicts on small numbers are a guide, not a measurement.
- The thresholds are starting guesses. Replace them with your own numbers after the first test.

## Not built yet

- Drafting messages and posts from the themes, and checking them before you send.
- Entering results without editing a CSV file.
- Any source other than App Store reviews.

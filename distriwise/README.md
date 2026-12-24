# Distriwise

A distribution engine for indie apps. It answers three questions for each app:

1. **What do the people I want say, in their own words?** It reads competitor App Store reviews and groups them into themes with real quotes and counts.
2. **Which channel is working, and when do I quit the ones that aren't?** It reads a ledger of what you posted and what came back, and gives each channel a verdict.
3. **Which customer phrase brings installs?** Every placement records the phrase it was built on, and the phrases are ranked by what they produced.

You do all the posting yourself. Distriwise finds, counts and judges.

It lives in this folder and shares nothing with the tracker app in the rest of the repository.

## Start with any app

Needs Node 20 or newer. No packages to install.

```sh
cd distriwise
node src/cli.mjs find mood tracker          # list apps to pick competitors from
node src/cli.mjs init myapp 1194023242 https://apps.apple.com/us/app/bearable/id1482581097
node src/cli.mjs mine myapp                 # fetch their reviews and build the themes
```

`init` takes App Store ids or links and writes `apps/myapp/profile.json` with starter themes that suit most consumer apps.

Behind a proxy, put `NODE_USE_ENV_PROXY=1` in front of commands that fetch.

## Log what you do and what comes back

```sh
node src/cli.mjs log myapp channel=tiktok place=@account asset=slideshow phrase=wish hook="first line" minutes=30 reach=1200
node src/cli.mjs log myapp kind=result channel=tiktok phrase=wish installs_tracked=6 installs_self_reported=4 active_week2=3
node src/cli.mjs verdict myapp              # verdict per channel and the phrase leaderboard
node src/cli.mjs week myapp                 # writes out/myapp/week.html
```

- A **placement** is one thing you sent or posted. A **result** is a number you read from TestFlight, App Store Connect or the in-app "how did you hear about us?" question.
- `phrase` is a theme id from the profile, or any short label of your own.
- The first time you log a channel it is added to the profile with the default rules.

The ledger is a plain CSV file at `apps/<app>/ledger.csv`, so you can also edit it in a spreadsheet.

## With a coding agent

The repository includes a skill at `.claude/skills/distriwise/`. In Claude Code, ask for things like "set up Distriwise for my habit app", "find better themes in the reviews" or "log yesterday's post and give me the verdicts". The agent reads the reviews and writes theme patterns for you, which replaces the starter themes with ones that fit your market.

## The profile

`apps/<app>/profile.json` holds:

- **competitors**: App Store names and ids.
- **storefronts**: country codes to read reviews from, such as `["us", "gb"]`.
- **themes**: an id, a label and a search pattern each.
- **channels**: each place-plus-action you are testing, with optional rules of its own and a list of `changes` you have made.
- **rules**: the defaults for a test. Three weeks, nine placements and five installs unless a channel says otherwise.

Your ledger, the raw reviews and the generated pages are not committed. This repository is public, and they hold your results and other people's review text.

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

- Apple's review feed is undocumented. It gives the newest 500 reviews per app per country, and when read too fast it answers with empty pages instead of an error. The miner paces itself, waits and retries, and tells you which apps gave no answer. Run `mine` again later to fill the gaps: saved reviews are kept, so the archive grows with every run.
- Theme counts are pattern matches, so they are rough minimums and some quotes will be off-topic.
- Apple hides campaign numbers below five downloads, and people who see a post and then search the App Store cannot be traced. Verdicts on small numbers are a guide, not a measurement.
- Installs count toward a phrase only on ledger rows that name it. To compare phrases properly, give each its own tracked link.
- The thresholds are starting guesses. Replace them with your own numbers after the first test.

## Not built yet

- Pulling install numbers from App Store Connect automatically.
- An in-app "how did you hear about us?" component.
- A hosted version, accounts, or anything paid.
- Any source other than App Store reviews.

## Tests

```sh
npm test
```

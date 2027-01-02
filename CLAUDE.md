# STREAK IT: build brief

STREAK IT is a phone-friendly web app for keeping a daily fitness streak. `PRD.md` says what to build and why. This file covers how. `screens/` shows the design.

If these disagree, follow: the owner's latest message, then `PRD.md`, then this file, then the screens.

**Name:** STREAK IT, always in capitals, and in italics wherever the app shows it as its logo. It was called Streak Beat until December 30, 2026. The repo, web address, record names and `streakbeat` storage keys keep the old name on purpose: changing them would lose people's workouts and sign them out.

## Working with the owner

- The owner is not a full-time developer. Explain choices in plain words and lead with a recommendation.
- Keep it simple. Question any feature that slows down logging.
- Work in phases. Stop after each one so the owner can try it.
- Ask before changing a rule marked **Decided**.

## Decided

- Bluesky sign-in. Workouts are stored in each user's own Bluesky account and are public.
- Manual logging only at launch. No Strava code yet.
- Any logged workout keeps the streak going, however short. Changed January 1, 2027; it used to need 30 minutes a day.
- Active recovery (easy walk, stretching, sauna) counts the same way.
- A user has 24 hours after a day ends to log it. Yesterday can be logged until midnight tonight.
- After that, a missed day ends the streak, even for illness or injury. There is no pause.
- The longest streak stays visible after a reset.
- Time is entered in minutes and seconds, with 30, 45 and 60 minute quick picks.
- Heart rate and effort stay on the device unless the user shares them for that workout. The switch starts off every time.
- Teams have no rankings. Reactions are thumbs up, smile, 💪🏽 and heart.

## Decided for phase 1 (December 27, 2026)

- **Log screen:** "Save workout" stays fixed at the bottom and "Add details" starts closed. The mockup shows it open only so every field is visible.
- **Late logging:** follow the at-risk behavior in "Streak logic" below.
- **Record names:** use the names in "Data" below.
- **Editing older workouts:** once the logging window closes (after yesterday), activity, day and time are locked. Distance, message, heart rate and effort can still change, and the workout can still be deleted.
- **Team tab:** hidden until phase 3.
- **Photos:** added on the Done screen, or later from the feed.
- **Effort:** saved only if the user moves the slider.

## Decided for phase 2 (December 28, 2026)

- **Card style:** the photo fills the whole card and stays clear down to the 30 bars. The midnight gradient starts below the bars, and the number and bars have a soft shadow so they stay readable. Without a photo, use midnight with the orange topographic map lines (`src/topo.ts`).
- **Card contents:** streak, activity, time, distance and pace. Heart rate shows on the user's own feed, and on a shared card only when they turn on "Show heart rate" on the share screen, which starts off every time. Never effort, and never either one in the caption or the streak stats card.
- **Bluesky caption:** filled in (using the workout's message if there is one), and editable before posting.
- **Hashtags:** every Bluesky caption ends with `#StreakIt #echaleganas`. `#echaleganas` is also printed under the name on every shared picture, because a website can't fill in an Instagram caption. It isn't on the cards in the feed.
- **Shapes:** 4:5 for Bluesky and the app's feed, square for Instagram posts (Instagram cropped the top off 4:5), 9:16 for Stories.
- **Instagram:** through the phone's share menu, because a website can't post there directly. One "Share to Instagram" button sends the shape on screen. The Story / Post switch starts on Story, because a post picture sent to a Story leaves blank space around it. Bluesky always gets 4:5. In a Story the photo stays visible from top to bottom.

Chosen while building, open to change:

- The Done screen appears after a new workout when the streak isn't at risk. Otherwise the app returns Home. Any workout can be shared later from the feed.

## Decided for the feed and Streak tab (December 30, 2026)

These replace the Home design in `screens/1-home.png`.

- **Tabs:** Home, Streak, Settings.
- **Home** is a feed of every workout, newest first, on the 4:5 card, whether or not there is a streak. Only the at-risk warning can sit above it; there is no progress count for today. "Log workout" stays fixed at the bottom.
- **Card number:** 30% smaller than in the Done design, so more of the photo shows. Over a photo, the number, the words beside it and the bars are smaller again, by about a third.
- **Bars on the card:** always all filled, as decoration, because any length counts.
- **Days with no workout:** a line such as "2 rest days". Today and yesterday are never called rest days, because they can still be logged.
- **Date on the card:** orange digital numbers such as `12 28 '26`, like the date a point-and-shoot camera prints on photos. Small and not bold. The font is DSEG7 Classic Regular (`src/fonts`, free to use under the SIL Open Font License).
- **Name on the card:** 30% bigger than first designed. In Stories it sits lower, to leave room for Instagram's profile row.
- **Under the card:** the message and its three buttons are black (`#000`).
- **Message:** up to 140 characters under the card, public, written on the Log screen or in the feed. It replaces the note and is still stored as `note`.
- **Photos:** saved with the workout in the user's Bluesky account, and public. The app says so next to the photo button, and saves only when the user taps "Save photo" or posts to Bluesky.
- **Streak tab:** streak, longest streak, number of activities, time, and distance for each activity, all for the current streak. At risk, it counts the streak that can still be saved.
- **Share my streak:** a button on the Streak tab opens a second card for Bluesky and Instagram. It shows the current streak (or the longest, if there is none), then all-time totals: miles for each activity, or time if it has none. The background is midnight with the same orange map lines, and no photo.
- **Chart:** all active time, not just the current streak. Day shows each workout, Week and Month a bar per day, Year a bar per month.

## Code to reuse

The owner's earlier apps are public on GitHub. Copy from them, and do not change those repos.

| Need | Source |
| --- | --- |
| Bluesky sign-in | `src/auth.ts` in [shipit](https://github.com/911Idonotcode/shipit) |
| Sign-in metadata and site address | `vite.config.ts` in shipit |
| Free hosting | `.github/workflows/deploy.yml` in shipit |
| Handle look-up while typing | `src/typeahead.ts` in shipit |
| Saving and reading records | `src/data.ts` in shipit |
| Teams, invites, reactions (phase 3) | `src/data.ts`, `src/members.ts` and `src/main.ts` in shipit |
| Share card (phase 2) | `src/share.ts` in shipit |
| Private data on the device, download and delete | [grit-to-growler](https://github.com/911Idonotcode/grit-to-growler) |

Stack: TypeScript and Vite, no framework, no server, hosted on GitHub Pages.

Do not carry over:

- The movie quotes, holiday theme, training plans or `runadvent` names.
- The privacy text in shipit. It says photos stay on the device, but saving a picture uploads it to the user's public account.
- shipit's `client_name`, default site address or storage keys. STREAK IT needs its own.

## Data

Record names, all under `io.github.911idonotcode.streakbeat`:

| Record | Fields |
| --- | --- |
| `.profile` | name, units, teams, createdAt |
| `.workout` | date, activity, durationSeconds, distanceMeters (optional), note (optional), photo with photoX and photoY (optional), heartRate and effort (only if shared), createdAt |
| `.team`, `.reaction` | Phase 3 |

- `date` is the user's local calendar date as text, such as `2026-12-27`. Never work it out again from `createdAt`, or travel would move old workouts to other days.
- Bluesky records can't hold decimals, so round meters and seconds to whole numbers.
- Create one record per workout, so several can share a day.
- Store distance in meters and time in seconds. Convert only for display.
- Work out streaks from the workouts. Do not store the number as the source of truth.
- Store heart rate and effort on the device, linked to the workout's record. If shared, add them to the public record. If sharing is turned off later, remove them, and tell the user that others may already have seen or copied them.
- Use storage keys that start with `streakbeat:` and include the user's account ID (DID). All the owner's GitHub Pages apps share one web address, so they can read each other's browser storage.
- shipit's sign-in library uses one fixed storage name for every app on that address. `vite.config.ts` renames it for STREAK IT, so signing in here does not disturb the owner's other apps. Keep that when updating the library.

## Streak logic

Put this in its own file with no screen code, and write the tests first. Move between days by calendar date, not by adding 24 hours, because clock changes make some days 23 or 25 hours long.

1. A `date` qualifies when it has at least one workout, of any length.
2. If yesterday qualifies, count back from today when today qualifies, or from yesterday when it doesn't.
3. If yesterday does not qualify and the day before does, the streak is **at risk**. Show the earlier streak with "Log yesterday by midnight to keep your streak."
4. If neither qualifies, the streak is 1 when today qualifies and 0 when it doesn't.
5. The longest streak is the longest run of qualifying days ever logged.

Tests to include:

| Case | Expected |
| --- | --- |
| A workout of any length, even 1 second | Counts |
| Two workouts on one day | One day |
| Sauna | Counts |
| Days 1 to 12 done, nothing yet on day 13 | 12, safe until the end of day 14 |
| Day 13 missed, opened on day 14 | 12, at risk |
| Day 13 missed, day 14 logged first, then day 13 logged on day 14 | 14 |
| Day 13 missed, day 14 logged, opened on day 15 | 14 qualifies, so the streak is 1; longest is 12 |
| Day 13 and day 14 both missed, opened on day 15 | 0; longest is 12 |
| Log dated two days ago | Refused |
| Log dated tomorrow | Refused |
| Month end, year end, leap day and clock changes | Count as normal days |
| A day's only workout is deleted | Streak is worked out again |

The app can only enforce the 24-hour limit on its own Log screen. Users own their records and could edit them with other tools. That is acceptable, because there are no rankings or prizes.

## Design

Match `screens/`. The PNG files show the look, and the HTML files hold exact sizes and colors. The HTML is a still picture, not app code. Names and numbers in it are samples.

- Font: Archivo.
- Colors: ember `#C2410C`, midnight `#14213D`, blue `#2563EB`, recovery green `#15803D`, background `#F5F6F8`, secondary text `#56607A`.
- Signature element: a row of 30 small bars.
- Do not use Strava's orange (`#FC5200`), logos or layouts, or Runna's.
- Buttons are at least 44 px tall. Never use color alone to carry meaning.
- Screens still to design: sign-in, first use, Settings, streak at risk, and restart after a reset.

## Phases

**Phase 1: solo streak**

- Sign-in with Bluesky, sign-out, and a notice before the first log that workouts are public
- Home and Log screens
- Edit and delete a workout
- Current and longest streak
- Settings: name, miles or kilometers, download my data, delete my data
- Deployed to GitHub Pages and usable on an iPhone and an Android phone

Done when all streak tests pass and the owner has logged a real workout from a phone. Also check that signing in here does not sign the user out of the owner's other apps, since they share a web address.

**Phase 2: sharing.** Done screen, streak card, photo, Bluesky post and Instagram sharing. Heart rate goes on a card only when the user turns it on for that card.

**Phase 3: teams.** Create, invite, join, leave, team view and reactions.

**Phase 4: small test.** 5 to 10 people for two weeks.

**Later: Strava.** Read "Data, privacy and Strava" in `PRD.md` first. Do not start until the owner has a written answer from Strava, because its rules appear to conflict with public storage.

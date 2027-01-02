# STREAK IT PRD

Dec 27, 2026 · Andres

STREAK IT is a simple phone-friendly web app that helps anyone, from walkers to triathletes, start and keep a daily fitness streak. Any logged workout counts, whatever the activity or length. The first version uses manual logging, Bluesky sign-in, teams and shareable streak cards.

## Problem, users and goals

People who want to move consistently need a simple way to see progress and stay accountable, whatever their sport or level.

**Who it’s for:** anyone starting or keeping a fitness streak, from a first daily walk to triathlon training.

**What it must do**

1. Make logging a workout quick and obvious.
2. Show the current streak at a glance.
3. Make the streak easy to share, to motivate others and stay accountable.

**Design principle:** keep it simple. A feature that slows down logging waits.

**Proposed success measures for the first 60 days**

| Measure | Target to confirm |
| --- | --- |
| New users who log a workout on day one | 70% |
| New users who reach a 7-day streak | 40% |
| Users who share at least one streak card | 25% |
| Time to log a workout | Under 30 seconds |

These targets are starting guesses, not benchmarks.

## Streak rules

A streak grows by one for each calendar day with at least one workout logged, of any length. Active recovery counts. (Changed January 1, 2027; it used to need 30 minutes.)

| Day type | Examples | Counts |
| --- | --- | --- |
| Workout | Walk, run, ride, swim, strength, triathlon training | Yes |
| Active recovery | Easy walk, stretching, sauna | Yes |
| Nothing logged, for any reason |  | No, the streak resets |

**Confirmed details**

- Several workouts on one day count as one day.
- A day follows the user’s own time zone.
- Users get 24 hours after a day ends to log it. Yesterday’s workout can be logged until midnight tonight; after that, the streak ends.
- Until that deadline, Home keeps showing the earlier streak, marked “at risk”.
- After the deadline, a workout’s activity, day and time are locked, so an old day can’t be changed to revive a streak. Other details can change, and it can still be deleted.
- A missed day ends the streak, including for illness or injury. There is no pause. Users restart at day 1 when they’re ready, and their longest streak stays visible.

## MVP scope

The first version covers logging, the streak, sharing and teams. Much of it can start from two existing apps.

| In the MVP | Starting point |
| --- | --- |
| Bluesky sign-in | [Move-Mas](https://github.com/911Idonotcode/shipit) |
| Manual workout logging | Adapt Move-Mas, add activities and fields |
| Current and longest streak | New rules, as above |
| Streak card for Bluesky and Instagram | Move-Mas share card, redesigned |
| Teams, invite links and reactions | Move-Mas |
| Download or delete my data | [Grit to Growler](https://github.com/911Idonotcode/grit-to-growler) |

**Later:** Strava import, reminders, badges, training plans, and a native phone app.

**Not planned:** rankings, coaching or medical advice.

## Screens and logging

The core path is three steps: open the app, log a workout, share the streak.

1. **Home:** one large “Log workout” button, and a feed of every workout, on or off a streak.
2. **Log:** choose today or yesterday (today is preselected), pick an activity, enter time, save. Everything else sits under “Add details”.
3. **Done:** the updated streak and a ready-made card to share.
4. **Streak:** the current streak, its activities, time and distance, and a chart by day, week, month or year.
5. **Team:** teammates’ streaks and pictures, with reactions.
6. **Settings:** name, units, privacy and data controls.

| Field | Required | Notes |
| --- | --- | --- |
| Activity | Yes | Recent activities appear first |
| Time | Yes | Entered in minutes and seconds, with quick picks for 30, 45 and 60 minutes |
| Distance | No | Only for activities where it applies |
| Pace | Automatic | Worked out from time and distance |
| Average heart rate | No | Beats per minute; private unless the user shares it |
| Perceived effort | No | 1 (very easy) to 10 (all out); saved only if the user sets it; private unless the user shares it |
| Photo and message | No | Message is up to 140 characters. Photo appears on the workout’s card |

## Look and feel

The app should feel at home beside Strava and Runna without copying either. Strava’s [API Policy](https://www.strava.com/legal/api_policy) (section 5.2) bars connected apps from imitating its look, imagery or brand identity.

**What to borrow:** the habits people already know, such as white cards, large bold numbers, one bright action color, and a simple bottom menu.

**What to avoid:** Strava’s signature orange (#FC5200), either company’s logo or icons, and screen-for-screen layouts.

| Use | Proposed color |
| --- | --- |
| Main button and streak number | Ember #C2410C |
| Headings and dark surfaces | Midnight #14213D |
| Links and progress | Blue #2563EB |
| Active recovery | Green #15803D |
| Background | Light gray #F5F6F8 with white cards |

Each screen gets one main action. Buttons should be easy to reach with a thumb, and color never carries meaning alone.

## Data, privacy and Strava

Workouts are saved publicly in each person’s Bluesky account. That suits manual logging but conflicts with Strava import as planned.

### Public and private data

| Public, in the user’s Bluesky account | Private, on the user’s device by default |
| --- | --- |
| Name, teams, activity, time, distance, streak | Heart rate and perceived effort |
| Messages and photos the user saves |  |

- Heart rate and effort become public only when the user turns on sharing for that workout. The switch is off each time.
- A share card shows heart rate only when the user turns on “Show heart rate” for that card. That switch is also off each time.
- The app says plainly, before the first log, that workouts are public.
- Data kept on the device is lost if the user changes phones or clears the browser, so a download option matters.

### Strava, after launch

Strava’s terms, effective June 1, 2026, set these limits ([policy](https://www.strava.com/legal/api_policy), [agreement](https://www.strava.com/api-agreement)):

- **Visibility:** data imported from Strava may be shown only to the person it belongs to. Section 6.1 hints at an exception for smaller apps but doesn’t explain it.
- **Storage:** imported data can be cached for up to seven days.
- **Cost and size:** the developer needs a Strava subscription. Apps start at one user, can move to 10 without review, and need approval beyond that ([summary](https://sahha.ai/blog/strava-api-changes-2026/)).
- **Competition:** apps may not compete with or replicate Strava’s functionality.

Saving a Strava workout to a public Bluesky account, team board or share card appears to break the visibility rule. Strava import therefore needs private storage and a written answer from Strava on streaks and sharing.

## Build order and open decisions

Build the solo streak first, because teams and sharing depend on it.

1. **Mockup:** Home, Log, Done and Team screens (done, in the `screens` folder)
2. **Solo streak:** sign-in, logging, streak rules and data controls
3. **Sharing:** the streak card
4. **Teams:** invites, team view and reactions
5. **Small test:** 5 to 10 people for two weeks, then fix what slows them down
6. **Strava:** only after Strava answers the questions above

**Decide before building**

- [ ] Is the name STREAK IT free to use? Check trademarks, app stores and web addresses before launch.
- [ ] Are the success targets right?

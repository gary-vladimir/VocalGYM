<div align="center">

<img src="public/icon.svg" width="76" height="76" alt="">

# Vocal Gym

**A daily workout for your voice.**

It listens through your microphone, shows your pitch live against the target notes,<br>
and lights each note up while you are on it.

Runs in your browser, on your machine. No account, no server, nothing leaves the tab.

<br>

<img src="docs/media/hero.png" width="100%" alt="The Vocal Gym player on a desktop display and on an iPhone. Target notes of a major scale scroll toward a playhead and fill with gold where the singer's voice is on them. A tuner strip underneath reads “On the note”.">

</div>

## What it is

Vocal Gym is a practice app for singers. Open it, press one button, and you are singing the day's set: warm-ups, scales, intervals, arpeggios and gentle range work, closed by a short melody and a cool-down. While you sing, the app tracks your pitch around 180 times a second and draws it over the notes you are aiming for, so you can see at once whether you are flat, sharp or in tune.

Every exercise is moved into the notes your own voice can reach. A two-minute test measures your comfortable range, and the app widens it a semitone at a time as the notes at the edge become reliable. After each take you get a score, a note-by-note breakdown and your own recording to listen back to.

- **42 exercises and melodies**, built from published voice-teaching and voice-therapy sources ([the research](docs/exercise-research.md))
- **Live feedback with no noticeable lag**: pitch detection runs on the audio thread, in the browser
- **Five-part scoring** of every take, with the recording replayed against the piano
- **A map of your voice**: how reliably you land each note of your range, and which way you lean
- **Adapts as you improve**: three routine lengths, harder variations that unlock, extra work aimed at your weakest notes
- **Private by design**: no network calls, bundled fonts, history kept in this browser only, recordings never saved

## A session, start to finish

![Four iPhone screens in a row: today's workout with five of fifteen exercises done; the Major scale exercise with its instructions and a microphone check; the same exercise being sung with notes lighting up gold; the results screen with a score of 94.](docs/media/session.png)

Today's set is one tap away. Each exercise opens with what to sing and a line confirming the microphone can hear you. Then you sing, and the results follow.

## The tour

### Today

![The Today screen on a desktop display, with the set list, streak, range and suggestions, beside an iPhone showing the “Workout complete” recap.](docs/media/today.png)

The home screen is the day's set, and nothing else competes with it. Finished exercises carry their score. Choose the **full routine**, a **short five-minute** version or a **tired voice** day of soft sounds only. To the side: your streak, your range on a keyboard, and one sentence about what your recent takes say, with a few exercises worth the extra minutes. Finishing the set ends on a recap that compares each exercise with the last time you sang it.

### The player

![The player on a desktop display. Bars for each note of a rising scale; the sung ones are filled gold with the voice traced over them in pale blue and gold. Underneath: target note B3, a tuner needle in the in-tune zone, “On the note”, and transport buttons.](docs/media/player.png)

One screen that never scrolls while you sing.

- **The lane.** Target notes move toward the playhead. Your voice is drawn over them, pale blue while it is off a note and gold while it is on it, and each note fills with gold exactly where you held it.
- **The tuner strip.** Target note, your note, the error in cents, and a needle with your in-tune zone marked.
- **One line of coaching.** “On the note”, “A touch higher”, “Lower”. Corrections wait a moment before they appear, so the slide between two notes never flashes advice at you.
- **Piano guide.** A chord or the whole pattern before each rep, and optionally the piano along with you.
- **Watch a demo.** A built-in singer performs any exercise first, so you can see and hear it. Works without a microphone.
- **Looking after your voice.** “It feels strained” stops the take and keeps that exercise lower for a week. If the top note goes missing two reps in a row, the exercise ends there on its own.

Space starts, pauses and resumes. Singing a whole octave away from the target is treated as a range matter, not a tuning one, and is judged inside the target's octave.

### Results and Listen back

![The results on a desktop display, with the whole take drawn on one strip and a playback cursor moving across it, five metric cards and a chart of the error on each note. An iPhone beside it shows a score ring reading 94 with three stars and “New best, up from 88”.](docs/media/results.png)

Every take ends with a score out of 100, up to three stars, and one sentence of advice drawn from how the take actually went.

- **Your take** on a single strip: every target note with your pitch drawn over it.
- **Listen back.** Your recording replayed against the piano, with a cursor on the strip. Click anywhere to hear that moment. The recording lives in the tab's memory and is gone when you leave the screen.
- **Five measures**: pitch accuracy, time on the note, steadiness, landing each note, voice heard.
- **Note by note**: how many cents sharp or flat you landed on each note of the pattern, averaged over the reps.

Enter moves on to the next exercise; R tries again.

### Progress and the voice map

![The Progress screen on a desktop display, showing a 30-day score trend, the voice map with one key selected and described as “C#4: on the note 63% of the time, usually 13 cents flat”, accuracy by kind of exercise and a practice calendar. An iPhone beside it shows the streak, days practised, time singing and weekly average.](docs/media/progress.png)

- **Score trend** for the last 30 days, with the weekly average and how it moved.
- **The voice map.** One key for every note of your range, brighter the more often you sing it in tune, with a mark above or below when you usually land sharp or flat there. One button starts an exercise on your four least reliable notes.
- **Accuracy by kind of exercise**, and your overall lean toward flat or sharp.
- **Practice calendar** for the last 13 weeks, your range over time, and recent takes.

### Free sing

![The Free sing screen on a desktop display. A pitch line wanders up and settles onto a highlighted reference note, G3, where it turns gold. The tuner reads “On the note”.](docs/media/free-sing.png)

No exercise and no score. Sing anything and watch your pitch draw itself. Switch on a reference note to practise holding one pitch: the line turns gold while you are on it, and the screen keeps the range you covered and your longest steady note.

### Exercises and melodies

![The exercise library on a desktop display and on an iPhone: cards for each exercise with its kind, difficulty, what to sing and the best score so far, and filter chips for each kind.](docs/media/library.png)

Everything in the daily sets can also be practised on its own.

| Kind | Count | Examples |
|---|:-:|---|
| Warm-up | 8 | Gentle hum, lip trill siren, straw phonation, “ng” siren |
| Sustain | 3 | Soft “ee” hold, five power notes, steady hold |
| Pitch | 2 | Match the note, your dimmest notes |
| Scales | 3 | Three-note scale, five-note scale, major scale |
| Intervals | 4 | Fifths and octaves, thirds to octaves, octave leap |
| Arpeggios | 4 | Major arpeggio, staccato arpeggio, descending “nya” |
| Agility | 2 | Nine-note scale, fast run |
| Range | 6 | Octave-and-a-half lip trill, “mum”, “goog”, top note touch |
| Cool-down | 3 | Yawn-sigh slides, descending hum, buzz-down glides |
| Melodies | 7 | Ode to Joy, Twinkle Twinkle, Jingle Bells, Frère Jacques, Auld Lang Syne, Amazing Grace, Row Your Boat |

The melodies are public-domain tunes sung on “la”. Each full daily set includes one, after the work and before the cool-down, chosen to fit inside your range.

### Fitted to your voice

![The range test on a desktop display: step two of three, “How low can you go, comfortably?”, with the sung note G#2 in gold and a bar filling while it is held. An iPhone beside it shows the first-run screen, “A daily workout for your voice”.](docs/media/range.png)

On first run you say where you are starting and what matters most, then take the **range test**: speak for a moment to set the starting note, then sing each note back and hold it for a second while the notes step lower, then higher. The app keeps a comfortable range a few semitones inside the extremes it found. You can also pick the closest voice type, or nudge the edges by hand.

From then on the app adjusts itself:

- **Routines by level.** About 10, 15 or 20 minutes a day, plus the short and tired-voice sets.
- **Harder variations.** Three sessions in a row at 85 or more replaces an exercise with its next variation.
- **Range growth.** The “top note touch” and “bottom note touch” exercises reach one note past your comfortable edge. When that note holds in tune in three of the last five sessions, the edge moves one semitone, at most once a week.
- **Level suggestions.** A steady run of high scores offers the next level; a hard stretch or repeated strain offers a gentler one.

<sub>The renders above are captures of the running app at desktop and iPhone sizes, with sample practice history, placed in device frames.</sub>

## How it works

```mermaid
flowchart TB
  mic([Microphone]) --> detect["Pitch detection<br/>AudioWorklet, every 5 ms"]
  detect --> tracker["Voice tracker<br/>noise gate, octave fix"]
  lib["Exercise library"] --> timeline["Timeline<br/>pattern moved into your range"]
  timeline --> piano["Piano guide<br/>scheduler and synth"]
  piano --> out([Headphones])
  tracker --> player{{Player}}
  timeline --> player
  player --> lane["Pitch lane<br/>lit notes, trace, tuner"]
  player --> score["Scoring"]
  score --> store[("localStorage")]
  store --> plan["Daily plan, insights, voice map"]
```

**Hearing you.** The microphone feeds an AudioWorklet that runs the McLeod Pitch Method (an FFT-based normalised square difference function) over a 2048-sample window every 256 samples: a new estimate roughly every 5 ms, for voices from 60 to 1500 Hz. A tracker then turns raw estimates into clean observations: a noise gate that learns the room, separate thresholds for starting and continuing a note, a short onset debounce, and removal of octave glitches. Each observation is stamped with the time it was sung and corrected for the output and input latency, so your voice is compared with the note that was sounding when you sang it.

**Scoring.** Each note is judged on the median error of its voiced frames, skipping the attack. Inside the *perfect* band a note earns full credit, falling to half at the edge of the *good* band:

| Setting | Perfect | In tune |
|---|:-:|:-:|
| Forgiving | 20 cents | 50 cents |
| Standard | 15 cents | 35 cents |
| Strict | 10 cents | 25 cents |

The take's score is 45% pitch accuracy, 25% time on the note, 10% steadiness of held notes, 10% how quickly each note is landed and 10% how much of the exercise had a voice in it. Slides get twice the tolerance, and noisy sounds such as lip trills and straw phonation get a few extra cents.

**Where things live**

| File | What it does |
|---|---|
| `src/audio/pitch.ts` | McLeod pitch detection, dependency-free so it runs in the worklet and in tests |
| `src/audio/pitch-worklet.ts` | Buffers microphone samples on the audio thread and emits a pitch frame every hop |
| `src/audio/tracker.ts` | Noise gate, voiced/unvoiced hysteresis, octave-glitch removal |
| `src/audio/engine.ts` | The one AudioContext: microphone in, pitch frames out, in-memory recording of the take |
| `src/audio/scheduler.ts`, `synth.ts` | Play a timeline's piano part slightly ahead of the audio clock |
| `src/exercises/library.ts` | The 35 exercises and 7 melodies |
| `src/exercises/timeline.ts` | Moves a pattern into the singer's range, rep by rep; also the demo singer |
| `src/exercises/score.ts` | Per-note and whole-take scoring |
| `src/exercises/plan.ts` | Daily routines, variation unlocks, suggestions, melody of the day |
| `src/exercises/insights.ts` | Flat/sharp tendency, weakest area, voice map, day recap, practice calendar |
| `src/exercises/voice.ts` | Voice types, comfortable range, the range-test stepper |
| `src/ui/lane.ts` | The canvas pitch lane shared by the player, Free sing and the take replay |
| `src/ui/*.tsx` | The screens: Today, Player, Summary, Recap, Library, Tuner, Progress, RangeTest, Settings |
| `src/store.ts` | Everything the app remembers, in `localStorage` |

Built with Preact, TypeScript and Vite. The only runtime dependencies are Preact and the two bundled typefaces.

## Run it

Everything runs inside the dev container, so nothing is installed on the host:

```sh
docker compose -f .devcontainer/compose.yml up -d
docker exec vocal-gym-dev npm install
docker exec -d vocal-gym-dev npm run dev
```

Open http://localhost:5180 in Chrome and allow the microphone. Headphones are recommended: the microphone then hears only you, not the piano. Without them, turn on “Singing without headphones” in Settings, which enables echo cancellation and plays each pattern before you sing instead of along with you.

Tests, type-check and a production build:

```sh
docker exec vocal-gym-dev npm test
docker exec vocal-gym-dev npm run typecheck
docker exec vocal-gym-dev npm run build
```

The 58 tests cover the pitch detector, the voice tracker, the exercise library, timelines, the range test and the insights. One of them runs the demo singer through every exercise in the library and checks it scores 85 or more, so the player can be exercised end to end without a person at the microphone.

### On a phone

Below 720 px wide the app switches to a phone layout: a bottom tab bar, a stacked tuner, the main button of each screen within thumb reach, padding for the notch and home indicator, and a screen that stays awake while you sing. It ships a web manifest, so it can be added to the Home Screen and opened full screen.

Browsers only open the microphone on a secure origin, and the dev container publishes its port to this computer alone (`127.0.0.1:5180`). To use the app on a phone, serve the production build (`dist/`, plain static files) over HTTPS.

## Your data

There is no backend. Your range, settings, scores and voice map are kept in this browser's `localStorage`. Audio is analysed in the tab; the recording of a take is held in memory for Listen back and discarded when you leave the results. Fonts are bundled, so the app makes no network requests once loaded. “Delete all data” in Settings removes everything.

## Documentation

- [docs/exercise-research.md](docs/exercise-research.md): the research behind the exercises, the range test, the daily routines and the scoring, with sources
- [about.md](about.md): the original brief the app was built from

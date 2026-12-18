# Vocal Gym

A local daily singing workout. It listens through your microphone, shows your pitch live against the target notes, and lights each note up while you are on it. Exercises are transposed to your measured range. Everything runs in the browser on this machine; nothing is sent anywhere (fonts are bundled, recordings never leave the tab).

## Run

Everything runs inside the dev container (nothing is installed on the host):

```sh
docker compose -f .devcontainer/compose.yml up -d
docker exec vocal-gym-dev npm install
docker exec -d vocal-gym-dev npm run dev
```

Open http://localhost:5180 in Chrome and allow the microphone. Headphones are recommended.

Tests, type-check and a production build:

```sh
docker exec vocal-gym-dev npm test
docker exec vocal-gym-dev npm run typecheck
docker exec vocal-gym-dev npm run build
```

## What is in it

- **Today**: the day's set, one tap from singing. Finished exercises carry their score; the set ends with a melody of the day and a recap.
- **Player**: one screen, no scrolling. Target notes scroll toward the playhead and fill with gold exactly where your voice is on them; a tuner strip and one line of coaching sit underneath. Space starts, pauses and resumes.
- **Watch a demo**: a built-in singer performs any exercise so you can see and hear it before you try. Works without a microphone.
- **Results**: score, the whole take on one strip, per-note error, and **Listen back**: your recording replayed against the piano, with a cursor you can click to jump.
- **Free sing**: no exercise, just your pitch drawn live, with an optional reference note to hold.
- **Progress**: score trend, a **voice map** (how reliably you sing each note of your range, and whether you lean flat or sharp there) with a one-click exercise on your least reliable notes, practice calendar, accuracy by kind of exercise, range history.
- **Melodies**: seven public-domain tunes sung on "la", moved into your range.

## How it works

- `src/audio/pitch.ts`: McLeod pitch detection (FFT-based NSDF), run every ~5 ms in an AudioWorklet (`pitch-worklet.ts`).
- `src/audio/tracker.ts`: noise gate, voiced/unvoiced hysteresis, octave-glitch removal.
- `src/audio/engine.ts`: the one AudioContext: microphone in, pitch frames out, in-memory recording of the take.
- `src/audio/scheduler.ts`: plays a timeline's piano part slightly ahead of the audio clock (live and when listening back).
- `src/exercises/library.ts`: 35 exercises built from `docs/exercise-research.md`, plus 7 melodies.
- `src/exercises/timeline.ts`: transposes a pattern to the singer's range, rep by rep; also the demo singer.
- `src/exercises/score.ts`: per-note scoring (accuracy, time on note, stability, transitions, coverage).
- `src/exercises/plan.ts`: daily routines, variant unlocks, recommendations, melody of the day.
- `src/exercises/insights.ts`: flat/sharp tendency, weakest area, voice map, day recap, practice calendar.
- `src/ui/lane.ts`: the canvas pitch lane, shared by the player, free sing and the take replay.

## Testing without singing

The player can be exercised end to end without a person at the microphone: "Watch a demo" drives the lane with the built-in singer, and `npm test` runs that same singer through every exercise and checks it scores 85 or more.

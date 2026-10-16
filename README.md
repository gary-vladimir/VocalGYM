# Vocal Gym

A local daily singing workout. It listens through your microphone, shows your pitch live against the target notes, and scores each exercise. Exercises are transposed to your measured range. Everything runs in the browser on this machine; nothing is sent anywhere.

## Run

Everything runs inside the dev container (nothing is installed on the host):

```sh
docker compose -f .devcontainer/compose.yml up -d
docker exec vocal-gym-dev npm install
docker exec -d vocal-gym-dev npm run dev
```

Open http://localhost:5180 in Chrome and allow the microphone. Headphones are recommended.

Tests and type-check:

```sh
docker exec vocal-gym-dev npm test
docker exec vocal-gym-dev npm run typecheck
```

## How it works

- `src/audio/pitch.ts`: McLeod pitch detection (FFT-based NSDF), run every ~5 ms in an AudioWorklet (`pitch-worklet.ts`).
- `src/audio/tracker.ts`: noise gate, voiced/unvoiced hysteresis, octave-glitch removal.
- `src/exercises/library.ts`: 34 exercises built from `docs/exercise-research.md`.
- `src/exercises/timeline.ts`: transposes a pattern to the singer's range, rep by rep.
- `src/exercises/score.ts`: per-note scoring (accuracy, time on note, stability, transitions, coverage).
- `src/exercises/plan.ts`: daily routines, variant unlocks, recommendations.

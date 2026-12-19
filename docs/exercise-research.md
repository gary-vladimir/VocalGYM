# Vocal Gym: Exercise Research and Specification

Research basis for Vocal Gym's exercise data, range test, daily routines and scoring. Each exercise in section 3 is written so it can be turned directly into data.

> **Status: the app is finished, and this is the document it was built from.** The shipped library (`src/exercises/library.ts`) has 35 exercises and 7 public-domain melodies. It follows section 3 but is not a one-to-one copy: some patterns gained easier or harder variations, and the melodies and the “Your dimmest notes” drill were added during the build. The routines (section 4) and the scoring (section 5) are implemented in `src/exercises/plan.ts` and `src/exercises/score.ts`. Where this document and the code differ, the code is the final word. For the product itself, see the [README](../README.md).

Research date: 2026-10-16. Sources are cited inline. The full list is in section 7.
Notes marked **[design]** are our own engineering recommendations, built on the sources but not stated by them. Notes marked **[unverified]** are details that commonly appear in teaching but that we could not confirm in a primary source.

---

## 0. Conventions used in this document

| Symbol | Meaning |
|---|---|
| MIDI | Note number. C4 (middle C) = 60, A4 = 69 = 440 Hz. `f = 440 * 2^((m-69)/12)` |
| cents | `1200 * log2(f_sung / f_target)`. 100 cents = 1 semitone |
| `L`, `H` | The user's **comfortable** low and high notes (MIDI), from the range test (section 2) |
| `FL`, `FH` | The user's **full** (extreme) low and high notes (MIDI) |
| `S` | Speaking pitch: median F0 of a short speech sample, rounded to MIDI |
| offsets | Semitone offsets from the exercise root. Major-scale degrees: 1=0, 2=2, 3=4, 4=5, 5=7, 6=9, 7=11, 8=12, 9=14, 10=16, 11=17, 12=19 |
| beats | Note duration in beats at the given `tempoBpm` (1 beat = 60/BPM seconds) |
| `minOff` / `maxOff` | Lowest and highest offset in the pattern. `span = maxOff - minOff` |

### 0.1 Exercise data shape (proposed) [design]

```yaml
id: five-tone-scale
name: "5-Tone Scale"
category: scales            # warmup | pitch | scales | intervals | arpeggios | agility | range | sustain | cooldown
difficulty: 1               # 1..3
technique: "mah"            # syllable/vowel/SOVT type shown to user
pattern:
  type: notes               # notes | glide | sustain | random | interval
  offsets: [0,2,4,5,7,5,4,2,0]
  beats:   [1,1,1,1,1,1,1,1,2]   # or a single number applied to all
  articulation: legato      # legato | staccato | glide
tempoBpm: 120
transpose:
  startAbove: 2             # root0 = L + startAbove - minOff
  step: 1                   # semitones per repetition
  direction: up             # up | down | up-down
  topAllowance: 0           # allow root+maxOff <= H + topAllowance (never > FH - 1)
  bottomAllowance: 0        # allow root+minOff >= L - bottomAllowance (never < FL + 1)
  maxReps: 12
cue: chord-then-sing-along  # see 0.3
restBeats: 2                # breath gap between reps (next chord sounds here)
assessment: [pitch, transitions]
instructions: "..."
sources: ["https://..."]
```

**Glide notation.** `pattern.type: glide` uses a list of nodes:
`glide: [{to: 0, hold: 1}, {to: 7, beats: 2}, {hold: 1}, {to: 0, beats: 2}, {hold: 2}]`.
The first node sets the start pitch. A node with `to` and `beats` glides from the previous pitch to `to`, linearly in semitones (log-frequency), over `beats`. A `hold` node sustains the current pitch for that many beats. Glides are scored for continuity and coverage, not for per-note accuracy (section 5).

### 0.2 Default transposition algorithm [design]

This mirrors how warm-up tracks and voice teachers move a pattern up by half steps. VFE and SLS materials both transpose the same pattern to different starting notes, and Riggs/Ramsey give different start notes per voice ([VFE workbook](https://theadultspeechtherapyworkbook.com/vocal-function-exercises/), [Ramsey Voice](https://ramseyvoice.com/the-10-best-vocal-exercises-for-singers-with-videos/)).

```
root0 = L + startAbove - minOff
ascending:  root = root0, root0+step, ...  while root + maxOff <= min(H + topAllowance, FH - 1)
descending (direction up-down): after the highest rep, root -= step until root == root0 (or a maxReps cap)
direction down: root0 = min(H + topAllowance, FH - 1) - maxOff, and step downward while root + minOff >= max(L - bottomAllowance, FL + 1)
if span > (H + topAllowance) - L: use the exercise's "fallback" (smaller variant) or do a single rep centred in the range
stop early (auto-stop): 2 consecutive reps where the top note is unvoiced or has |error| > 100 cents → end the ascent
stop immediately: user taps "Strained / Stop" (always visible) → end the exercise and lower its ceiling next time (section 4.3)
```

Example: a baritone with L = A2 (45) and H = E4 (64) runs the 5-tone scale (`startAbove 2`, maxOff 7). Roots go from B2 (47) up to A3 (57), which is 11 reps.

### 0.3 Cue modes (reference playback)

Teachers and warm-up recordings either have the singer sing along with the piano (the chord and pattern sound together) or play the pattern first and have the singer echo it. Between reps, the accompaniment moves up a half step by playing the new key's chord. The Blanco et al. pitch-matching study used reference-then-attempt, and singers could not sing while the reference played ([Blanco 2021](https://pmc.ncbi.nlm.nih.gov/articles/PMC8297736)).

| cue | Behaviour | Use for |
|---|---|---|
| `chord-then-sing-along` | Play the root-position major triad of the new root for 2 beats (during `restBeats`), then play the pattern as guide tones while the user sings with it | Warm-ups, scales, arpeggios (beginner default) |
| `pattern-then-echo` | Play the pattern once alone, leave 1 beat of silence, then the user sings it alone (metronome click optional) | Pitch accuracy at difficulty 2–3; cleaner scoring because the mic hears no reference tone |
| `tone-then-sing` | Play a single reference tone (1.5 s), then the user sings | Single-note matching, sustains |
| `interval-then-echo` | Play root then target, then the user sings both | Interval matching |
| `start-tone-only` | Play only the starting pitch (and optionally the chord), then the user glides or sings freely | Sirens, straw, glides, cool-downs |

**[design]** Use a piano-like or soft sine-plus-harmonics timbre, and play guide tones in the octave the user actually sings. Recommend headphones: Vocalista reviewers say wired earbuds stop the app from hearing its own played notes and avoid latency ([App Store reviews](https://apps.apple.com/us/app/vocalista-learn-to-sing/id6444087548?see-all=reviews), via [Bloom Vocal review](https://www.bloomvocal.site/en/blog/vocalista-review-2026)). When the user has no headphones, default to `pattern-then-echo` so the reference and the voice never overlap.

---

## 1. Principles

### 1.1 Warm-up order (low effort → high effort → wind down)

The clinical and pedagogical sources share one progression: semi-occluded and low-effort sounds first, then glides, then scales and arpeggios of growing span and complexity, then range work, then cool-down.

1. **Semi-occluded vocal tract (SOVT) exercises:** humming, lip trills, "ng", straw phonation. Duke Voice Care Center says SOVTs "promote steady breath flow, breath connection, laryngeal relaxation, optimal vocal fold vibration". At soft dynamics they allow vocal fold exercise "while minimizing forceful collision at vocal fold edges" ([Duke](https://archive.chorusamerica.org/sites/default/files/resources/VocalExercises_DukeVoiceCareCenter.pdf)). Titze lists lip trills, nasals, /u/ and /o/ vowels and bilabial fricatives as alternatives to the straw ([Titze 2010, JOS](https://www.vocology.utah.edu/_resources/documents/intro_a_video_straw_phonation_titze.pdf)). An Estill teacher starts with an SOVT "check in" ([Estill blog](https://estillvoice.com/2022/05/blog-vocalhealth/)).
2. **Glides and sirens:** "Start with short intervals and gradually increase as skills increase (1—3—1; 1—5—1; 1—8—1)" ([Duke](https://archive.chorusamerica.org/sites/default/files/resources/VocalExercises_DukeVoiceCareCenter.pdf)). The NHS SLT warm-up uses sirens on "oo", "ah", "ee" and "ng" ([Royal Berkshire NHS](https://royalberkshire.nhs.uk/media/5ehceiw2/voice-warm-up-and-warm-down_apr24.pdf)).
3. **Single sustained notes ("one note at a time" or adductory power):** these promote "laryngeal control, vocal stability, breath support" ([Duke](https://archive.chorusamerica.org/sites/default/files/resources/VocalExercises_DukeVoiceCareCenter.pdf)).
4. **Scales:** "start with short scales and gradually increase complexity (1-2-3-2-1; 1-2-3-4-5-4-3-2-1; 1-2-3-4-5-6-7-8-9-8-7-6-5-4-3-2-1)" ([Duke](https://archive.chorusamerica.org/sites/default/files/resources/VocalExercises_DukeVoiceCareCenter.pdf)).
5. **Arpeggios and intervals:** "1-3-5-3-1; 1-3-5-8-5-3-1; 1-5-3-8-5-3-1; 5-8-5-3-1" ([Duke](https://archive.chorusamerica.org/sites/default/files/resources/VocalExercises_DukeVoiceCareCenter.pdf)). Staccato work "promotes pitch accuracy, vocal precision and quick mechanical adjustments"; legato work "promotes vocal flexibility and agility".
6. **Range extension and bridging:** wide patterns (1.5 octave) on SOVT or "bridging" syllables such as "mum", "nay" and "goog" ([Riggs, *Singing for the Stars*](https://content.alfred.com/catpages/00-3379.pdf); [Ramsey Voice](https://ramseyvoice.com/the-10-best-vocal-exercises-for-singers-with-videos/)).
7. **Cool-down:** "Glides from high to low, gradually decreasing range of glide", then "speaking voice exercises (syllable, word, phrase)" ([Duke](https://archive.chorusamerica.org/sites/default/files/resources/VocalExercises_DukeVoiceCareCenter.pdf)). The NHS warm-down is gentle downward glides on "zz/vv/whoo", lip trills, gentle hum and water. Its rationale: "singers who have had to sustain high pitch... find their speaking voices remain in a high pitch"; the warm-down returns "the voice box to its resting position" ([NHS](https://royalberkshire.nhs.uk/media/5ehceiw2/voice-warm-up-and-warm-down_apr24.pdf)). In a small study, a 6-minute SOVT cool-down after a day of teaching improved a voice-quality index, and the lip-trill day did best ([Manternach & Manternach, Utah](https://vocology.utah.edu/_resources/documents/sovt_warmup_and_cooldown_on_voice_fatigue_after_online_instruction_manternachb_manternachj.pdf)).

### 1.2 Session length

- **Warm-up portion: 5–10 minutes.** Singers most often preferred a 5–10 minute warm-up ([Gish et al. 2012 survey, n=117](https://repository.lsu.edu/music_pubs/25)). Classical singers perceived more vocal ease after 5- and 10-minute warm-ups than after 0 or 15 minutes, though the study was small ([Ragsdale et al. 2020, via U. Miami](https://news.med.miami.edu/miller-school-researchers-study-ideal-vocal-warm-up-time-for-singers/)).
- **Straw phonation:** Titze recommends 2–5 minutes, several times a day ([Titze 2010](https://www.vocology.utah.edu/_resources/documents/intro_a_video_straw_phonation_titze.pdf)).
- **Stemple Vocal Function Exercises:** all 4 exercises, 2 reps each, 2 times a day, for 8–10 weeks, then a taper ([VFE protocol](https://theadultspeechtherapyworkbook.com/vocal-function-exercises/)).
- **Vocalista** suggests starting with "just 5 minutes a day" ([vocalista.app](https://vocalista.app/)).
- **[design]** Offer **5 / 10 / 15 / 20 minute** routines, defaulting to 10 minutes a day. Cap a single session at about 25 minutes of singing. Suggest a split (morning and evening) rather than one long session for users who want more.

### 1.3 Vocal health and safety rules (to enforce in the app)

1. **No pain, no strain.** "None of these exercises should feel painful or uncomfortable, so should this occur, stop the exercises" ([NHS](https://royalberkshire.nhs.uk/media/5ehceiw2/voice-warm-up-and-warm-down_apr24.pdf)). Lip trill and siren work should stay easy, "no pushing at the top or bottom" ([Cheryl Porter](https://cherylportermethod.com/lip-trills)). **App:** keep a permanent "Strained / Stop" button. After range exercises ask "Easy / OK / Strained".
2. **Don't sing when hoarse or tired.** Rest the voice, and avoid speaking or singing when it is hoarse or tired ([NIDCD](https://www.nidcd.nih.gov/health/taking-care-your-voice)). **App:** add a pre-session check-in ("Is your voice hoarse or sore today?"). If yes, offer a light SOVT-only routine or rest.
3. **See a doctor (ENT)** if the voice is hoarse or raspy, if some high notes are lost, if the voice suddenly sounds deeper, if the throat feels raw or strained, if talking takes effort, or if you keep clearing your throat ([NIDCD](https://www.nidcd.nih.gov/health/taking-care-your-voice)). **App:** show this in a "Voice health" info page. Trigger it if the user reports strain in 3 or more sessions in a row, or if the measured range shrinks by 3 or more semitones.
4. **Hydrate:** "take regular sips of water" during exercises ([NHS](https://royalberkshire.nhs.uk/media/5ehceiw2/voice-warm-up-and-warm-down_apr24.pdf)) and drink plenty of water through the day ([NIDCD](https://www.nidcd.nih.gov/health/taking-care-your-voice)).
5. **Moderate to soft volume** for SOVT and range work, because low intensity minimizes collision forces ([Duke](https://archive.chorusamerica.org/sites/default/files/resources/VocalExercises_DukeVoiceCareCenter.pdf)). Do not yell or whisper ([NIDCD](https://www.nidcd.nih.gov/health/taking-care-your-voice)).
6. **Transpose by semitone steps inside the comfortable range.** Never ask for notes beyond `FH - 1` or below `FL + 1`. Range-extension exercises may exceed `H` by at most +2 semitones [design].
7. **Warm up before range work, and cool down after.** Never place range or high exercises first in a session [design, following the order in 1.1].

### 1.4 How range expansion is actually trained

- **Gradual, semitone by semitone,** after a warm-up of humming, lip trills and sirens, so that the voice is not strained (Andrew Byrne, as summarized from a Backstage piece, [backstage.com](https://www.backstage.com/advice-for-actors/backstage-experts/tip-increase-range-reduce-tension-while-singing/)). Lip trills are described as "one of the safest ways to stretch your vocal range" ([Cheryl Porter](https://cherylportermethod.com/lip-trills)).
- **Work across the register transition (passaggio) on low-pressure sounds.** SLS exercises use "mum", "nay" and "G"-syllables on 1.5-octave and octave-repeat patterns to "experience the cords thinning and shortening" without the larynx rising. Riggs: keep saying "Mum" as you ascend; "don't go to 'Mam'—that would mean your larynx is starting to come up". The "G" variants are harder, so "don't take the exercise as high" ([Riggs, Alfred sample](https://content.alfred.com/catpages/00-3379.pdf)).
- **Sirens across the whole range:** the VFE stretching exercise glides from the lowest to the highest note ([VFE](https://theadultspeechtherapyworkbook.com/vocal-function-exercises/)), and Titze's straw regimen glides "from as low as you can to as high as you can" ([Titze 2010](https://www.vocology.utah.edu/_resources/documents/intro_a_video_straw_phonation_titze.pdf)).
- **Keep most work in the comfortable tessitura.** Touch the edges briefly (short slides to the edge note, held about 1 s) instead of dwelling there [design].
- **Progress slowly.** Raise the comfortable ceiling or floor by at most 1 semitone a week, and only after repeated clean, unstrained reps (section 4.3) [design].
- **Re-measure periodically.** "The great thing about the VRP is you can do it periodically and track changes" ([NATS VRP handout](https://www.nats.org/_Library/Science_Informed_Voice_Pedagogy_Resource/Voice_Range_Profile_docx.pdf)). **[design]** Re-test every 4 weeks.

---

## 2. Voice types, range test, comfortable vs. full range

### 2.1 Typical voice-type ranges

Sources differ by a few semitones, so treat these as approximations ([Lumen Learning](https://courses.lumenlearning.com/suny-musicappreciationtheory/chapter/introduction/), [LibreTexts](https://human.libretexts.org/Bookshelves/Music/Music_Appreciation/Music_Appreciation_II_(Kuznetsova)/05%3A_Classification_of_Human_Voices/5.01%3A_Vocal_Types_and_Ranges)). The "default comfortable" column is **[design]**: the typical range trimmed about 2–4 semitones at each end. It is used only if the user skips the range test.

| Voice type | Typical range (notes) | MIDI | Default comfortable (`L`–`H`) [design] | MIDI |
|---|---|---|---|---|
| Bass | E2 – E4 | 40 – 64 | G2 – C4 | 43 – 60 |
| Baritone | G2 – G4 (some sources A2–A4) | 43 – 67 | A2 – E4 | 45 – 64 |
| Tenor | C3 – C5 | 48 – 72 | D3 – G4 | 50 – 67 |
| Alto / Contralto | F3 – F5 (choral alto ~E3–E5) | 53 – 77 | G3 – C5 | 55 – 72 |
| Mezzo-soprano | A3 – A5 (some G3–A5) | 57 – 81 | B3 – E5 | 59 – 76 |
| Soprano | C4 – C6 | 60 – 84 | D4 – G5 | 62 – 79 |

Approximate register transitions (passaggi). These are only for UI hints such as "you're near your bridge", never for hard logic:
- Lyric tenor (Richard Miller, via [Wikipedia: Passaggio](https://en.wikipedia.org/wiki/Passaggio)): chest C3–G3, middle G3–G4 (lower middle G3–D4, upper middle D4–G4), head G4–C5. The secondo passaggio is about G4 (67).
- Commonly cited rough figures for female voices: first transition about E♭4–A♭4 (63–68), second about C♯5–F♯5 (73–78) **[unverified, teacher forum figure]**.
- The SLS Exercises app groups exercises by "bridges" and gives full-range spans of **F3–F6 (53–89) female** and **E2–F5 (40–77) male** ([SLS Exercises, App Store](https://apps.apple.com/us/app/id6740192619)).

### 2.2 How a range test is typically done

- **Clinical Voice Range Profile (phonetogram):** find the lowest note you can *possibly* sound and the highest you can "squeak out". These are physiological limits, not musical notes. Then sample about 10 points across the range. "It is best to start low and not very warmed up; your lowest range will not be accessible after extensive high singing" ([NATS VRP handout](https://www.nats.org/_Library/Science_Informed_Voice_Pedagogy_Resource/Voice_Range_Profile_docx.pdf)).
- **Glissando method:** sustain a vowel (for example /ɛ/) and slide from lowest to highest. A glissando task matched the stepped VRP for maximum F0 (test-retest reliability for pitch about 0.90) ([summary of VRP literature](https://www.ncbi.nlm.nih.gov/pmc/articles/PMC10546917/)).
- **Vocalista** runs a microphone range test during onboarding. In a recorded walkthrough, a user got stuck and **set the range manually**, and the reviewer suggested clearer guidance or a "more forgiving detection algorithm" ([ScreensDesign](https://screensdesign.com/showcase/vocalista-vocal-training)).

### 2.3 Recommended Vocal Gym range-test flow [design, combining the above]

1. **Speaking pitch.** The user says "uh-huh, one, two, three" naturally. `S` = median F0, rounded to MIDI. This gives the starting point and a baseline for the cool-down `speaking-reset`.
2. **Gentle warm-up:** 2 lip-trill glides (about 15 s).
3. **Low test first** (per the NATS note above). Play a tone at `S`, and the user sings "uh" or "ah" for 1.5 s. Step down 1 semitone each time. **A note passes** if at least 1.0 s of it is voiced with |median error| ≤ 50 cents and a confidence above threshold. Stop after **2 consecutive fails** or when the user taps "That's my lowest". `FL` = lowest passed note.
4. **High test.** Restart at `S + 2` and step up 1 semitone each time, with the same pass rule. Allow light or head voice or falsetto, and tell the user so. Stop after 2 consecutive fails or "That's my highest". `FH` = highest passed note.
5. **Optional siren confirmation.** The user slides on "ng" or "oo" from bottom to top and back. Take the 2nd and 98th percentiles of stable pitch, ignoring segments shorter than 200 ms. If these extend the stepped results by 2 semitones or less, adopt them.
6. **Comfortable range.**
   - Default: `L = FL + 3`, `H = FH - 3` (minimum `H - L` = 12; if the range is narrower, use `L = FL + 1`, `H = FH - 1`).
   - Better: during the stepped test, ask after each note whether it felt "Easy" or "Effortful". Set `L` and `H` to the outermost notes rated Easy.
   - Show the result on a keyboard graphic with both bands (full and comfortable), the closest voice type(s), and a manual-adjust option (copying Vocalista's fallback).
7. **Re-test** every 4 weeks, or whenever the user asks.

**"Full range"** is every note the user can produce at all, including weak or non-musical extremes. **"Comfortable range"** is where they can sustain a note easily, in tune, at moderate volume, without strain. Most exercises live inside `[L, H]`. Range exercises may reach `H + 2` and `L - 2`, capped at `FH - 1` and `FL + 1`.

**Margins for exercise transposition [design]:**
- Warm-ups and SOVT: pattern bottom ≥ `L`, top ≤ `H - 2` (warm-ups should not reach the top).
- Scales, arpeggios, intervals, agility, sustain: bottom ≥ `L`, top ≤ `H`.
- Range exercises: top ≤ `min(H + 2, FH - 1)`, bottom ≥ `max(L - 2, FL + 1)`.
- Cool-downs: start ≤ `H - 3`, end at about `L` to `L + 3`, never pushing to the low edge.
- Pitch-matching targets: uniformly random within `[L + 2, H - 2]`.

---

## 3. Exercise catalog (29 exercises)

### 3.0 Overview

| # | id | category | diff | technique | pattern (offsets) |
|---|---|---|---|---|---|
| 1 | hum-sustain | warmup | 1 | hum "mm" | [0] held 5 s |
| 2 | lip-trill-siren | warmup | 1 | lip trill | glide 0→12→0 (adaptive) |
| 3 | lip-trill-5-tone | warmup | 1 | lip trill | [0,2,4,5,7,5,4,2,0] |
| 4 | straw-phonation | warmup | 1 | straw | glides + "accents" |
| 5 | ng-siren | warmup | 1 | "ng" | glide 0→12→0, then full range |
| 6 | slide-1-5-1 | warmup | 1 | "oo" / "ng" | glide 0→7→0 (variants 0→4→0, 0→12→0) |
| 7 | vfe-sustained-ee | sustain | 1 | soft "ee" | [0] as long as possible |
| 8 | vfe-power-notes | sustain | 2 | "ol" | [0],[2],[4],[5],[7] as long as possible |
| 9 | messa-di-voce-hold | sustain | 2 | "ah" / "oo" | [0] held 6–12 s, pitch steady |
| 10 | pitch-match-single | pitch | 1 | "ah" / "loo" | random notes in [L+2, H-2] |
| 11 | five-tone-scale | scales | 1 | "mah" / "ah" | [0,2,4,5,7,5,4,2,0] (fallback [0,2,4,2,0]) |
| 12 | major-scale-octave | scales | 2 | "ah" / "loo" | [0,2,4,5,7,9,11,12,11,9,7,5,4,2,0] |
| 13 | interval-match | intervals | 1–3 | "ah" | [0,X] with X ∈ {0,±3,±4,±5,±7,±12} |
| 14 | octave-leap | intervals | 2 | "ng" / "wee" / "oo" | [0,12,0] → [0,12,11,9,7,5,4,2,0] |
| 15 | arpeggio-1-3-5-8 | arpeggios | 1 | "mah" / "yah" | [0,4,7,12,7,4,0] |
| 16 | staccato-arpeggio | arpeggios | 2 | "ha" | [0,4,7,12,7,4,0] staccato |
| 17 | descending-arpeggio | arpeggios | 2 | "noo" / "ah" | [7,12,7,4,0] |
| 18 | nine-tone-scale | agility | 2 | "ah" / lip trill | [0,2,4,5,7,9,11,12,14,12,11,9,7,5,4,2,0] |
| 19 | rossini-scale | agility | 3 | "ah" | same as 18, sixteenth notes, fast |
| 20 | sls-mum-octave-and-half | range | 2 | "mum" | [0,4,7,12,16,19,17,14,11,7,5,2,0] |
| 21 | sls-goog-octave-and-half | range | 3 | "goog" / "gee" | same as 20, ceiling −2 |
| 22 | sls-nay-octave-repeat | range | 2 | bratty "nay" | [0,4,7,12,7,12,7,12,7,4,0] |
| 23 | lip-trill-octave-and-half | range | 2 | lip trill | [0,4,7,12,16,19,17,14,11,7,5,2,0] |
| 24 | range-edge-high | range | 3 | "ng" / "oo" / lip trill | slide −5→0, hold target |
| 25 | range-edge-low | range | 3 | "uh" / "oo" | slide +5→0, hold target |
| 26 | yawn-sigh-descend | cooldown | 1 | "hah" / "hoo" sigh | glide high→low, shrinking |
| 27 | descending-5-tone-cooldown | cooldown | 1 | lip trill / hum | [7,5,4,2,0] stepping down |
| 28 | fricative-glide-down | cooldown | 1 | "zz" / "vv" / "whoo" (optional fry→tone) | glide down |
| 29 | speaking-reset | cooldown | 1 | spoken "mm-hmm", counting | speech at `S` |

### 3.1 Warm-up

#### 1. hum-sustain

```yaml
id: hum-sustain
name: "Gentle Hum"
category: warmup
difficulty: 1
purpose: "Easiest SOVT onset; establishes steady airflow, forward resonance and a stable pitch before singing."
technique: "hum (mm), lips closed, teeth apart, jaw loose"
pattern: {type: sustain, offsets: [0], beats: [5], articulation: legato}
tempoBpm: 60            # 5 beats = 5 s
transpose: {startAbove: 3, step: 1, direction: up, maxReps: 5, topAllowance: -4}
cue: tone-then-sing     # 1.5 s tone, then hum; guide tone may continue softly for beginners
restBeats: 2
assessment: [sustain-stability, pitch]
instructions: "Close your lips softly and hum 'mmm' on the note you hear, like a quiet 'mm-hmm'. You should feel a buzz on your lips and nose. Keep it easy and steady; no pushing."
sources:
  - https://royalberkshire.nhs.uk/media/5ehceiw2/voice-warm-up-and-warm-down_apr24.pdf
  - https://archive.chorusamerica.org/sites/default/files/resources/VocalExercises_DukeVoiceCareCenter.pdf
  - https://www.nats.org/_Library/Event_Documents/Nuts_Bolts_Of_Semi-Occluded_Exercises_copy_2.pdf
```
Notes: "resonance hums" appear in Rosenberg's SOVT hierarchy (straws > fricatives > resonance hums > closed vowels, from highest to lowest resistance).

#### 2. lip-trill-siren

```yaml
id: lip-trill-siren
name: "Lip Trill Siren"
category: warmup
difficulty: 1
purpose: "Low-impact stretch across the range; self-monitors airflow (if airflow stops, the trill stops)."
technique: "lip trill / lip bubble ('brrr') with a light 'uh' voiced underneath"
pattern:
  type: glide
  glide: [{to: 0, hold: 1}, {to: 12, beats: 3}, {hold: 0.5}, {to: 0, beats: 3}, {hold: 0.5}]
tempoBpm: 60
transpose: {startAbove: 2, step: 2, direction: up, maxReps: 3, topAllowance: -2}
# rep 3 (variant 'full'): glide from L to H-2 and back, independent of root
cue: start-tone-only
restBeats: 3
assessment: [glide-continuity, coverage]
instructions: "Blow through loose lips so they flutter like a motorboat, and add a soft 'uh' sound underneath. Slide up and back down like a gentle siren. If your lips stop buzzing, use less pressure; lightly pressing your cheeks with your fingertips helps."
sources:
  - https://royalberkshire.nhs.uk/media/5ehceiw2/voice-warm-up-and-warm-down_apr24.pdf
  - https://archive.chorusamerica.org/sites/default/files/resources/VocalExercises_DukeVoiceCareCenter.pdf
  - https://ramseyvoice.com/the-10-best-vocal-exercises-for-singers-with-videos/
  - https://cherylportermethod.com/lip-trills
```

#### 3. lip-trill-5-tone

```yaml
id: lip-trill-5-tone
name: "Lip Trill 5-Tone Scale"
category: warmup
difficulty: 1
purpose: "Connect SOVT airflow to discrete pitches; first exercise with measurable per-note accuracy."
technique: "lip trill"
pattern: {type: notes, offsets: [0,2,4,5,7,5,4,2,0], beats: [1,1,1,1,1,1,1,1,2], articulation: legato}
tempoBpm: 112
transpose: {startAbove: 2, step: 1, direction: up-down, maxReps: 14, topAllowance: -2}
cue: chord-then-sing-along
restBeats: 2
assessment: [pitch, transitions]
instructions: "Keep the lip trill going and move it up and down the five notes: 1-2-3-4-5-4-3-2-1. Stay light and even. Each repeat moves up a half step, then we'll come back down."
sources:
  - https://archive.chorusamerica.org/sites/default/files/resources/VocalExercises_DukeVoiceCareCenter.pdf
  - https://ramseyvoice.com/the-10-best-vocal-exercises-for-singers-with-videos/
```
Scoring caveat [design]: lip trills produce a weaker, noisier F0. Use the beginner tolerance (±50 cents) and a lower voicing-confidence threshold.

#### 4. straw-phonation

```yaml
id: straw-phonation
name: "Straw Phonation"
category: warmup
difficulty: 1
purpose: "Highest-resistance SOVT: back-pressure 'un-presses' and stretches the folds; strong evidence base among SOVTs (immediate effects)."
technique: "straw phonation (thin stirring straw or drinking straw; lips sealed, no air through the nose)"
pattern:
  type: glide
  phases:
    - name: glides       # 3 reps: lowest-comfortable to highest-comfortable and back
      glide: [{to: "L", hold: 0.5}, {to: "H-1", beats: 4}, {to: "L", beats: 4}]
      reps: 3
    - name: accents      # 'hills' of growing size around a mid note M = round((L+H)/2) - 2
      glide: [{to: 0, hold: 0.5}, {to: 3, beats: 0.75}, {to: 0, beats: 0.75},
              {to: 5, beats: 1}, {to: 0, beats: 1},
              {to: 9, beats: 1.25}, {to: 0, beats: 1.25}]
      reps: 3
    - name: song         # optional: free-hum a familiar tune through the straw for 30–60 s; unscored
tempoBpm: 60
transpose: {mode: absolute-range}   # uses L/H directly, not root stepping
cue: start-tone-only
assessment: [glide-continuity, coverage]
durationTarget: "2–5 minutes total"
instructions: "Put a thin straw between your lips and hum through it; no air should escape around the straw or through your nose (pinching your nose shouldn't change the sound). Slide from low to high and back, then make little pitch 'hills' that grow bigger. Keep it gentle; the effort is from your belly, not your throat."
sources:
  - https://www.vocology.utah.edu/_resources/documents/intro_a_video_straw_phonation_titze.pdf
  - https://www.nats.org/_Library/Event_Documents/Nuts_Bolts_Of_Semi-Occluded_Exercises_copy_2.pdf
  - https://repository.up.ac.za/handle/2263/68230
  - https://voicefoundation.org/view/2025-abstracts/entry/3014/
```
Evidence note: an RCT compared lip trill, water-resistance therapy and straw phonation over a longer programme, and found effects that were promising but preliminary ([Meerschman 2019](https://repository.up.ac.za/handle/2263/68230)). In 14 singers over 21 days, both straw and lip trill improved physical vocal function, with no difference between them ([Voice Foundation 2025 abstract](https://voicefoundation.org/view/2025-abstracts/entry/3014/)). Straw sound is quiet and muffled, so the pitch detector needs a low energy threshold.

#### 5. ng-siren

```yaml
id: ng-siren
name: "'Ng' Siren"
category: warmup
difficulty: 1
purpose: "Nasal-consonant SOVT; smooth register transitions with a forward, low-effort tone; reveals breaks."
technique: "ng (as at the end of 'sing'), tongue back touching soft palate, mouth slightly open"
pattern:
  type: glide
  variants:
    octave: [{to: 0, hold: 1}, {to: 12, beats: 3}, {hold: 1}, {to: 0, beats: 3}, {hold: 1}]
    full:   [{to: "L", hold: 1}, {to: "H", beats: 5}, {to: "L", beats: 5}]
tempoBpm: 60
transpose: {startAbove: 0, step: 3, direction: up, maxReps: 3, topAllowance: 0}  # 3 octave sirens, then 1 'full'
cue: start-tone-only
restBeats: 3
assessment: [glide-continuity, coverage, transitions]
instructions: "Say 'sing' and hold the 'ng' at the end. On that buzzy 'ng', slide up like a siren and back down. Aim for one smooth line with no bumps or cracks; if it flips, keep going lightly."
sources:
  - https://royalberkshire.nhs.uk/media/5ehceiw2/voice-warm-up-and-warm-down_apr24.pdf
  - https://archive.chorusamerica.org/sites/default/files/resources/VocalExercises_DukeVoiceCareCenter.pdf
  - https://ramseyvoice.com/the-10-best-vocal-exercises-for-singers-with-videos/
  - https://moorambilla.com/wp-content/uploads/2020/06/Moorambilla-Voices-Vocal-Prep-Modules-3-4-AF.pdf
```

#### 6. slide-1-5-1

```yaml
id: slide-1-5-1
name: "1-5-1 Slides"
category: warmup
difficulty: 1        # variant 1-3-1 = 1, 1-5-1 = 1, 1-8-1 = 2
purpose: "Glides between anchored pitches: train smooth breath flow and landing accurately on a target after a slide."
technique: "oo (or 'ng'); legato portamento"
pattern:
  type: glide
  variants:
    one-three-one: [{to: 0, hold: 1}, {to: 4, beats: 2}, {hold: 1}, {to: 0, beats: 2}, {hold: 2}]
    one-five-one:  [{to: 0, hold: 1}, {to: 7, beats: 2}, {hold: 1}, {to: 0, beats: 2}, {hold: 2}]
    one-eight-one: [{to: 0, hold: 1}, {to: 12, beats: 2}, {hold: 1}, {to: 0, beats: 2}, {hold: 2}]
  default: one-five-one
tempoBpm: 80
transpose: {startAbove: 2, step: 1, direction: up, maxReps: 8, topAllowance: -1}
cue: chord-then-sing-along
restBeats: 2
assessment: [pitch (held nodes only), glide-continuity]
instructions: "Sing 'oo' on the first note, slide smoothly up to the top note and hold it, then slide back home. Let the slide be like a ramp, not a staircase. Land right in the middle of each held note."
sources:
  - https://archive.chorusamerica.org/sites/default/files/resources/VocalExercises_DukeVoiceCareCenter.pdf
  - https://royalberkshire.nhs.uk/media/5ehceiw2/voice-warm-up-and-warm-down_apr24.pdf
```

### 3.2 Sustain

#### 7. vfe-sustained-ee

```yaml
id: vfe-sustained-ee
name: "Soft 'Ee' Hold (VFE 1)"
category: sustain
difficulty: 1
purpose: "Stemple Vocal Function Exercise #1 (warm-up): soft, forward sustained /i/ for breath efficiency and stable phonation."
technique: "ee (/i/), as soft as possible but not breathy; forward 'buzzy' placement"
pattern: {type: sustain, offsets: [0], beats: [null], articulation: legato}   # null = as long as possible
target:
  noteFemale: 65    # F4 (original protocol)
  noteMale: 53      # F3
  adjust: "clamp to [L+2, H-3]; if outside, use nearest F, else L+5"
tempoBpm: 60
transpose: {mode: fixed, reps: 2}
cue: tone-then-sing
restBeats: 4
assessment: [sustain-duration, sustain-stability, pitch]
goal: "duration (s), tracked over time; Stemple goal = the user's max /s/ duration (optional baseline: 3 timed 'sss')"
instructions: "Take a comfortable breath and sing 'eee' on this note as quietly as you can while keeping a clear tone. Hold it as long as you comfortably can, with no squeezing at the end. We'll time it."
sources:
  - https://theadultspeechtherapyworkbook.com/vocal-function-exercises/
  - https://pluralpublishing.com/publications/vocal-function-exercises
```

#### 8. vfe-power-notes

```yaml
id: vfe-power-notes
name: "Five Power Notes (VFE 4)"
category: sustain
difficulty: 2
purpose: "Stemple VFE #4 (adduction/power): sustain each of C-D-E-F-G as long as possible to build laryngeal control and breath support."
technique: "'ol' (as in 'old' without the d), lips rounded nearly closed, forward placement"
pattern: {type: sustain-sequence, offsets: [0,2,4,5,7], beats: null}   # each note as long as possible
target:
  rootFemale: 60   # C4
  rootMale: 48     # C3
  adjust: "shift by 1–2 semitones so root >= L+1 and root+7 <= H-1"
tempoBpm: 60
transpose: {mode: fixed, repsPerNote: 2}
cue: tone-then-sing
restBeats: 4
assessment: [sustain-duration, sustain-stability, pitch]
instructions: "Sing 'ohl' on each of five notes, one at a time, holding each as long as is comfortable. Keep the sound gentle and buzzy at the lips. Stop before you run out of air; don't squeeze the last bit out."
sources:
  - https://theadultspeechtherapyworkbook.com/vocal-function-exercises/
  - https://archive.chorusamerica.org/sites/default/files/resources/VocalExercises_DukeVoiceCareCenter.pdf
```
VFE protocol context: all 4 exercises, 2 reps each, twice a day, for 8–10 weeks, then a 7-week taper that keeps about 80% of maximum phonation time ([VFE workbook](https://theadultspeechtherapyworkbook.com/vocal-function-exercises/)). The VFE glides (exercises 2 and 3, "knoll" low→high and high→low "without glottal fry") are covered by `ng-siren` / `lip-trill-siren` / `yawn-sigh-descend`.

#### 9. messa-di-voce-hold

```yaml
id: messa-di-voce-hold
name: "Steady Hold (Messa di Voce, pitch-only)"
category: sustain
difficulty: 2      # 6 s = diff 1-2; 12 s with swell = diff 3
purpose: "Hold one pitch steady while (optionally) swelling soft→louder→soft; trains pitch stability independent of loudness."
technique: "ah or oo"
pattern:
  type: sustain-sequence
  offsets: [0,2,4,5,7,9,11,12]      # each major-scale degree as a separate hold ('one note at a time')
  beats: 6                          # beginner 6 s; intermediate 8 s; advanced 12 s (+ swell)
  dynamics: "optional: p < f > p (triangle envelope)"
tempoBpm: 60
transpose: {startAbove: 2, mode: fixed-root, stopWhen: "root+offset > H-2"}
cue: tone-then-sing
restBeats: 3
assessment: [sustain-stability, pitch, optional loudness-shape]
instructions: "Hold one smooth 'ah' on the note and keep the pitch dead steady, like a level line on the screen. When you're ready, start soft, grow a little louder, then fade back, without letting the pitch creep up or sag."
sources:
  - https://archive.chorusamerica.org/sites/default/files/resources/VocalExercises_DukeVoiceCareCenter.pdf
  - https://www.nats.org/_Library/Kennedy_JOS_Files_2013/JOS-058-1-2001-061.pdf
  - https://neilhowlett.com/?p=305
```
Notes: messa di voce is "a gradual crescendo followed by a decrescendo on a sustained tone", where pressure rises "while not allowing the pressure increase to change the pitch" (NATS JOS). The historical Garcia ideal is about 18–20 s, pp→ff→pp (Howlett). Duke: "hold each note as long and softly as you can... vary the loudness... good for all singing styles". **[design]** Measure RMS as well and show whether pitch drifted as loudness changed: a sharp drift on the crescendo is the classic error.

### 3.3 Pitch

#### 10. pitch-match-single

```yaml
id: pitch-match-single
name: "Match the Note"
category: pitch
difficulty: 1      # diff 2: tone 1.0 s, no second attempt; diff 3: tone, 2 s silence, then sing (memory)
purpose: "Core pitch-accuracy trainer: hear a random note, sing it back; measures accuracy and settling time."
technique: "ah or loo"
pattern:
  type: random
  count: 10
  range: "[L+2, H-2]"
  constraints: "no repeat of previous note; |jump| <= 12; cover low/mid/high thirds of range evenly"
  toneSeconds: 1.5
  gapSeconds: 0.5
  singSeconds: 2.5
  attempts: 2       # replay reference before attempt 2 if attempt 1 missed (like Blanco 2021)
cue: tone-then-sing
assessment: [pitch, settle-time]
instructions: "Listen to the note, then sing it back on 'ah' and hold it. Watch your line slide into the target band. If you miss, you'll hear it again and get a second try."
sources:
  - https://pmc.ncbi.nlm.nih.gov/articles/PMC8297736
  - https://ses.library.usyd.edu.au/handle/2123/1526
  - https://www.frontiersin.org/articles/10.3389/fpsyg.2013.00714/full
```
Evidence: in non-musicians, real-time visual pitch feedback improved intonation, and only the visual-feedback group kept the gain in a transfer phase. That study counted a note as correct within ±50 cents ([Blanco et al. 2021](https://pmc.ncbi.nlm.nih.gov/articles/PMC8297736)). Visual feedback works best when paired with explicit right/wrong knowledge of results.

### 3.4 Scales

#### 11. five-tone-scale

```yaml
id: five-tone-scale
name: "5-Tone Scale"
category: scales
difficulty: 1
purpose: "Foundational stepwise accuracy within a fifth; the most common vocal warm-up pattern."
technique: "mah (alt: 'ah', 'nee', 'oo'; SLS-style variant: count '1-2-3-4-5-4-3-2-1')"
pattern:
  type: notes
  offsets: [0,2,4,5,7,5,4,2,0]
  beats: [1,1,1,1,1,1,1,1,2]
  articulation: legato
  fallback: {offsets: [0,2,4,2,0], beats: [1,1,1,1,2]}   # 3-tone, for beginners / narrow range
tempoBpm: 120
transpose: {startAbove: 2, step: 1, direction: up-down, maxReps: 16, topAllowance: 0}
cue: chord-then-sing-along     # diff 2+: pattern-then-echo
restBeats: 2
assessment: [pitch, transitions]
instructions: "Sing 'mah' on each note: up five steps and back down. Keep each note clean and connected, like walking up and down stairs. Each round moves up a half step; stop if it starts to feel tight."
sources:
  - https://archive.chorusamerica.org/sites/default/files/resources/VocalExercises_DukeVoiceCareCenter.pdf
  - https://ramseyvoice.com/the-10-best-vocal-exercises-for-singers-with-videos/
```
The Ramsey "5-Tone Count" starts on C3 (men) or G3 (women) and is sung on the numbers 1–5 at speech-like strength.

#### 12. major-scale-octave

```yaml
id: major-scale-octave
name: "Major Scale (One Octave)"
category: scales
difficulty: 2
purpose: "Full do-re-mi octave; accuracy of half steps (3-4, 7-8) and the top of the scale."
technique: "ah / loo / solfège (do re mi fa sol la ti do)"
pattern:
  type: notes
  offsets: [0,2,4,5,7,9,11,12,11,9,7,5,4,2,0]
  beats:   [1,1,1,1,1,1,1,2,1,1,1,1,1,1,2]
  articulation: legato
tempoBpm: 100
transpose: {startAbove: 1, step: 1, direction: up, maxReps: 8, topAllowance: 0}
cue: chord-then-sing-along     # diff 3: pattern-then-echo
restBeats: 2
assessment: [pitch, transitions]
instructions: "Sing the full scale up and down: do-re-mi-fa-sol-la-ti-do and back. Watch the two half steps (mi-fa and ti-do); they're the easiest to sing too wide. Breathe at the top if you need to."
sources:
  - https://royalberkshire.nhs.uk/media/5ehceiw2/voice-warm-up-and-warm-down_apr24.pdf
  - https://iastate.pressbooks.pub/comprehensivemusicianship/chapter/3-2-major-scales-aural-training-exercises/
```

### 3.5 Intervals

#### 13. interval-match

```yaml
id: interval-match
name: "Interval Matching"
category: intervals
difficulty: 1   # level 1: echo both notes (unison, 5th, octave); level 2: + 3rds, 4ths, descending; level 3: given root only, sing named interval
purpose: "Relative-pitch accuracy for the building-block intervals: unison, 3rds, 4ths, 5ths, octaves."
technique: "ah (or solfège names: do-mi, do-fa, do-sol, do-do')"
pattern:
  type: interval
  set:
    level1: [0, 7, 12]
    level2: [0, 3, 4, 5, 7, 12, -3, -4, -5, -7, -12]
    level3: same as level2 but only the root is played; interval is named ("Sing a perfect 5th up")
  noteSeconds: [1.2, 1.2]       # played: root, target
  singSeconds: [1.5, 1.5]       # sung: root, target
  trials: 10
  root: "random in [L+2, H-2-max(0,X)] and >= L+2-min(0,X)"
cue: interval-then-echo
assessment: [pitch (absolute), interval-error (relative)]
instructions: "Listen to the two notes, then sing them back on 'ah': first note, then second. What matters most is the distance between your two notes; the screen shows how close you got."
sources:
  - https://archive.chorusamerica.org/sites/default/files/resources/VocalExercises_DukeVoiceCareCenter.pdf
  - https://iastate.pressbooks.pub/comprehensivemusicianship/chapter/3-2-major-scales-aural-training-exercises/
  - https://sonicfield.org/library/production-and-perception-of-musical-intervals
```
Score both values: `absErr` is the target note against the sung target, and `intervalErr = (cents(sung2) - cents(sung1)) - 100*X`. Vurma & Ross found expert listeners accept melodic intervals that are on average 20–25 cents off as "in tune", and that singers tune fifths slightly wide and seconds narrow, so use generous tolerances on `intervalErr`.

#### 14. octave-leap

```yaml
id: octave-leap
name: "Octave Leap"
category: intervals
difficulty: 2
purpose: "Accurately land a large leap (and come back down by step); exercises register shift across an octave."
technique: "ng → 'wee' / 'oo' (lighter vowels make the top easier)"
pattern:
  type: notes
  variants:
    leap:          {offsets: [0,12,0],                  beats: [2,2,2]}
    leap-and-scale:{offsets: [0,12,11,9,7,5,4,2,0],     beats: [2,2,1,1,1,1,1,1,2]}
  default: leap      # promote to leap-and-scale at difficulty 2+
  articulation: legato (connect, light slide allowed but land cleanly)
tempoBpm: 84
transpose: {startAbove: 1, step: 1, direction: up, maxReps: 8, topAllowance: 0}
cue: chord-then-sing-along
restBeats: 2
assessment: [pitch (esp. top note), settle-time, overshoot/scoop]
instructions: "Sing the low note, then jump straight up to the same note an octave higher and land right on it; don't scoop up from underneath. Let the top note be lighter, not louder. Then come back down."
sources:
  - https://archive.chorusamerica.org/sites/default/files/resources/VocalExercises_DukeVoiceCareCenter.pdf
  - https://moorambilla.com/wp-content/uploads/2020/06/Moorambilla-Voices-Vocal-Prep-Modules-3-4-AF.pdf
```

### 3.6 Arpeggios

#### 15. arpeggio-1-3-5-8

```yaml
id: arpeggio-1-3-5-8
name: "Major Arpeggio 1-3-5-8"
category: arpeggios
difficulty: 1
purpose: "Leaps within the major triad; connected breath support across an octave; tuning of 3rds and 5ths."
technique: "mah / yah / 'ah' (alt: 'nee-ah')"
pattern:
  type: notes
  offsets: [0,4,7,12,7,4,0]
  beats: [1,1,1,1,1,1,2]
  articulation: legato
  fallback: {offsets: [0,4,7,4,0], beats: [1,1,1,1,2]}   # 1-3-5-3-1
tempoBpm: 100
transpose: {startAbove: 1, step: 1, direction: up-down, maxReps: 14, topAllowance: 0}
cue: chord-then-sing-along
restBeats: 2
assessment: [pitch, transitions]
instructions: "Sing the notes of the chord up to the octave and back down: 1-3-5-8-5-3-1. Keep the line smooth and connected, like one long phrase. Think of the top note as floating, not reaching."
sources:
  - https://archive.chorusamerica.org/sites/default/files/resources/VocalExercises_DukeVoiceCareCenter.pdf
```

#### 16. staccato-arpeggio

```yaml
id: staccato-arpeggio
name: "Staccato Arpeggio"
category: arpeggios
difficulty: 2
purpose: "Short, detached notes with clean onsets: pitch precision and quick laryngeal adjustments; breath support via pulsed 'h' onsets."
technique: "ha (aspirate onset; later an 'imaginary h'), each note short and bouncy"
pattern:
  type: notes
  offsets: [0,4,7,12,7,4,0]
  beats: [0.5,0.5,0.5,0.5,0.5,0.5,0.5]    # sung length
  gapBeats: 0.5                            # silence after each note
  articulation: staccato
tempoBpm: 96
transpose: {startAbove: 1, step: 1, direction: up, maxReps: 10, topAllowance: 0}
cue: chord-then-sing-along
restBeats: 2
assessment: [pitch (short-window), onset-cleanliness, separation]
instructions: "Sing each note as a short, bouncy 'ha', like a little laugh, with tiny silences in between. Every note should start right on pitch, no sliding in. The bounce comes from your belly, not your throat."
sources:
  - https://archive.chorusamerica.org/sites/default/files/resources/VocalExercises_DukeVoiceCareCenter.pdf
  - https://www.rider.edu/sites/default/files/docs/voiceteacher-basic_guide_for_beginning_teachers.pdf
  - https://www.30daysinger.com/tutorial/vocal-agility-daily-warmup-for-low-voice/2
```
Scoring [design]: notes last about 300 ms. Evaluate from 60 ms after voice onset to the note end, use the median, and add +10 cents to the tolerance. Add "separation" as the fraction of the inter-note gaps that are unvoiced.

#### 17. descending-arpeggio

```yaml
id: descending-arpeggio
name: "Descending Arpeggio 5-8-5-3-1"
category: arpeggios
difficulty: 2
purpose: "Start high-light and carry that lightness down; helps blend registers from the top (Duke variation; SLS lists 'Descending Arpeggio')."
technique: "noo / 'nya' / ah"
pattern:
  type: notes
  offsets: [7,12,7,4,0]
  beats: [1,1,1,1,2]
  articulation: legato
tempoBpm: 96
transpose: {direction: down, step: 1, maxReps: 10, topAllowance: 0}   # first rep top note = H; descend until root < L
cue: chord-then-sing-along
restBeats: 2
assessment: [pitch, transitions]
instructions: "Start on the middle note, pop up to the top lightly, then float down through the chord to the bottom. Keep the top light and let that easy feeling carry all the way down."
sources:
  - https://archive.chorusamerica.org/sites/default/files/resources/VocalExercises_DukeVoiceCareCenter.pdf
  - https://apps.apple.com/us/app/id6740192619
  - https://screensdesign.com/showcase/vocalista-vocal-training
```
Vocalista shows a "Descending Nya" exercise ([ScreensDesign](https://screensdesign.com/showcase/vocalista-vocal-training)). "nya" is a good alternative syllable here.

### 3.7 Agility

#### 18. nine-tone-scale

```yaml
id: nine-tone-scale
name: "9-Tone Scale"
category: agility
difficulty: 2
purpose: "Longer runs (a ninth) for flexibility and agility; crosses the octave so the singer must manage the top without pushing."
technique: "ah (alt: lip trill for difficulty 1, 'ee' for brightness)"
pattern:
  type: notes
  offsets: [0,2,4,5,7,9,11,12,14,12,11,9,7,5,4,2,0]
  beats:   [0.5,0.5,0.5,0.5,0.5,0.5,0.5,0.5,1,0.5,0.5,0.5,0.5,0.5,0.5,0.5,2]
  articulation: legato
tempoBpm: 92          # eighth notes ≈ 3 notes/s
transpose: {startAbove: 1, step: 1, direction: up, maxReps: 8, topAllowance: 0}
cue: chord-then-sing-along
restBeats: 2
assessment: [pitch, contour, transitions]
instructions: "Sing up nine notes and back down on one breath: 1-2-3-4-5-6-7-8-9 and down again. Keep it light and even, as if the notes are beads on a string. Breathe before each round."
sources:
  - https://archive.chorusamerica.org/sites/default/files/resources/VocalExercises_DukeVoiceCareCenter.pdf
  - https://www.dummies.com/art-center/music/singing/taking-your-singing-agility-to-new-levels/
```

#### 19. rossini-scale

```yaml
id: rossini-scale
name: "Rossini Scale (fast 9-tone run)"
category: agility
difficulty: 3
purpose: "Bel-canto style fast run for vocal agility; tests clean, quick pitch changes."
technique: "ah (open, light; no 'h' between notes)"
pattern:
  type: notes
  offsets: [0,2,4,5,7,9,11,12,14,12,11,9,7,5,4,2,0]
  beats: 0.25 for all notes except last = 2       # sixteenths
  articulation: legato (fast)
  variants:
    harmonic-minor: [0,2,3,5,7,8,11,12,14,12,11,8,7,5,3,2,0]
tempoBpm: {start: 72, max: 120, stepPerLevel: 8}   # 72 bpm 16ths = 4.8 notes/s; 120 = 8 notes/s
transpose: {startAbove: 1, step: 1, direction: up, maxReps: 6, topAllowance: -1}
cue: pattern-then-echo   # hearing it first helps at speed
restBeats: 3
assessment: [contour, pitch (lenient), tempo-consistency]
instructions: "This is a quick, light run up nine notes and back down. Keep it small and nimble: more 'tickle' than 'push'. Nail the top note and the last note; the middle should sound even, not smeared."
sources:
  - https://apps.apple.com/app/id6447265295
  - https://www.prestomusic.com/sheet-music/products/8204967--gioachino-rossini-william-shakespeare-christoph-willibald-gluck-the-art-of-singing
  - https://www.dummies.com/art-center/music/singing/taking-your-singing-agility-to-new-levels/
```
**[unverified]** "Rossini scale" is a teaching nickname. We could not find one canonical note sequence. A bel-canto training app lists a "Rossini Scale" in major and harmonic minor ([Bel Canto Serioso](https://apps.apple.com/app/id6447265295)), and Rossini's own method contains agility scales. The fast 1–9–1 run used here is the common studio form.
Scoring [design]: at 8 notes/s each note lasts 125 ms, which is too short for stable per-note medians. Score the **contour** (did the sequence of pitch maxima and minima follow the pattern, using DTW alignment against the target), plus per-note accuracy on the top note and the final note only.

### 3.8 Range and bridging (SLS-style)

#### 20. sls-mum-octave-and-half

```yaml
id: sls-mum-octave-and-half
name: "Octave-and-a-Half 'Mum'"
category: range
difficulty: 2
purpose: "Smooth bottom-to-top connection through the bridges with a stable (non-rising) larynx; SLS signature pattern."
technique: "mum (keep it 'mum', never 'mam'), speech-level volume"
pattern:
  type: notes
  offsets: [0,4,7,12,16,19,17,14,11,7,5,2,0]     # 1-3-5-8-10-12-11-9-7-5-4-2-1
  beats:   [0.5,0.5,0.5,0.5,0.5,1,0.5,0.5,0.5,0.5,0.5,0.5,2]
  articulation: legato
  fallback: {offsets: [0,4,7,12,11,9,7,5,4,2,0]}   # octave version if span 19 doesn't fit
tempoBpm: 96
transpose:
  startRootFemale: 55  # G3 (Ramsey start); clamp to >= L
  startRootMale: 48    # C3
  step: 1
  direction: up
  topAllowance: 1
  maxReps: 10
cue: chord-then-sing-along
restBeats: 2
assessment: [pitch, transitions, coverage]
instructions: "Sing 'mum mum mum…' on each note, up an octave and a half and back down. Keep the 'u' like 'mum', not 'mam', all the way up, and don't get louder as you go higher. Let the top feel light and speech-like."
sources:
  - https://content.alfred.com/catpages/00-3379.pdf
  - https://ramseyvoice.com/the-10-best-vocal-exercises-for-singers-with-videos/
  - https://www.30daysinger.com/forums/discussion/technique-and-style/15-Octave-Arpeggio-day-13-beginner-course
```
The 1.5-octave pattern 1-3-5-8-10-12-11-9-7-5-4-2-1 is confirmed in the 30 Day Singer "Long Line" thread, which writes it as 1-3-5-8-3-5-4-2-7-5-4-2-1 with the second octave renumbered. Riggs: "continue to say 'Mum' as you sing higher. Don't go to 'Mam'—that would mean your larynx is starting to come up."

#### 21. sls-goog-octave-and-half

```yaml
id: sls-goog-octave-and-half
name: "Octave-and-a-Half 'Goog'"
category: range
difficulty: 3
purpose: "The 'G' consonant + 'oo' vowel keeps the larynx low and the folds connected on the way up; harder than 'mum'."
technique: "goog (alternatives: 'gug', 'gee' (Ramsey #4))"
pattern: same as sls-mum-octave-and-half
tempoBpm: 96
transpose: {as sls-mum-octave-and-half, topAllowance: -2}   # Riggs: don't take G-syllables as high as 'mum'
cue: chord-then-sing-along
restBeats: 2
assessment: [pitch, transitions]
instructions: "Sing 'goog' on each note, with a clear 'g' and a dopey, relaxed 'oo'. It's harder than 'mum', so we won't go as high. If the sound gets squeezed, it's fine to stop a few notes early."
sources:
  - https://content.alfred.com/catpages/00-3379.pdf
  - https://ramseyvoice.com/the-10-best-vocal-exercises-for-singers-with-videos/
```
Riggs: "In Exercise 7-b through 7-e, don't take the exercise as high as you did with 7-a. The 'G' sound (7-b through 7-d) and the 'K' sound (7-e) are much more difficult to sing than the 'Mum' sound because of the motion of your tongue." **[unverified]** The exact spelling of the G-syllables in each edition ("goog", "gug", "gee") varies.

#### 22. sls-nay-octave-repeat

```yaml
id: sls-nay-octave-repeat
name: "Bratty 'Nay' Octave Repeat"
category: range
difficulty: 2
purpose: "Bright, nasal 'nay' keeps the folds together through the bridge; repeated touches of the octave train an easy top."
technique: "bratty 'nay' (like a whiny kid), exaggerate the 'n'; not forced into the nose"
pattern:
  type: notes
  offsets: [0,4,7,12,7,12,7,12,7,4,0]      # 1-3-5-8-5-8-5-8-5-3-1
  beats:   [0.5,0.5,0.5,0.5,0.5,0.5,0.5,0.5,0.5,0.5,2]
  articulation: legato (each note re-articulated 'nay')
tempoBpm: 100
transpose:
  startRootFemale: 61  # C#4 (Ramsey octave-repeat start)
  startRootMale: 52    # E3
  clamp: ">= L"
  step: 1
  direction: up
  topAllowance: 1
  maxReps: 8
cue: chord-then-sing-along
restBeats: 2
assessment: [pitch, transitions]
instructions: "Say 'nay' like a bratty kid, then sing it on every note. Keep the sound bright and a little buzzy, especially around the notes where your voice wants to flip. Don't shove it into your nose, and don't get louder up top."
sources:
  - https://content.alfred.com/catpages/00-3379.pdf
  - https://ramseyvoice.com/the-10-best-vocal-exercises-for-singers-with-videos/
  - https://apps.apple.com/us/app/id6740192619
```
Riggs (Ex. 5): "Don't jam the 'nay nay' sound into your nose. It will be nasal enough with the exaggeration of the 'n' sound." Riggs also notes that exercises 5–11 are meant to show the folds "thinning and shortening" and can be dropped once they've served that purpose. **[unverified]** We could not confirm the exact SLS "octave repeat" note sequence in a primary source. 1-3-5-8-5-8-5-8-5-3-1 is the widely taught form. Ramsey also lists variants on "nae", "bae" and "mah".

#### 23. lip-trill-octave-and-half

```yaml
id: lip-trill-octave-and-half
name: "Octave-and-a-Half Lip Trill"
category: range
difficulty: 2
purpose: "The safest wide-range pattern: SOVT back-pressure lets the singer cross both bridges and approach the top with minimal strain."
technique: "lip trill with 'uh' underneath"
pattern:
  type: notes
  offsets: [0,4,7,12,16,19,17,14,11,7,5,2,0]
  beats:   [0.5,0.5,0.5,0.5,0.5,1,0.5,0.5,0.5,0.5,0.5,0.5,2]
  articulation: legato
tempoBpm: 96
transpose:
  startRootFemale: 55   # G3
  startRootMale: 48     # C3
  clamp: ">= L"
  step: 1
  direction: up
  topAllowance: 2       # may exceed H by 2, capped at FH-1
  maxReps: 12
cue: chord-then-sing-along
restBeats: 2
assessment: [coverage, glide/trill-continuity, pitch (top + last note)]
instructions: "Keep a relaxed lip trill going and follow the notes up an octave and a half and back down. Keep the trill even; if it stops at the top, use less air rather than more. This is where we gently stretch your range, so stop if anything feels tight."
sources:
  - https://ramseyvoice.com/the-10-best-vocal-exercises-for-singers-with-videos/
  - https://cherylportermethod.com/lip-trills
  - https://archive.chorusamerica.org/sites/default/files/resources/VocalExercises_DukeVoiceCareCenter.pdf
```

#### 24. range-edge-high

```yaml
id: range-edge-high
name: "Top Note Touch"
category: range
difficulty: 3
purpose: "Measured, gentle extension of the comfortable ceiling: brief touches of notes at and just above H."
technique: "ng, 'oo', or lip trill; light/head voice allowed and encouraged"
pattern:
  type: glide
  glide: [{to: -5, hold: 0.5}, {to: 0, beats: 1}, {hold: 1}]   # slide up a 4th into the target, hold ~1 s
targets: ["H-1", "H", "H+1", "H+2"]       # capped at FH-1; each target attempted up to 2x
tempoBpm: 60
stopWhen: "target missed twice, OR user rates 'Strained'"
cue: tone-then-sing     # play target first
restBeats: 3
assessment: [pitch (held part), coverage, self-rating]
instructions: "Slide gently up into the top note on a light 'ng' or 'oo' and hold it for just a moment. Light and easy is the goal, not loud. If it feels pinched, tap 'Strained' and we'll stop there."
sources:
  - https://www.vocology.utah.edu/_resources/documents/intro_a_video_straw_phonation_titze.pdf
  - https://theadultspeechtherapyworkbook.com/vocal-function-exercises/
  - https://www.nats.org/_Library/Science_Informed_Voice_Pedagogy_Resource/Voice_Range_Profile_docx.pdf
```
Results feed range progression (section 4.3).

#### 25. range-edge-low

```yaml
id: range-edge-low
name: "Bottom Note Touch"
category: range
difficulty: 3
purpose: "Gentle extension of the comfortable floor; relaxed descent without pressing or creaking."
technique: "'uh' or 'oo', relaxed, moderate-soft volume"
pattern:
  type: glide
  glide: [{to: 5, hold: 0.5}, {to: 0, beats: 1}, {hold: 1}]
targets: ["L+1", "L", "L-1", "L-2"]       # capped at FL+1
tempoBpm: 60
stopWhen: "target missed twice (unvoiced/fry/|err|>100c), OR user rates 'Strained'"
cue: tone-then-sing
restBeats: 3
assessment: [pitch (held part), self-rating]
instructions: "Slide down into the low note on a relaxed 'uh' and let it rest there for a moment. Don't press down with your chin or force volume; low notes are naturally quieter. If it turns into a crackle, that's your limit for today."
sources:
  - https://www.nats.org/_Library/Science_Informed_Voice_Pedagogy_Resource/Voice_Range_Profile_docx.pdf
  - https://theadultspeechtherapyworkbook.com/vocal-function-exercises/
```
**[design]** Place this early in the session or before high work when possible, since the NATS handout notes that the low range is less accessible after extensive high singing.

### 3.9 Cool-down

#### 26. yawn-sigh-descend

```yaml
id: yawn-sigh-descend
name: "Yawn-Sigh Slides"
category: cooldown
difficulty: 1
purpose: "Release: relaxed, descending glides from high to low with shrinking range (Duke cool-down); returns larynx to rest."
technique: "yawn-sigh on 'hah' or 'hoo' (light, slightly breathy is OK)"
pattern:
  type: glide
  reps:
    - [{to: "H-3", hold: 0.3}, {to: "L+1", beats: 3}]
    - [{to: "H-6", hold: 0.3}, {to: "L+1", beats: 2.5}]
    - [{to: "H-9", hold: 0.3}, {to: "L+2", beats: 2}]
    - [{to: "max(L+7, H-12)", hold: 0.3}, {to: "L+2", beats: 1.5}]
tempoBpm: 60
cue: start-tone-only
restBeats: 3
assessment: [completion, glide-continuity]   # not pitch-scored
instructions: "Start a lazy yawn, then let a sigh slide down from high to low on 'haaah'. Each sigh starts a bit lower than the last. Let your jaw and shoulders drop."
sources:
  - https://archive.chorusamerica.org/sites/default/files/resources/VocalExercises_DukeVoiceCareCenter.pdf
  - https://royalberkshire.nhs.uk/media/5ehceiw2/voice-warm-up-and-warm-down_apr24.pdf
  - https://openaccess.marmara.edu.tr/entities/publication/92bf14ea-2e32-4e56-a0f2-4edd144b87b1/full
```

#### 27. descending-5-tone-cooldown

```yaml
id: descending-5-tone-cooldown
name: "Descending Hum / Trill Cool-down"
category: cooldown
difficulty: 1
purpose: "Quiet SOVT descending scales stepping downward: brings the voice back to the comfortable middle/low after work."
technique: "lip trill (default) or gentle hum 'mm'"
pattern:
  type: notes
  offsets: [7,5,4,2,0]
  beats: [1,1,1,1,2]
  articulation: legato
tempoBpm: 100
transpose: {direction: down, step: 1, maxReps: 8, startTop: "H-3"}   # first rep top note = H-3; stop when root < L+1
cue: chord-then-sing-along
restBeats: 2
assessment: [completion, pitch (lenient ±50)]
instructions: "Softly trill or hum down five notes, and each round steps a little lower. Keep it quiet and easy, like you're winding down. Feel the buzz on your lips."
sources:
  - https://royalberkshire.nhs.uk/media/5ehceiw2/voice-warm-up-and-warm-down_apr24.pdf
  - https://vocology.utah.edu/_resources/documents/sovt_warmup_and_cooldown_on_voice_fatigue_after_online_instruction_manternachb_manternachj.pdf
```

#### 28. fricative-glide-down

```yaml
id: fricative-glide-down
name: "Buzz-Down Glides"
category: cooldown
difficulty: 1
purpose: "Gentle downward glides on voiced fricatives (SOVT) as in the NHS warm-down; optional fry-to-tone release."
technique: "'zzz', 'vvv', then 'whooo' (default). Optional variant 'fry-to-tone': start in gentle vocal fry (creak) and let it turn into a soft 'uh' tone, then slide down."
pattern:
  type: glide
  reps:
    - {sound: "zz",   glide: [{to: "L+9", hold: 0.3}, {to: "L+1", beats: 3}]}
    - {sound: "vv",   glide: [{to: "L+9", hold: 0.3}, {to: "L+1", beats: 3}]}
    - {sound: "whoo", glide: [{to: "L+7", hold: 0.3}, {to: "L+1", beats: 3}]}
  variantFryToTone:      # optional, off by default
    glide: [{fry: 1.0}, {to: "L+4", hold: 1.0}, {to: "L+1", beats: 2}]
tempoBpm: 60
cue: start-tone-only
assessment: [completion]       # fry is not pitch-trackable; don't score it
instructions: "Make a buzzy 'zzz' and let it slide gently downward, then do the same on 'vvv' and a soft 'whooo'. Keep everything quiet and floppy. That's it, you're winding down."
sources:
  - https://royalberkshire.nhs.uk/media/5ehceiw2/voice-warm-up-and-warm-down_apr24.pdf
  - https://www.nats.org/_Library/Event_Documents/Nuts_Bolts_Of_Semi-Occluded_Exercises_copy_2.pdf
  - https://theadultspeechtherapyworkbook.com/vocal-function-exercises/
```
Caution: the evidence for vocal fry as a cool-down is thin. Stemple's VFE glides are explicitly done "without glottal fry". Keep the fry variant optional and brief, and don't recommend it for users who report hoarseness.

#### 29. speaking-reset

```yaml
id: speaking-reset
name: "Speaking Voice Reset"
category: cooldown
difficulty: 1
purpose: "Finish with speech (syllable → word → phrase) at the natural speaking pitch; Duke cool-down step 3. NHS notes speaking pitch can stay high after singing."
technique: "spoken 'mm-hmm', 'one, two, three, four, five', 'Good morning, how are you?'"
pattern: {type: speech, items: ["mm-hmm (x3)", "count 1–5", "one short phrase"]}
cue: none
assessment: [speech-F0 vs baseline S]   # show 'Your speaking voice is back to normal' if |median-S| <= 2 semitones
instructions: "Say 'mm-hmm' a few times like you're agreeing with someone, then count to five and say a short phrase in your normal voice. This settles your voice back into everyday speaking."
sources:
  - https://archive.chorusamerica.org/sites/default/files/resources/VocalExercises_DukeVoiceCareCenter.pdf
  - https://royalberkshire.nhs.uk/media/5ehceiw2/voice-warm-up-and-warm-down_apr24.pdf
```

### 3.10 Requirement coverage checklist

hum sustained → `hum-sustain`; lip trill 5-tone → `lip-trill-5-tone`; ng siren/slide → `ng-siren`; straw → `straw-phonation`; 5-tone scale → `five-tone-scale`; major octave → `major-scale-octave`; 1-3-5-8-5-3-1 → `arpeggio-1-3-5-8`; octave jump → `octave-leap`; interval matching (unison/3rds/4ths/5ths/octaves) → `interval-match`; messa di voce pitch-only → `messa-di-voce-hold` (+ VFE holds); 1-5-1 slides → `slide-1-5-1`; staccato arpeggio → `staccato-arpeggio`; 9-tone → `nine-tone-scale`; Rossini → `rossini-scale`; yawn-sigh → `yawn-sigh-descend`; single-note random matching → `pitch-match-single`; nay/mum/goog → `sls-nay-octave-repeat`, `sls-mum-octave-and-half`, `sls-goog-octave-and-half`; fry-to-tone / descending slides → `fricative-glide-down` (fry variant), `descending-5-tone-cooldown`.

---

## 4. Daily routine templates and progression

Timing estimates assume about 6 s per scale rep (pattern + 2 rest beats) and include short instruction screens. Ordering follows section 1.1.

### 4.1 Templates

**Quick 5 min (any level, "maintenance")**
1. `hum-sustain`: 3 reps
2. `lip-trill-siren`: 3 reps
3. `lip-trill-5-tone`: ascending only, 8 reps max
4. `pitch-match-single`: 6 notes
5. `five-tone-scale`: up only, 8 reps max
6. `yawn-sigh-descend`: 3 reps
7. `speaking-reset`

**Beginner, Daily 10 min (default)**
1. `hum-sustain`: 5 reps (≈0.6 min)
2. `lip-trill-siren`: 3 reps (≈0.5 min)
3. `lip-trill-5-tone`: up-down, max 12 (≈1.3 min)
4. `ng-siren`: 3 octave sirens + 1 full (≈0.7 min)
5. `slide-1-5-1`: variant one-three-one for weeks 1–2, then one-five-one, 6 reps (≈1 min)
6. `five-tone-scale`: fallback 3-tone in week 1, then 5-tone, up-down, max 12 (≈1.3 min)
7. `pitch-match-single`: 10 notes, 2 attempts (≈1.5 min)
8. `messa-di-voce-hold`: 5 holds × 6 s, no swell (≈0.8 min)
9. `arpeggio-1-3-5-8`: fallback 1-3-5-3-1 until unlocked, 8 reps (≈0.9 min)
10. `yawn-sigh-descend`: 4 reps (≈0.4 min)
11. `descending-5-tone-cooldown`: 6 reps (≈0.6 min)
12. `speaking-reset` (≈0.2 min)

**Intermediate, Daily 15 min**
1. `straw-phonation`: glides + accents (2 min)
2. `lip-trill-5-tone`: up-down
3. `ng-siren`
4. `vfe-sustained-ee`: 2 reps
5. `five-tone-scale`: cue `pattern-then-echo`
6. `major-scale-octave`: 6 reps
7. `interval-match`: level 2, 10 trials
8. `arpeggio-1-3-5-8`: full
9. `octave-leap`: variant leap, 6 reps
10. `sls-mum-octave-and-half`: 8 reps
11. `lip-trill-octave-and-half`: 8 reps (range work)
12. `messa-di-voce-hold`: 4 holds × 8 s with swell
13. `yawn-sigh-descend` → `descending-5-tone-cooldown` → `speaking-reset`

**Advanced, Daily 20 min**
1. `straw-phonation`: 3 min
2. `lip-trill-siren` + `ng-siren` (full-range sirens)
3. `range-edge-low`: early, while the low range is fresh
4. `vfe-power-notes`: 1 rep per note
5. `major-scale-octave`: `pattern-then-echo`, advanced tolerance
6. `interval-match`: level 3 (named intervals, root only)
7. `staccato-arpeggio`
8. `descending-arpeggio`
9. `nine-tone-scale` → `rossini-scale` (tempo by level)
10. `sls-nay-octave-repeat` → `sls-goog-octave-and-half`
11. `lip-trill-octave-and-half` → `range-edge-high`
12. `messa-di-voce-hold`: 3 holds × 12 s with swell
13. `pitch-match-single`: level 3 (memory delay)
14. Cool-down: `yawn-sigh-descend`, `fricative-glide-down`, `descending-5-tone-cooldown`, `speaking-reset`

**"Light day / tired voice" (offered when the check-in says hoarse or tired)**
`hum-sustain` (3) → `straw-phonation` (2 min) → `lip-trill-siren` (3) → `descending-5-tone-cooldown` → `speaking-reset`. Soft only. No range or agility work.

### 4.2 Choosing a level [design]

- New users start at Beginner. Their first session doubles as calibration: it uses the range-test results and beginner tolerances.
- Suggest moving up a level when the rolling 5-session average of all exercise scores is ≥ 80% at the current level's tolerance.
- Suggest moving down when the rolling average is < 55%, or when the user reports "Strained" 2 or more times in a week.

### 4.3 Progression rules (per exercise) [design]

| Trigger | Action |
|---|---|
| Exercise score ≥ 85% in 3 consecutive sessions | Unlock the next variant (fallback → full pattern; 1-3-1 → 1-5-1 → 1-8-1; leap → leap-and-scale; interval level 1 → 2 → 3); or switch cue `sing-along` → `pattern-then-echo`; or tighten the tolerance tier by one step |
| Agility (`rossini-scale`): contour score ≥ 85% in 3 sessions | Tempo +8 BPM (max 120) |
| Sustain exercises: held duration ≥ target in 3 sessions | Target +2 s (max 12 s for messa di voce; VFE is open-ended, show the personal best) |
| Score < 60% in 2 consecutive sessions | Revert to the previous variant, tempo or tolerance |
| **Range ceiling:** in `range-edge-high`, the `H+1` touch passes (≥ 0.7 s within ±50 cents, rated not "Strained") in 3 of the last 5 sessions | `H += 1`. Max +1 semitone per 7 days. Never above `FH - 1` (re-test to raise `FH`) |
| **Range floor:** in `range-edge-low`, the `L-1` touch passes in 3 of the last 5 sessions | `L -= 1`. Same limits, with `FL + 1` as the cap |
| User rates "Strained" on a range exercise | Next session, `topAllowance` for that exercise −2 (min −2). `H` is not raised for 7 days |
| Top note of a scale or arpeggio pattern repeatedly missed (|err| > 100 cents in 2 sessions) | Lower that exercise's `topAllowance` by 1 |
| Every 28 days | Prompt a full range re-test. Show the before/after range on the keyboard graphic |

---

## 5. Assessment conventions

### 5.1 What counts as "in tune"

| Finding | Source |
|---|---|
| Expert listeners judged melodic intervals that were on average **20–25 cents** out of tune as correctly tuned | [Vurma & Ross 2006, *Music Perception*](https://sonicfield.org/library/production-and-perception-of-musical-intervals) |
| A tolerance zone of about **±10 cents** was found in a study of a sung *Ave Maria* (stricter, context-dependent) | Sundberg et al., as summarized in the same source |
| Poor-pitch singing studies use cut-offs of **50 cents** or **100 cents**, or variable criteria. There is no standard | [Dalla Bella 2015, "Defining poor-pitch singing"](https://sonicfield.org/library/defining-poor-pitch-singing) |
| About 10–15% of non-musicians are inaccurate singers. The figure rises to about 55% when imprecision (inconsistency across repeats) is counted | [Frontiers review](https://www.frontiersin.org/articles/10.3389/fpsyg.2013.00714/full), citing Pfordresher et al. 2010 |
| A visual-feedback training study counted a note as correct **within ±50 cents** | [Blanco et al. 2021](https://pmc.ncbi.nlm.nih.gov/articles/PMC8297736) |
| Pitch-analysis software is accurate to about ±2–3 cents. Just-intonation singers can sit 12–17 cents "off" the equal-temperament grid | Practitioner reports (Melodyne/Gearspace), anecdotal |

**Recommended tolerance tiers for Vocal Gym [design, derived from the above]:**

| Tier | "Perfect" (full credit) | "Good" (partial) | "Miss" beyond | Default for |
|---|---|---|---|---|
| Beginner | ≤ 20 cents | ≤ 50 cents | > 50 cents | Difficulty 1, first 2 weeks |
| Intermediate | ≤ 15 cents | ≤ 35 cents | > 35 cents | After the first level-up |
| Advanced | ≤ 10 cents | ≤ 25 cents | > 25 cents | Advanced users (matches the 20–25 cents perceptual threshold) |

Adjustments: lip trill, straw and hum +10 cents (noisier F0); staccato +10 cents; fast agility notes are scored on contour (below).

Per-note score: `s = 1` if `|e| ≤ perfect`. Otherwise it falls linearly from 1 at `perfect` to 0.5 at `good`, then to 0 at `good + 25 cents`. A "miss" has `s = 0`. A note is also a miss if less than 50% of its evaluation window is voiced.

### 5.2 Measuring a note

1. **Pitch tracker:** YIN or pYIN family (the Blanco study used pYIN via Tony), with a 10 ms hop and a ≥ 40 ms window for low voices (male F0 down to about 70 Hz). Set a voicing-confidence threshold, and lower it for SOVT exercises.
2. **Latency compensation:** calibrate the round-trip audio latency once with a tap or clap test, or allow a ±150 ms alignment search per note.
3. **Evaluation window:** skip the onset, which is the first `max(100 ms, 15% of the note)`, and the last 50 ms (release or transition). Staccato notes skip 60 ms.
4. **Statistic:** the **median** cents error of the voiced frames in the window. The median is robust to vibrato and scoops. Classical vibrato oscillates around the target, so instantaneous values would be unfair [design].
5. **Octave errors:** UltraStar folds sung pitch into the octave of the target before comparing (`while (sung - target > 6) sung -= 12`) ([USDX UNote.pas](https://github.com/UltraStar-Deluxe/USDX/blob/master/src/base/UNote.pas)). **[design]** Fold for pitch, scale, arpeggio and interval exercises (still flag "sung an octave lower" to the user). Never fold in range-test or range exercises.
6. **Settle time** (single-note matching and leaps): the time from voice onset until the 100 ms moving median enters the "good" band. Report it; it shows scooping.

### 5.3 Scoring sustained notes [design]

For `hum-sustain`, VFE and `messa-di-voce-hold`, using the window from onset + 300 ms to the end:
- **In-tune ratio:** fraction of voiced frames with |error| ≤ the "good" threshold, using a 150 ms median-smoothed contour (removes vibrato).
- **Stability:** standard deviation of the smoothed contour in cents. Map ≤ 8 cents → 1.0 and ≥ 30 cents → 0.
- **Drift:** |median of last 1 s − median of first 1 s|. Map ≤ 10 cents → 1.0 and ≥ 40 cents → 0.
- **Duration:** achieved / target, capped at 1 (VFE: report seconds and personal best instead).
- Composite: `0.4·inTune + 0.25·stability + 0.15·drift + 0.2·duration`.
- Messa di voce extra: show the correlation of loudness (RMS dB) against a triangle envelope, and whether pitch moved with loudness (the slope of cents against dB).

### 5.4 Scoring glides, sirens and SOVT [design]

- **Coverage:** `(maxReached − minReached) / targetSpan`, using the 2nd and 98th percentiles of voiced frames.
- **Continuity:** 1 − (total unvoiced gap time inside the glide / glide time). Gaps shorter than 60 ms are ignored.
- **Breaks:** jumps > 250 cents within 30 ms (register flips or cracks). Count them and show them on the graph rather than penalizing hard; they are information.
- **Held nodes** (for example, the ends of `slide-1-5-1`) are scored like notes.
- **Composite:** `0.4·coverage + 0.4·continuity + 0.2·(1 − min(breaks, 3)/3)`.

### 5.5 Patterns, agility and session scores [design]

- **Pattern rep score:** the mean of the note scores, weighted by note duration (UltraStar also weights by beats: points accrue per on-pitch beat, so long notes count more).
- **Agility (fast runs):** align the sung contour to the target sequence with DTW. Contour score = fraction of target notes whose aligned segment is within ±(good + 15) cents. Also score the top and final notes normally.
- **Interval exercises:** `0.5·absScore + 0.5·intervalScore`.
- **Exercise score:** the mean of rep scores, plus a "best rep" highlight. **Session score:** the mean of the scored exercises (cool-downs are excluded, just marked complete).
- **Stars:** ≥ 90% → 3 stars, ≥ 75% → 2 stars, ≥ 50% → 1 star (Vocalista shows a score plus a star animation).

### 5.6 How pitch-tracking singing apps score (reference points)

- **UltraStar Deluxe (open source karaoke):** the pitch is quantized to semitones, then octave-folded. A beat is a hit if `|targetTone − sungTone| ≤ Range`, where `Range = 2 − Level`: Easy ±2 semitones, Medium ±1, Hard 0, meaning the exact semitone (±50 cents). Points are split across notes in proportion to their length, golden notes are scored separately, and a line bonus is capped at 1000 points ([UNote.pas](https://github.com/UltraStar-Deluxe/USDX/blob/master/src/base/UNote.pas)). This is a coarse, game-oriented model that is far too lenient for training.
- **Vocalista:** real-time pitch line against target notes, a score and stars after each exercise, and AI insights on pitch, breathiness and resonance. Breathiness and resonance need an iPhone 13 Pro or newer ([App Store](https://apps.apple.com/us/app/vocalista-learn-to-sing/id6444087548), [ScreensDesign](https://screensdesign.com/showcase/vocalista-vocal-training)).
- **Research systems:** SINGAD showed the voice as a line, with higher pitch nearer the top of the screen ([Welch et al.](https://www.ioa.org.uk/system/files/publications/GF%20WELCH%20C%20RUSH%20D%20HOWARD%20THE%20SINGAD%20SINGING%20ASSESSMENT%20AND%20DEVELOPMENT%20SYSTEM%20FIRST%20APPLICATIONS%20IN%20THE%20CLASSROOM.pdf)). SkyNote showed the target as a bar and the voice as a moving line ([Blanco 2021](https://pmc.ncbi.nlm.nih.gov/articles/PMC8297736)). Visual feedback works best with explicit right/wrong knowledge of results ([Blanco 2021](https://pmc.ncbi.nlm.nih.gov/articles/PMC8297736); [Wilson 2006](https://ses.library.usyd.edu.au/handle/2123/1526)).
- Commercial karaoke apps (Smule, SingStar, Yousician, WeSing) do not publish their tolerances. Third-party claims (for example, WeSing "±5 cents full marks") are unreliable and were not used.

---

## 6. Vocalista notes (iOS / Android, "Vocalista: Learn to Sing")

**Sources:** [App Store listing](https://apps.apple.com/us/app/vocalista-learn-to-sing/id6444087548), [vocalista.app](https://vocalista.app/), [ScreensDesign UI breakdown](https://screensdesign.com/showcase/vocalista-vocal-training), [Bloom Vocal review (competitor-written)](https://www.bloomvocal.site/en/blog/vocalista-review-2026).

### 6.1 Features

- **Range-personalized exercises:** "All exercises are adjusted to your vocal range so you can do them with ease."
- **Microphone range test in onboarding.** Onboarding has about 6 steps: experience level, goals, range test, then a generated practice plan, then the paywall (7-day trial into a yearly plan). If the test fails, the user can set the range manually. A reviewer wanted more range options than "tenor/baritone"-style categories, which suggests voice-type presets exist.
- **Personalized plan and a "For You" home screen** with quick picks, plus a browsable **exercise library**.
- **Exercise categories:** breathing, tone, agility, range and scales. Recent updates (versions 7.3–7.6, 2026) added one new exercise each in scales, agility, breathing and tone. Exercise names seen include "Descending Nya".
- **Exercise screen:** an audio **preview** before starting, and during the exercise a **live moving pitch line over target note bars** (described as "Guitar Hero for your voice") with a minimal layout focused on the current exercise.
- **Feedback:** a score and star animation after each exercise, and AI insights on **pitch, breathiness, resonance** (the latter two need an iPhone 13 Pro or newer). One screen showed "Breath accuracy 30% – Your breath is off", which the reviewer said should give more specific advice.
- **Habit features:** a **daily goal** (number of exercises), a scheduled reminder, **badges/achievements**, and "bite-sized theory lessons". Positioned as "5 minutes a day".
- **Reported issues:** pitch misdetection with background noise or vibrato; some exercises "very fast paced"; layout friction; users wanting more range customization; the app hearing its own playback (wired earbuds advised).

### 6.2 UI patterns worth copying (and improving) [design]

1. **Onboarding range test with a manual fallback.** Add clear step-by-step prompts ("Sing 'ah' on this note… lower… lower"), forgiving detection (section 2.3 pass rule), a live keyboard showing the notes passed, and an always-available "Set manually / pick a voice type".
2. **Range shown as a keyboard band** (full and comfortable), with voice-type labels as a friendly result.
3. **Home: "Today's workout"** card (the routine template) plus "For You" picks and a library grouped by category (Warm-up, Pitch, Scales, Intervals, Arpeggios, Agility, Range, Sustain, Cool-down).
4. **Exercise screen:**
   - A scrolling piano-roll: target note bars labelled with the syllable, and the user's pitch as a live line. Colour the line by accuracy (green within "perfect", yellow within "good", red beyond).
   - Show the current root and note name, a rep counter ("Rep 4 of ~11"), and a "Strained / Stop" button.
   - A **preview** button that plays one rep before starting.
5. **Tempo control** (−/+ BPM), because reviewers found the exercises too fast; also a guide-tone volume and a "guide off" toggle.
6. **Post-exercise card:**
   - Score, 1–3 stars, and best rep.
   - **Specific, actionable tips** derived from the metrics: for example "You tend to go flat on the top note: think light, not heavy", "You scooped into 6 of 9 notes", or "Pitch rose as you got louder". This improves on Vocalista's vague breath message.
7. **Daily goal + streak + gentle reminder**, and badges for milestones such as a first full routine, a 7-day streak, range +1 semitone, or "10 notes within ±10 cents".
8. **Progress view:** range over time (the keyboard band history), accuracy trend per category, and VFE hold-time personal bests.
9. **Headphones prompt** at the first session, with an automatic `pattern-then-echo` fallback when no headphones are detected.
10. **Bite-sized tips/lessons** attached to exercises ("Why lip trills?", "What is the passaggio?", "Voice health basics").

---

## 7. Source list

Pedagogy, clinical and research:
- Duke Voice Care Center, "Ideas for Vocal Exercises": https://archive.chorusamerica.org/sites/default/files/resources/VocalExercises_DukeVoiceCareCenter.pdf
- Titze, I. (2010). "Introducing a Video for Using Straw Phonation", *Journal of Singing* 66(5) (NATS): https://www.vocology.utah.edu/_resources/documents/intro_a_video_straw_phonation_titze.pdf
- Rosenberg, M., "Nuts & Bolts of Semi-Occluded Vocal Tract Exercises" (NATS): https://www.nats.org/_Library/Event_Documents/Nuts_Bolts_Of_Semi-Occluded_Exercises_copy_2.pdf
- NATS Science-Informed Voice Pedagogy, "Voice Range Profile" handout: https://www.nats.org/_Library/Science_Informed_Voice_Pedagogy_Resource/Voice_Range_Profile_docx.pdf
- Royal Berkshire NHS Speech & Language Therapy, "Voice warm up and warm down" (2024): https://royalberkshire.nhs.uk/media/5ehceiw2/voice-warm-up-and-warm-down_apr24.pdf
- Stemple Vocal Function Exercises protocol: https://theadultspeechtherapyworkbook.com/vocal-function-exercises/ ; product page https://pluralpublishing.com/publications/vocal-function-exercises
- Meerschman et al. (2019), SOVT RCT: https://repository.up.ac.za/handle/2263/68230
- Voice Foundation 2025 abstract, straw vs. lip trill in singers: https://voicefoundation.org/view/2025-abstracts/entry/3014/
- Gish et al. (2012), warm-up survey: https://repository.lsu.edu/music_pubs/25
- Ragsdale et al. (2020), warm-up duration (U. Miami news): https://news.med.miami.edu/miller-school-researchers-study-ideal-vocal-warm-up-time-for-singers/
- Manternach & Manternach, SOVT warm-up/cool-down and voice fatigue: https://vocology.utah.edu/_resources/documents/sovt_warmup_and_cooldown_on_voice_fatigue_after_online_instruction_manternachb_manternachj.pdf
- Lip trill / yawn-sigh training study (Marmara Univ.): https://openaccess.marmara.edu.tr/entities/publication/92bf14ea-2e32-4e56-a0f2-4edd144b87b1/full
- Kennedy, messa di voce, *Journal of Singing* (NATS): https://www.nats.org/_Library/Kennedy_JOS_Files_2013/JOS-058-1-2001-061.pdf
- Neil Howlett, "Messa di Voce": https://neilhowlett.com/?p=305
- Rider University, voice teacher basic guide (staccato/[h] onset): https://www.rider.edu/sites/default/files/docs/voiceteacher-basic_guide_for_beginning_teachers.pdf
- Estill Voice blog (SOVT check-in, smooth onset): https://estillvoice.com/2022/05/blog-vocalhealth/
- NIDCD, "Taking Care of Your Voice": https://www.nidcd.nih.gov/health/taking-care-your-voice
- Passaggio (Richard Miller register table): https://en.wikipedia.org/wiki/Passaggio
- Voice types: https://courses.lumenlearning.com/suny-musicappreciationtheory/chapter/introduction/ ; https://human.libretexts.org/Bookshelves/Music/Music_Appreciation/Music_Appreciation_II_(Kuznetsova)/05%3A_Classification_of_Human_Voices/5.01%3A_Vocal_Types_and_Ranges
- Voice range profile / glissando literature: https://www.ncbi.nlm.nih.gov/pmc/articles/PMC10546917/
- Iowa State, aural training (scales/intervals): https://iastate.pressbooks.pub/comprehensivemusicianship/chapter/3-2-major-scales-aural-training-exercises/
- Moorambilla Voices vocal prep ("ng" octave siren): https://moorambilla.com/wp-content/uploads/2020/06/Moorambilla-Voices-Vocal-Prep-Modules-3-4-AF.pdf

Methods and teacher resources:
- Riggs, *Singing for the Stars* (Alfred sample pages: nay, mum, G/K variants): https://content.alfred.com/catpages/00-3379.pdf
- Ramsey Voice Studio, 10 best vocal exercises (SLS-style start notes, nay/mum/gee/lip trill/ng): https://ramseyvoice.com/the-10-best-vocal-exercises-for-singers-with-videos/
- 30 Day Singer, 1.5-octave pattern thread: https://www.30daysinger.com/forums/discussion/technique-and-style/15-Octave-Arpeggio-day-13-beginner-course ; staccato tutorial: https://www.30daysinger.com/tutorial/vocal-agility-daily-warmup-for-low-voice/2
- Cheryl Porter Method, lip trills: https://cherylportermethod.com/lip-trills
- Backstage (Andrew Byrne), increasing range: https://www.backstage.com/advice-for-actors/backstage-experts/tip-increase-range-reduce-tension-while-singing/
- Dummies, singing agility: https://www.dummies.com/art-center/music/singing/taking-your-singing-agility-to-new-levels/
- Rossini, *The Art of Singing* (listing): https://www.prestomusic.com/sheet-music/products/8204967--gioachino-rossini-william-shakespeare-christoph-willibald-gluck-the-art-of-singing
- SLS Exercises app (exercise names, bridge ranges): https://apps.apple.com/us/app/id6740192619
- Bel Canto Serioso app (Rossini scale major/harmonic minor): https://apps.apple.com/app/id6447265295

Pitch accuracy and scoring:
- Blanco, Tassani & Ramirez (2021), visual/auditory feedback in pitch matching: https://pmc.ncbi.nlm.nih.gov/articles/PMC8297736
- Wilson (2006), real-time visual feedback thesis: https://ses.library.usyd.edu.au/handle/2123/1526
- Vurma & Ross (2006), production and perception of sung intervals: https://sonicfield.org/library/production-and-perception-of-musical-intervals
- Dalla Bella (2015), defining poor-pitch singing: https://sonicfield.org/library/defining-poor-pitch-singing
- Berkowska & Dalla Bella, Frontiers review: https://www.frontiersin.org/articles/10.3389/fpsyg.2013.00714/full
- Pfordresher & Brown (2007): https://www.acsu.buffalo.edu/~pqp/pdfs/Pfordresher&Brown_2007_MP.pdf
- Welch et al., SINGAD: https://www.ioa.org.uk/system/files/publications/GF%20WELCH%20C%20RUSH%20D%20HOWARD%20THE%20SINGAD%20SINGING%20ASSESSMENT%20AND%20DEVELOPMENT%20SYSTEM%20FIRST%20APPLICATIONS%20IN%20THE%20CLASSROOM.pdf
- UltraStar Deluxe scoring source (UNote.pas): https://github.com/UltraStar-Deluxe/USDX/blob/master/src/base/UNote.pas

Vocalista:
- App Store: https://apps.apple.com/us/app/vocalista-learn-to-sing/id6444087548
- Website: https://vocalista.app/
- ScreensDesign UI breakdown: https://screensdesign.com/showcase/vocalista-vocal-training
- Bloom Vocal review (competitor-authored): https://www.bloomvocal.site/en/blog/vocalista-review-2026

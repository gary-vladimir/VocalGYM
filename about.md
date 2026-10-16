## about this project

in simple words> "vocal gym" is a local app that uses the connected microphone in this machine or any microphone available to listen to a user and provide vocal exercises for singing. it's a daily practice app, enter the app, go straight into exercises every day, the app listens to you and provides visual feedback to make sure you are in tune. the objective is for the user to improve singing through exercises, after using the webapp for a while the user pitch improves significantly.

This project should work locally, no deployment, no users, no complexity, just plain local app. The application combines microphone audio acquisition, fundamental-frequency estimation, digital audio playback, musical sequence synchronization, graphical pitch visualization. The system's central capability is to compare a user's live vocal performance against predetermined musical pitch targets and provide immediate visual feedback and post-exercise performance summaries.

The application assesses the user's singing range by capturing sustained vocalizations through the device microphone, estimating their fundamental frequencies, and determining a suitable lower and upper pitch boundary.

The resulting range is used to transpose and personalize training exercises. A manual adjustment mechanism should be available when automatic detection is unreliable.

A content management subsystem organizes vocal exercises according to educational purpose, difficulty, musical structure, duration, and required vocal range.

Each exercise contains instructions, reference sounds, an ordered musical note sequence, note durations, playback timing, and assessment rules.

The audio-processing subsystem continuously acquires microphone input and estimates the fundamental frequency of the incoming signal.

Each valid observation consists of a timestamp, detected frequency, voiced/unvoiced classification, and confidence estimate.

The detected frequency is converted into a musical pitch representation and compared with the exercise's target note.

This all should work LIVE with practically no noticible latency.

Interactive Exercise Player

The exercise player synchronizes three independent streams:

The reference musical sequence and its audio playback.

The user's analyzed vocal input.

An animated visualization of target notes and detected vocal pitch.

A continuous pitch trace represents the singer's performance relative to the expected note sequence, revealing whether the user is singing sharp, flat, or approximately in tune.

Performance Assessment

After completing an exercise, the system evaluates performance using selected acoustic and temporal measurements.

Possible assessment dimensions include pitch accuracy, correct-note duration, note-transition timing, sustained-note stability, and valid vocal-input coverage.

Additional breathiness and resonance analysis may be incorporated on devices for which validated analysis capabilities are available.

Personalization and Recommendations

The recommendation subsystem selects exercises according to the user's goals, experience, measured range, past performance, and recent practice activity.

Recommended content should respect the user's comfortable range and encourage consistent practice rather than automatically pushing vocal extremes.

The audio engine must distinguish legitimate vocal input from silence, ambient noise, transient sounds, and reference-audio leakage.

Live pitch analysis should be performed locally wherever feasible to minimize latency and avoid unnecessary transmission of microphone samples.

With a reference tuning of A4 = 440 Hz, fundamental frequency can be converted into continuous MIDI pitch using:

midiPitch = 69 + 12 × log2(frequencyHz / 440)

Pitch accuracy can be measured in cents:

pitchError = 1200 × log2(detectedFrequency / targetFrequency)

Negative pitch error represents a flat note; positive pitch error represents a sharp note.

## the most important requirement

The most important thing over all things is to properly research actual voice singing exercises before implementing them into the app. This is important because even if the app voice processing works great, that won't amount to anything if we don't have proper exercises. Make sure you integrate actual exercises such as humming at a given pitch for given intervals, singing notes out loud in scales, sining tones that are in intervals, etc etc. the app should help the user expand their vocal range.

## Rules to follow

1. regular git commits are prefered, multiple git add and git commit -m commands should be regularly executed after completing each sub task. short commit messages, no co-author information.
2. running code on this machine is prohibited, if you want to run and test code you should use the .devcontainers using the available docker tool. every code should be run inside a .devcontainer, you can get yourself inside the devcontainer if necessary. feel free to create a new .devcontainer.
3. avoiding unnecessary complexity is a key factor, we want a minimalistic UI design that leans towards practicality. UX is much more important.
4. if at any point you have questions on the app functionality you can take great inspiration from the popular app "vocalista"
5. feel free to access the microphone C01 studio condencer with the UMC202HD behringer device currently connected to this machine.
6. given the nature of this web app, for testing purposes you are going to need an actual human to sing into the mic and get visual feedback on the web app to see if it's working or not, because of this feel free to ask me (the human) to perform testing tasks and to give feedback, just be very clear and easy to understand.
7. use the claude design integration to make beautiful UI. .svg animations and animated elements are desired.

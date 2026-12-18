import { render } from 'preact';
// Fonts are bundled with the app: nothing is fetched from the network.
import '@fontsource-variable/fraunces/full.css';
import '@fontsource-variable/instrument-sans/wght.css';
import './styles.css';
import { App } from './app';
import { engine } from './audio/engine';

// Any click unlocks audio (browsers suspend it until the user interacts).
document.addEventListener('pointerdown', () => engine.resume());
document.addEventListener('keydown', () => engine.resume());
if (import.meta.env.DEV) (window as unknown as { engine: typeof engine }).engine = engine;

render(<App />, document.getElementById('app')!);

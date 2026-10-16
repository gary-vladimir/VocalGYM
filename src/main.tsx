import { render } from 'preact';
import { App } from './app';
import { engine } from './audio/engine';
import './styles.css';

// Any click unlocks audio (browsers suspend it until the user interacts).
document.addEventListener('pointerdown', () => engine.resume());
if (import.meta.env.DEV) (window as unknown as { engine: typeof engine }).engine = engine;

render(<App />, document.getElementById('app')!);

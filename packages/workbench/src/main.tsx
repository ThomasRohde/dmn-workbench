import { restorePanes } from './components/Sash';
import { render } from 'preact';
import './styles.css';
import { App } from './components/App';
import { init, getState, buildSnapshot } from './store';

restorePanes();
render(<App />, document.getElementById('app')!);
init();

// for the smoke test and for debugging in the console
(window as any).__workbench = { getState, buildSnapshot };

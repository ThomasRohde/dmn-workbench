import { restorePanes } from './components/Sash';
import { render } from 'preact';
import './styles.css';
import { App } from './components/App';
import { setThemeChoice, startTheme } from './theme';
import { setFormatLocale, useSystemFormats } from '@dmn-workbench/wizard';
import { init, getState, setState, buildSnapshot } from './store';

restorePanes();
// numbers and dates for people as the system of the user writes them (FEEL text stays exact)
useSystemFormats();
startTheme();
render(<App />, document.getElementById('app')!);
init();

// for the smoke test and for debugging in the console
// `setFormats('da-DK')` shows numbers and dates as another language writes them, `setFormats('neutral')` in the fixed format
(window as any).__workbench = { getState, buildSnapshot, setFormats: (locale: string) => { setFormatLocale(locale); setState({}); }, setTheme: setThemeChoice };

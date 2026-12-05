// The dialog "Connect an assistant": the address and the token of the MCP server, and the settings for a program.
const bridge = window.desktop;
const $ = id => document.getElementById(id);
let info = null;
let chosen = 0;
let timer = 0;
const code = window.codeView($('config'), 'The settings text for your assistant');
// for the test of the app: the text that the code view shows
window.configText = () => code.text();

function said(text) {
  $('copied').textContent = text;
  clearTimeout(timer);
  timer = setTimeout(() => { $('copied').textContent = ''; }, 2500);
}
// the icon of the button is a check mark for a moment, so that the user sees that it worked
const copy = (button, text, what) => bridge.call('connect:copy', text).then(() => {
  said(what + ' copied.');
  button.classList.add('done');
  setTimeout(() => button.classList.remove('done'), 1600);
});

function drawConfig() {
  const config = info.configs[chosen];
  [...$('tabs').children].forEach((tab, i) => { tab.setAttribute('aria-selected', String(i === chosen)); tab.tabIndex = i === chosen ? 0 : -1; });
  $('where').textContent = config.where;
  code.set(config.text);
}

async function draw() {
  info = await bridge.call('connect:info');
  const ok = !!info.url;
  $('status').classList.toggle('bad', !ok);
  $('status-text').textContent = ok
    ? (info.folder ? 'Ready. An assistant can connect and work on the open folder.' : 'Ready. Open a folder, so that an assistant has a model to work on.')
    : 'The connection for assistants did not start. ' + (info.problem ?? '') + ' Close DMN Workbench and start it again.';
  $('details').hidden = !ok;
  if (!ok) return;
  $('url').value = info.url;
  $('token').value = info.token;
  $('require-token').checked = info.tokenRequired;
  $('require-note').textContent = info.tokenRequired
    ? 'Switch this off for a program that cannot send a token. Then each program on this computer can connect.'
    : 'The token is switched off. Each program that runs on this computer can connect to the address. A web page and another computer cannot.';
  if (chosen >= info.configs.length) chosen = 0;
  $('tabs').replaceChildren(...info.configs.map((config, i) => {
    const tab = Object.assign(document.createElement('button'), { textContent: config.title });
    tab.setAttribute('role', 'tab');
    tab.setAttribute('aria-controls', 'panel');
    tab.addEventListener('click', () => { chosen = i; drawConfig(); });
    return tab;
  }));
  drawConfig();
}

$('tabs').addEventListener('keydown', event => {
  if (event.key !== 'ArrowRight' && event.key !== 'ArrowLeft') return;
  chosen = (chosen + (event.key === 'ArrowRight' ? 1 : info.configs.length - 1)) % info.configs.length;
  drawConfig();
  $('tabs').children[chosen].focus();
});
$('copy-config').addEventListener('click', event => copy(event.currentTarget, info.configs[chosen].text, 'Settings'));
$('copy-url').addEventListener('click', event => copy(event.currentTarget, info.url, 'Address'));
$('copy-token').addEventListener('click', event => copy(event.currentTarget, info.token, 'Token'));
$('show-token').addEventListener('click', () => {
  const show = $('token').type === 'password';
  $('token').type = show ? 'text' : 'password';
  $('show-token').textContent = show ? 'Hide' : 'Show';
  $('show-token').setAttribute('aria-pressed', String(show));
});
$('new-token').addEventListener('click', () => bridge.call('connect:new-token'));
$('require-token').addEventListener('change', event => bridge.call('connect:require-token', event.target.checked));
$('close').addEventListener('click', () => bridge.call('connect:close'));
document.addEventListener('keydown', event => { if (event.key === 'Escape') bridge.call('connect:close'); });
bridge.onChange(draw);
draw();

// The bar at the top of the main window: the menus of the app, in the look of the app.
// The page is in a small view at the top left of the window. While a menu is open, the view is larger: the page
// asks the main program for the room that the menu needs, and gives it back when the menu closes.
const bridge = window.desktop;
const el = (tag, props = {}, ...children) => { const node = Object.assign(document.createElement(tag), props); node.append(...children); return node; };
const bar = document.getElementById('bar');
const menusPlace = document.getElementById('menus');
const drop = document.getElementById('drop');
const BAR_HEIGHT = 36;
/** Room around an open menu, for its shadow. */
const SHADOW = 20;

let menus = [];
/** The index of the open menu, or -1. */
let openIndex = -1;
/** Each change of the open menu has a number: an answer of the main program that comes late is not used. */
let turn = 0;

const buttons = () => [...menusPlace.querySelectorAll('button')];
const entries = () => [...drop.querySelectorAll('button:not(:disabled)')];
const barWidth = () => Math.ceil(bar.getBoundingClientRect().width);

async function close(leave = false) {
  turn++;
  if (openIndex >= 0) {
    openIndex = -1;
    drop.hidden = true;
    for (const button of buttons()) button.setAttribute('aria-expanded', 'false');
  }
  await bridge.call('bar:size', { width: barWidth(), height: BAR_HEIGHT });
  if (leave) await bridge.call('bar:leave');
}

async function openMenu(index, focus = 'none') {
  const menu = menus[index];
  if (!menu) return;
  const mine = ++turn;
  openIndex = index;
  const all = buttons();
  all.forEach((button, i) => button.setAttribute('aria-expanded', String(i === index)));
  drop.replaceChildren(...menu.items.map(item => {
    if (item.kind === 'separator') return el('hr');
    if (item.kind === 'heading') return el('div', { className: 'heading', textContent: item.label });
    const button = el('button', { type: 'button', disabled: !item.enabled, title: item.label }, ...(item.checked !== undefined ? [el('span', { className: 'mark', textContent: item.checked ? '\u2713' : '' })] : []), el('span', { className: /^([A-Za-z]:)?[\\/]/.test(item.label) ? 'label path' : 'label', textContent: item.label }), ...(item.keys ? [el('span', { className: 'keys', textContent: item.keys })] : []));
    button.setAttribute('role', item.checked === undefined ? 'menuitem' : item.box ? 'menuitemcheckbox' : 'menuitemradio');
    if (item.checked !== undefined) button.setAttribute('aria-checked', String(item.checked));
    button.dataset.id = item.id;
    return button;
  }));
  drop.setAttribute('aria-label', menu.label);
  // measure the menu before it shows, ask for the room, and then place it in the room that the window gave
  drop.style.visibility = 'hidden';
  drop.style.left = '0px';
  drop.style.maxHeight = 'none';
  drop.hidden = false;
  const size = drop.getBoundingClientRect();
  const left = Math.floor(all[index].getBoundingClientRect().left);
  const room = await bridge.call('bar:size', { width: Math.max(barWidth(), left + size.width + SHADOW), height: BAR_HEIGHT + size.height + SHADOW });
  if (mine !== turn) return;
  drop.style.left = Math.max(0, Math.min(left, (room?.width ?? left + size.width) - size.width - 4)) + 'px';
  // From here the style sheet limits the height to the room of the view. So in a small window, also one that
  // gets small while the menu is open, the menu scrolls and no entry is lost.
  drop.style.maxHeight = '';
  drop.style.visibility = '';
  if (focus === 'first') entries()[0]?.focus(); else if (focus === 'button') all[index].focus();
}

function draw(info) {
  menus = info.menus;
  document.getElementById('folder').textContent = info.folder ?? '';
  document.getElementById('folder').title = info.folder ?? '';
  menusPlace.replaceChildren(...menus.map((menu, index) => {
    const button = el('button', { type: 'button', textContent: menu.label });
    button.setAttribute('role', 'menuitem');
    button.setAttribute('aria-haspopup', 'menu');
    button.setAttribute('aria-expanded', 'false');
    button.addEventListener('click', () => { if (openIndex === index) void close(); else void openMenu(index, 'first'); });
    // with a menu open, the pointer on another name opens that menu
    button.addEventListener('pointerenter', () => { if (openIndex >= 0 && openIndex !== index) void openMenu(index); });
    return button;
  }));
}

async function load() {
  const info = await bridge.call('bar:info');
  const was = openIndex;
  draw(info);
  // the menus changed under an open menu (a folder was opened): show the new entries
  if (was >= 0 && menus[was]) await openMenu(was); else await close();
}

drop.addEventListener('click', event => {
  const button = event.target.closest?.('button[data-id]');
  if (!button || button.disabled) return;
  const id = button.dataset.id;
  void close().then(() => bridge.call('bar:run', id));
});

document.addEventListener('keydown', event => {
  const all = buttons();
  const at = openIndex >= 0 ? openIndex : all.indexOf(document.activeElement);
  const step = (list, from, by) => list[(from + by + list.length) % list.length];
  if (event.key === 'Escape' || event.key === 'F10' || event.key === 'Alt') { event.preventDefault(); void close(true); return; }
  if (event.key === 'ArrowRight' || event.key === 'ArrowLeft') {
    event.preventDefault();
    const next = (Math.max(at, 0) + (event.key === 'ArrowRight' ? 1 : -1) + all.length) % all.length;
    if (openIndex >= 0) void openMenu(next, 'first'); else all[next]?.focus();
    return;
  }
  if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
    event.preventDefault();
    if (openIndex < 0) { if (at >= 0) void openMenu(at, 'first'); return; }
    const list = entries();
    const here = list.indexOf(document.activeElement);
    step(list, here < 0 ? (event.key === 'ArrowDown' ? -1 : 0) : here, event.key === 'ArrowDown' ? 1 : -1)?.focus();
    return;
  }
  if (event.key === 'Home' || event.key === 'End') { if (openIndex >= 0) { event.preventDefault(); entries().at(event.key === 'Home' ? 0 : -1)?.focus(); } return; }
  if (event.key === 'Tab') { event.preventDefault(); void close(true); return; }
  // the letter of a menu: Alt+F, or F alone while the bar has the keys and no menu is open
  if (event.key.length === 1 && (event.altKey || openIndex < 0) && !event.ctrlKey) {
    const index = menus.findIndex(menu => menu.key === event.key.toLowerCase());
    if (index >= 0) { event.preventDefault(); void openMenu(index, 'first'); }
  }
});

// a click in the window outside the bar, or another program: the menu closes
window.addEventListener('blur', () => { if (openIndex >= 0) void close(); });
// a click in the room of the view that is not the menu
document.addEventListener('pointerdown', event => { if (openIndex >= 0 && !event.target.closest?.('.drop, .bar-menus')) void close(true); });

bridge.onChange(() => { void load(); });
bridge.onMenu(index => { void openMenu(index, 'first'); });
// the bar is as wide as its content: tell the main program when that changes (the name of the folder)
new ResizeObserver(() => { if (openIndex < 0) void bridge.call('bar:size', { width: barWidth(), height: BAR_HEIGHT }); }).observe(bar);
void load();

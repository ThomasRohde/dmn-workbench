// The start page: open a folder, or one of the folders that were open before.
const bridge = window.desktop;
const el = (tag, props = {}, ...children) => { const node = Object.assign(document.createElement(tag), props); node.append(...children); return node; };

async function draw() {
  const info = await bridge.call('start:info');
  document.getElementById('version').textContent = 'Version ' + info.version;
  const place = document.getElementById('recent');
  if (!info.recent.length) {
    place.replaceChildren(el('p', { className: 'empty', textContent: 'No folders yet. A folder that you open shows here the next time.' }));
    return;
  }
  place.replaceChildren(el('ul', { className: 'recent' }, ...info.recent.map(folder => {
    const open = el('button', { className: 'open', title: folder.path }, el('span', { className: 'name', textContent: folder.name }), el('span', { className: 'path', textContent: folder.path }));
    open.addEventListener('click', () => bridge.call('start:recent', folder.path));
    const forget = el('button', { className: 'forget', textContent: '×', title: 'Remove from the list' });
    forget.setAttribute('aria-label', 'Remove ' + folder.name + ' from the list');
    forget.addEventListener('click', () => bridge.call('start:forget', folder.path));
    return el('li', {}, open, forget);
  })));
}

document.getElementById('open').addEventListener('click', () => bridge.call('start:open'));
document.getElementById('connect').addEventListener('click', () => bridge.call('connect:show'));
bridge.onChange(draw);
draw();

const $ = id => document.getElementById(id);
const show = (id, value) => { $(id).textContent = typeof value === 'string' ? value : JSON.stringify(value, null, 2); };

async function api(path, body) {
  const response = await fetch(path, body === undefined ? {} : {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
  });
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || 'HTTP ' + response.status);
  return data;
}
const report = payload => api('api/report', payload).catch(() => {});

// ---- 1. Panel size -------------------------------------------------------
const seen = new Set();
function measure() {
  const size = { width: window.innerWidth, height: window.innerHeight, pixelRatio: window.devicePixelRatio };
  $('size').textContent = size.width + ' × ' + size.height;
  const key = size.width + 'x' + size.height;
  if (!size.width || !size.height || seen.has(key)) return; // 0 × 0 means the panel is hidden
  seen.add(key);
  const row = $('sizes').tBodies[0].insertRow();
  for (const value of [size.width, size.height, size.pixelRatio]) row.insertCell().textContent = value;
  report({ size });
}
let timer;
window.addEventListener('resize', () => { $('size').textContent = window.innerWidth + ' × ' + window.innerHeight; clearTimeout(timer); timer = setTimeout(measure, 400); });
measure();

async function environment() {
  let framed = null;
  try { framed = window.top !== window; } catch { framed = 'yes (cross-origin parent)'; }
  const env = {
    userAgent: navigator.userAgent,
    framed,
    screen: screen.width + 'x' + screen.height,
    colorScheme: matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light',
    location: location.origin,
    info: await api('api/info').catch(error => ({ error: error.message })),
  };
  show('env', env);
  report({ section: 'environment', data: env });
}

// ---- 2. File access ------------------------------------------------------
async function fileTest() {
  const out = {};
  try {
    out.list = (await api('api/files')).files;
    const dmn = await api('api/file?path=' + encodeURIComponent('probe-samples/loan.dmn'));
    out.readDmn = { ok: dmn.content.includes('<definitions'), bytes: dmn.content.length };
    const yaml = await api('api/file?path=' + encodeURIComponent('probe-samples/loan.tests.yaml'));
    out.readYaml = { ok: yaml.content.includes('cases:'), bytes: yaml.content.length };

    const stamp = new Date().toISOString();
    const newDmn = dmn.content.replace('</definitions>', '  <!-- written by canvas probe ' + stamp + ' -->\n</definitions>');
    const wroteDmn = await api('api/file', { path: 'probe-output/written-by-canvas.dmn', content: newDmn });
    out.writeDmn = { ok: wroteDmn.readBack === newDmn, bytes: wroteDmn.bytes };
    const newYaml = yaml.content + '# written by canvas probe ' + stamp + '\n';
    const wroteYaml = await api('api/file', { path: 'probe-output/written-by-canvas.yaml', content: newYaml });
    out.writeYaml = { ok: wroteYaml.readBack === newYaml, bytes: wroteYaml.bytes };

    try { await api('api/file?path=' + encodeURIComponent('../outside.dmn')); out.outsideWorkspaceBlocked = false; }
    catch { out.outsideWorkspaceBlocked = true; }
    out.ok = out.readDmn.ok && out.readYaml.ok && out.writeDmn.ok && out.writeYaml.ok;
  } catch (error) { out.ok = false; out.error = error.message; }
  show('files', out);
  report({ section: 'fileAccess', data: out });
}
$('run-files').addEventListener('click', fileTest);

// ---- 3. Bundled library --------------------------------------------------
async function libraryTest() {
  const out = {};
  const sample = 'if Income >= 30000 and Applicant.age in [18..70] then "approved" else "declined"';
  try {
    const started = performance.now();
    const lib = await import('./vendor/feel-editor.bundle.js');
    out.loadMs = Math.round(performance.now() - started);
    out.parse = lib.parseFeel(sample);
    out.parseBroken = lib.parseFeel('if then +');
    const view = lib.mountEditor($('editor'), sample);
    out.editorMounted = !!view.dom.isConnected;
    out.highlightedSpans = view.dom.querySelectorAll('.cm-line span').length;
    out.ok = out.parse.errors === 0 && out.parseBroken.errors > 0 && out.editorMounted && out.highlightedSpans > 0;
  } catch (error) { out.ok = false; out.error = String(error); }
  show('library', out);
  report({ section: 'bundledLibrary', data: out });
}

// ---- 4. Browser features -------------------------------------------------
function timeout(promise, ms, label) {
  return Promise.race([promise, new Promise((_, fail) => setTimeout(() => fail(new Error(label + ' timed out')), ms))]);
}
async function featureTest() {
  const out = {};
  const attempt = async (name, fn) => { try { out[name] = await fn(); } catch (error) { out[name] = 'FAILED: ' + error.message; } };
  await attempt('localStorage', () => { localStorage.setItem('probe', '1'); return localStorage.getItem('probe') === '1'; });
  await attempt('indexedDB', () => typeof indexedDB === 'object');
  await attempt('webWorker', () => timeout(new Promise((done, fail) => {
    const worker = new Worker(URL.createObjectURL(new Blob(['postMessage(6*7)'], { type: 'text/javascript' })));
    worker.onmessage = event => done(event.data === 42);
    worker.onerror = () => fail(new Error('worker error'));
  }), 3000, 'worker'));
  await attempt('svg', () => !!document.createElementNS('http://www.w3.org/2000/svg', 'svg').createSVGPoint);
  await attempt('canvas2d', () => !!document.createElement('canvas').getContext('2d'));
  await attempt('pointerEvents', () => 'PointerEvent' in window);
  await attempt('resizeObserver', () => 'ResizeObserver' in window);
  await attempt('clipboardApi', () => !!navigator.clipboard);
  await attempt('externalFetch', async () => (await timeout(fetch('https://cdn.jsdelivr.net/npm/lezer-feel/package.json'), 5000, 'fetch')).status);
  await attempt('externalFont', async () => {
    const face = new FontFace('ProbeInter', 'url(https://cdn.jsdelivr.net/npm/@fontsource/inter/files/inter-latin-400-normal.woff2)');
    await timeout(face.load(), 5000, 'font');
    return true;
  });
  show('features', out);
  report({ section: 'browserFeatures', data: out });
}

environment();
fileTest();
libraryTest();
featureTest();

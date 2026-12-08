/**
 * Picture files of a sidecar: the logo (`look.logo`), the picture block and an icon that is a file. The names,
 * the check of the sidecar, the read of the files (in the folder, the size, the content) and the compiler.
 * How the pictures look is tested in the browser test.
 */
import { mkdirSync, mkdtempSync, readFileSync, symlinkSync, utimesSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { parse, stringify } from 'yaml';
import { describe, expect, it } from 'vitest';
import { compileWizard } from '../src/compile';
import { readImageFiles, readWizardImages } from '../src/image-files';
import { MAX_IMAGE_BYTES, cleanImages, imageNameProblem, imagesOf, isImageFile, logoOf, sniffImage } from '../src/images';
import { textBlockOf } from '../src/blocks';
import { validateWizard } from '../src/sidecar';
import { LOAN_DMN, LOAN_YAML, REPORT_DMN, REPORT_YAML, api } from './helpers';

const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==', 'base64');
const SVG = Buffer.from('<?xml version="1.0"?>\n<!-- a test -->\n<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16"><circle cx="8" cy="8" r="6" fill="#0077A4"/></svg>');
const issues = (r: { problems: { severity: string; path: string; message: string }[] }) => r.problems.map((p) => `${p.severity} ${p.path}: ${p.message}`);
const form = (change: (d: Record<string, any>) => void) => {
  const data = parse(LOAN_YAML);
  change(data);
  return issues(validateWizard({ sidecarText: stringify(data), xml: LOAN_DMN, fileName: 'loan-pre-approval.dmn' }, api));
};
const guided = (change: (d: Record<string, any>) => void) => {
  const data = parse(REPORT_YAML);
  change(data);
  return issues(validateWizard({ sidecarText: stringify(data), xml: REPORT_DMN, fileName: 'example-report-delivery.dmn' }, api));
};
/** A folder with the loan model and a sidecar that names a logo, a picture and an icon file. */
const loanFolder = (change: (d: Record<string, any>) => void = () => {}) => {
  const dir = mkdtempSync(join(tmpdir(), 'wizard-images-'));
  writeFileSync(join(dir, 'loan-pre-approval.dmn'), LOAN_DMN);
  const data = parse(LOAN_YAML);
  data.look = { logo: { file: 'logo.svg', alt: 'Example Bank' } };
  data.steps[0].blocks = [{ picture: 'images/flow.png', alt: 'The loan process in four steps', caption: 'How we decide' }];
  data.steps[1].fields.employment.choices.Student = { label: 'Student', icon: 'icons/student.svg' };
  change(data);
  writeFileSync(join(dir, 'loan-pre-approval.wizard.yaml'), stringify(data));
  writeFileSync(join(dir, 'logo.svg'), SVG);
  mkdirSync(join(dir, 'images'));
  writeFileSync(join(dir, 'images', 'flow.png'), PNG);
  mkdirSync(join(dir, 'icons'));
  writeFileSync(join(dir, 'icons', 'student.svg'), SVG);
  return { dir, sidecarPath: join(dir, 'loan-pre-approval.wizard.yaml') };
};

describe('the names of picture files', () => {
  it('a picture file has a picture extension; a built-in icon name is not a file', () => {
    expect(isImageFile('logo.svg')).toBe(true);
    expect(isImageFile('images/Logo.PNG')).toBe(true);
    expect(isImageFile('photo.jpeg')).toBe(true);
    expect(isImageFile('globe')).toBe(false);
    expect(isImageFile('logo.bmp')).toBe(false);
    expect(isImageFile(4)).toBe(false);
  });

  it('a name is a path from the folder of the sidecar, without a drive, an address or ".."', () => {
    expect(imageNameProblem('logo.svg')).toBeNull();
    expect(imageNameProblem('images/logo.png')).toBeNull();
    expect(imageNameProblem('logo.bmp')).toBe('"logo.bmp" is not a picture file. Use a .png, .svg, .jpg, .webp or .gif file next to the sidecar.');
    for (const bad of ['C:/logo.png', 'https://example.org/logo.png', 'data:image/png.png', '/logo.png', 'images\\logo.png']) {
      expect(imageNameProblem(bad), bad).toMatch(/must be a file next to the sidecar, for example logo\.svg or images\/logo\.svg: no drive, no address and no "\\"\.$/);
    }
    for (const bad of ['../logo.png', 'images/../../logo.png', './logo.png', 'images//logo.png']) {
      expect(imageNameProblem(bad), bad).toMatch(/must be a file next to the sidecar or in a folder below it: no "\.\.", "\." or "\/\/"\.$/);
    }
  });

  it('imagesOf finds the logo, the pictures and the icon files, each name once', () => {
    const refs = imagesOf({
      look: { logo: { file: 'logo.svg' } },
      steps: [{ blocks: [{ picture: 'a.png' }, { note: 'x' }], fields: { kind: { choices: { A: { icon: 'icons/a.svg' }, B: { icon: 'globe' }, C: 'C' } } } }],
      questions: { q: { blocks: [{ picture: 'a.png' }], choices: { x: { icon: 'x.webp' } }, extraChoices: { y: { icon: 'y.gif' } } } },
    });
    expect(refs).toEqual([
      { path: 'look.logo.file', file: 'logo.svg' },
      { path: 'steps[0].blocks[0].picture', file: 'a.png' },
      { path: 'steps[0].fields.kind.choices.A.icon', file: 'icons/a.svg' },
      { path: 'questions.q.choices.x.icon', file: 'x.webp' },
      { path: 'questions.q.extraChoices.y.icon', file: 'y.gif' },
    ]);
    expect(imagesOf({ look: { logo: 'logo.png' } })).toEqual([{ path: 'look.logo', file: 'logo.png' }]);
    expect(imagesOf(null)).toEqual([]);
    expect(logoOf({ logo: { file: ' logo.svg ', alt: 'Bank' } })).toEqual({ file: 'logo.svg', alt: 'Bank' });
    expect(logoOf({ logo: 'logo.svg' })).toEqual({ file: 'logo.svg', alt: '' });
    expect(logoOf({})).toBeNull();
  });

  it('a picture block keeps its file, its alt text and its caption', () => {
    expect(textBlockOf({ picture: ' flow.png ', alt: 'The flow', caption: 'Step by step' })).toEqual({ kind: 'picture', file: 'flow.png', alt: 'The flow', caption: 'Step by step' });
  });

  it('the first bytes must fit the extension', () => {
    expect(sniffImage(PNG, 'a.png')).toBe('image/png');
    expect(sniffImage(PNG, 'a.jpg')).toBeNull();
    expect(sniffImage(SVG, 'a.svg')).toBe('image/svg+xml');
    expect(sniffImage(Buffer.from('<html><svg></svg></html>'), 'a.svg')).toBeNull();
    expect(sniffImage(Buffer.from([0xff, 0xd8, 0xff, 0xe0]), 'a.jpeg')).toBe('image/jpeg');
    expect(sniffImage(Buffer.from('GIF89a'), 'a.gif')).toBe('image/gif');
    expect(sniffImage(Buffer.from('RIFF\0\0\0\0WEBPVP8 '), 'a.webp')).toBe('image/webp');
  });

  it('the page takes only data addresses of pictures, by picture names', () => {
    const png = `data:image/png;base64,${PNG.toString('base64')}`;
    expect(cleanImages({ 'a.png': png, 'b.png': 'https://example.org/b.png', 'c.txt': png, 'd.svg': 'data:text/html;base64,PGI+' })).toEqual({ 'a.png': png });
    expect(cleanImages(null)).toEqual({});
  });
});

describe('the check of pictures in the sidecar', () => {
  it('look.logo is a picture file, or a map with file and alt', () => {
    expect(form((d) => (d.look = { logo: 'logo.svg' }))).toEqual([]);
    expect(form((d) => (d.look = { logo: { file: 'images/logo.png', alt: 'Example Bank' } }))).toEqual([]);
    expect(form((d) => (d.look = { logo: '../logo.svg' }))).toEqual(['error look.logo: "../logo.svg" must be a file next to the sidecar or in a folder below it: no "..", "." or "//".']);
    expect(form((d) => (d.look = { logo: { file: 'logo.txt', size: 2 } }))).toEqual([
      'error look.logo.file: "logo.txt" is not a picture file. Use a .png, .svg, .jpg, .webp or .gif file next to the sidecar.',
      'warning look.logo.size: "size" is not a known key here, so it is not used. Known keys: file, alt.',
    ]);
    expect(form((d) => (d.look = { logo: 4 }))).toEqual(['error look.logo: "logo" must be a picture file next to the sidecar, for example logo.svg, or a map with "file" and "alt", but it is the number 4.']);
  });

  it('a picture block needs a good file name and "alt"', () => {
    expect(form((d) => (d.steps[0].blocks = [{ picture: 'flow.png', alt: 'The flow', caption: 'How', showIf: 'true' }]))).toEqual([]);
    expect(guided((d) => (d.questions['personal-data'].blocks = [{ picture: 'flow.svg', alt: 'The flow', place: 'below' }]))).toEqual([]);
    expect(form((d) => (d.steps[0].blocks = [{ picture: 'flow.png' }]))).toEqual(['error steps[0].blocks[0].alt: A picture needs "alt": a short text that says what the picture shows, for people who cannot see it.']);
    expect(form((d) => (d.steps[0].blocks = [{ picture: 'https://example.org/flow.png', alt: ' ' }]))).toEqual([
      'error steps[0].blocks[0].picture: "https://example.org/flow.png" must be a file next to the sidecar, for example logo.svg or images/logo.svg: no drive, no address and no "\\".',
      'error steps[0].blocks[0].alt: "alt" is empty. Add a text.',
    ]);
  });

  it('an icon is a built-in icon or a picture file with a good name', () => {
    expect(form((d) => (d.steps[1].fields.employment.choices.Student = { label: 'Student', icon: 'icons/student.svg' }))).toEqual([]);
    expect(guided((d) => (d.questions['report-audience'].choices.internal = { label: 'Internal', icon: 'team.png' }))).toEqual([]);
    expect(form((d) => (d.steps[1].fields.employment.choices.Student = { label: 'Student', icon: '../student.svg' }))).toEqual([
      'error steps[1].fields.employment.choices.Student.icon: "../student.svg" must be a file next to the sidecar or in a folder below it: no "..", "." or "//".',
    ]);
  });
});

describe('the read of picture files', () => {
  it('reads the files next to the sidecar as data addresses', () => {
    const { dir, sidecarPath } = loanFolder();
    const r = readWizardImages(parse(readFileSync(sidecarPath, 'utf8')), { folder: dir });
    expect(r.problems).toEqual([]);
    expect(Object.keys(r.images)).toEqual(['logo.svg', 'images/flow.png', 'icons/student.svg']);
    expect(r.images['images/flow.png']).toBe(`data:image/png;base64,${PNG.toString('base64')}`);
    expect(r.images['logo.svg']).toMatch(/^data:image\/svg\+xml;base64,/);
    expect(r.read).toHaveLength(3);
  });

  it('a missing file, a link out of the folder, a large file and a wrong content give an error each', () => {
    const dir = mkdtempSync(join(tmpdir(), 'wizard-images-'));
    const outside = mkdtempSync(join(tmpdir(), 'wizard-outside-'));
    writeFileSync(join(outside, 'secret.png'), PNG);
    // Windows can refuse to make a link (no developer mode): then that case is not tested here
    let linked = true;
    try { symlinkSync(join(outside, 'secret.png'), join(dir, 'link.png')); } catch { linked = false; }
    writeFileSync(join(dir, 'big.png'), Buffer.concat([PNG, Buffer.alloc(MAX_IMAGE_BYTES)]));
    writeFileSync(join(dir, 'fake.png'), SVG);
    const refs = ['gone.png', 'link.png', 'big.png', 'fake.png'].filter((f) => linked || f !== 'link.png').map((file) => ({ path: file, file }));
    const r = readImageFiles(refs, { folder: dir });
    expect(r.images).toEqual({});
    expect(issues(r)).toEqual([
      'error gone.png: The picture file "gone.png" does not exist next to the sidecar.',
      ...(linked ? ['error link.png: The picture file "link.png" is a link to a place outside the folder of the sidecar. Copy the file into the folder.'] : []),
      'error big.png: The picture file "big.png" is 513 KB. A picture can be 512 KB at most: make it smaller.',
      'error fake.png: The content of "fake.png" is not PNG: it does not fit the extension. Save the file again as PNG, or give it the right extension.',
    ]);
  });

  it('a folder with the name of a picture gives a problem, and the other files are still read', () => {
    const dir = mkdtempSync(join(tmpdir(), 'wizard-images-'));
    mkdirSync(join(dir, 'logo.png'));
    writeFileSync(join(dir, 'ok.png'), PNG);
    const r = readImageFiles([{ path: 'look.logo', file: 'logo.png' }, { path: 'x', file: 'ok.png' }], { folder: dir });
    expect(Object.keys(r.images)).toEqual(['ok.png']);
    expect(issues(r)).toEqual(['error look.logo: "logo.png" is not a file next to the sidecar (it is a folder or another kind of entry).']);
  });

  it('all the pictures together can be 2 MB at most', () => {
    const dir = mkdtempSync(join(tmpdir(), 'wizard-images-'));
    const names = ['a.png', 'b.png', 'c.png', 'd.png', 'e.png'];
    for (const n of names) writeFileSync(join(dir, n), Buffer.concat([PNG, Buffer.alloc(MAX_IMAGE_BYTES - PNG.length - 10)]));
    const r = readImageFiles(names.map((file) => ({ path: file, file })), { folder: dir });
    expect(Object.keys(r.images)).toEqual(['a.png', 'b.png', 'c.png', 'd.png']);
    expect(issues(r)).toEqual(['error e.png: The pictures of this wizard are more than 2048 KB together. Make them smaller, or use fewer pictures.']);
  });

  it('given files win over the folder; without a folder a file cannot be read', () => {
    const png = `data:image/png;base64,${PNG.toString('base64')}`;
    const refs = [{ path: 'look.logo', file: 'logo.png' }, { path: 'x', file: 'x.svg' }, { path: 'y', file: 'y.svg' }, { path: 'z', file: 'z.png' }];
    const r = readImageFiles([...refs, { path: 'w', file: 'w.png' }], { given: { 'logo.png': png, 'x.svg': png, 'y.svg': SVG, 'w.png': 42 as never } });
    expect(r.images).toEqual({ 'logo.png': png, 'y.svg': `data:image/svg+xml;base64,${SVG.toString('base64')}` });
    expect(issues(r)).toEqual([
      'error x: The picture "x.svg" that was given is not a data address with the type image/svg+xml.',
      'error z: The picture "z.png" cannot be read: give the path of the sidecar file, so that the build can find the files next to it.',
      'error w: The picture "w.png" that was given must be bytes (Uint8Array) or a data address (text).',
    ]);
  });
});

describe('the compiler and pictures', () => {
  it('puts the pictures into the HTML file, and their change time counts for builtAt', async () => {
    const { dir, sidecarPath } = loanFolder();
    const late = new Date('2026-12-08T09:00:00Z');
    for (const f of ['loan-pre-approval.dmn', 'loan-pre-approval.wizard.yaml', 'logo.svg', 'icons/student.svg']) utimesSync(join(dir, f), new Date('2026-12-01T00:00:00Z'), new Date('2026-12-01T00:00:00Z'));
    utimesSync(join(dir, 'images', 'flow.png'), late, late);
    const r = await compileWizard({ sidecarPath });
    expect(issues(r)).toEqual([]);
    const data = JSON.parse(/<script type="application\/json" id="wizard-data">([\s\S]*?)<\/script>/.exec(r.html!)![1]);
    expect(Object.keys(data.images)).toEqual(['logo.svg', 'images/flow.png', 'icons/student.svg']);
    expect(data.images['images/flow.png']).toBe(`data:image/png;base64,${PNG.toString('base64')}`);
    expect(data.meta.builtAt).toBe('2026-12-08T09:00:00.000Z');
    // no picture: no key
    const plain = await compileWizard({ sidecarText: LOAN_YAML, dmnText: LOAN_DMN, builtAt: 'none' });
    expect(JSON.parse(/id="wizard-data">([\s\S]*?)<\/script>/.exec(plain.html!)![1]).images).toBeUndefined();
  }, 30_000);

  it('a missing picture stops the build with an error at its key', async () => {
    const { sidecarPath } = loanFolder((d) => (d.look.logo = 'missing.svg'));
    const r = await compileWizard({ sidecarPath, builtAt: 'none' });
    expect(r.ok).toBe(false);
    expect(r.html).toBeUndefined();
    expect(issues(r)).toEqual(['error look.logo: The picture file "missing.svg" does not exist next to the sidecar.']);
  }, 30_000);

  it('takes given pictures for a sidecar text without a file', async () => {
    const data = parse(LOAN_YAML);
    data.look = { logo: 'logo.png' };
    const png = `data:image/png;base64,${PNG.toString('base64')}`;
    const r = await compileWizard({ sidecarText: stringify(data), dmnText: LOAN_DMN, images: { 'logo.png': PNG }, builtAt: 'none' });
    expect(issues(r)).toEqual([]);
    expect(JSON.parse(/id="wizard-data">([\s\S]*?)<\/script>/.exec(r.html!)![1]).images).toEqual({ 'logo.png': png });
    const wrong = await compileWizard({ sidecarText: stringify(data), dmnText: LOAN_DMN, images: [] as never, builtAt: 'none' });
    expect(issues(wrong)).toEqual(['error images: "images" must be a map of picture files by name.']);
  }, 30_000);
});

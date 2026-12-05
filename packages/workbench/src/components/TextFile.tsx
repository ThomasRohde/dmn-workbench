/**
 * "Choose a file…" under a large text field: reads a text file of the user and gives its text to the field.
 * The file is read in the page. It is not sent to a server, and it is not kept.
 */
import { useRef, useState } from 'preact/hooks';

/** A policy text is small. A larger file is most likely the wrong file. */
export const TEXT_FILE_MAX = 1_000_000;

const NOT_TEXT = /\.(pdf|docx?|xlsx?|pptx?|odt|rtf|zip|png|jpe?g|gif)$/i;

/** The text of a file, or why it cannot be used. */
export function textOfFile(name: string, bytes: Uint8Array): { text: string } | { error: string } {
  if (bytes.length > TEXT_FILE_MAX) return { error: `“${name}” is larger than 1 MB. Choose a smaller file, or paste the part that you need.` };
  if (NOT_TEXT.test(name) || bytes.subarray(0, 8000).includes(0)) return { error: `“${name}” is not a text file. Save it as text (.txt) or Markdown (.md), or copy the text and paste it here.` };
  let text: string;
  try { text = new TextDecoder('utf-8', { fatal: true }).decode(bytes); } catch { text = new TextDecoder('windows-1252').decode(bytes); }
  if (text.charCodeAt(0) === 0xFEFF) text = text.slice(1);
  text = text.replace(/\r\n?/g, '\n').trim();
  if (!text) return { error: `“${name}” is empty.` };
  return { text };
}

export function TextFileButton({ onText }: { onText: (text: string) => void }) {
  const input = useRef<HTMLInputElement>(null);
  const [note, setNote] = useState<{ text: string; bad: boolean } | null>(null);
  const read = async (file: File | undefined) => {
    if (!file) return;
    const result = file.size > TEXT_FILE_MAX ? textOfFile(file.name, new Uint8Array(TEXT_FILE_MAX + 1)) : textOfFile(file.name, new Uint8Array(await file.arrayBuffer()));
    if ('error' in result) setNote({ text: result.error, bad: true });
    else { onText(result.text); setNote({ text: `The text of “${file.name}” is in the field. You can change it.`, bad: false }); }
    if (input.current) input.current.value = '';
  };
  return (
    <div class="text-file">
      <button type="button" class="link small" data-text-file onClick={() => input.current?.click()}>Choose a file…</button>
      <span class="muted small">A text file or a Markdown file (.txt, .md).</span>
      <input ref={input} type="file" hidden accept=".txt,.md,.markdown,.text,text/plain,text/markdown" onChange={e => read((e.target as HTMLInputElement).files?.[0])} />
      {note && <span class={`small text-file-note${note.bad ? ' bad-text' : ''}`} role="status">{note.text}</span>}
    </div>
  );
}

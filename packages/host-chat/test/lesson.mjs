import assert from 'node:assert/strict';

/** Each chat page must carry its own sample. The user can have an unrelated model open. */
export async function checkLesson(frame) {
  const snapshot = () => frame.evaluate(() => {
    const { filePath, rev, tests } = window.__workbench.getState();
    return { filePath, rev, tests: tests.cases.length };
  });
  const before = await snapshot();
  await frame.locator('[data-layout-menu]').click();
  await frame.locator('.layout-list [data-lesson]').click();
  const walk = frame.getByRole('dialog', { name: 'Five-minute lesson' });
  assert.match(await walk.innerText({ timeout: 5000 }), /Shipping · 25/);
  await walk.getByRole('button', { name: 'Close', exact: true }).click();
  assert.deepEqual(await snapshot(), before);
}

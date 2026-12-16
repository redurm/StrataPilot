'use strict';

/*
 * A message sent with a picture lost the picture on screen.
 *
 * `deliverPrompt()` sends a string over RPC and appends that same string to the transcript, because a
 * string is all it had. pi stores and echoes the whole message - text blocks plus image blocks - and the
 * `message_start` handler recognised the echo by its text, matched it against the append, and left the
 * node alone. The node was built from text only, so the `<img>` that `buildMessageNode()` knows how to
 * draw was never made: the session file held the image, the model saw it, and the transcript showed
 * nothing but the prose. Drag & drop plus a sentence hit this every time; image alone hit it too
 * (`collectMessage()` writes "Look at the attached image(s)." when there is no prose).
 *
 * The fix keeps the appended item's key with the pending text, and when the echo carries image blocks it
 * rebuilds the node from the echoed message. Two things are pinned here: the helper that does the swap,
 * and the two call sites that hand it the message. `app.js` and `transcript.js` are browser scripts, so
 * the function is pulled out of its file and run against a fake DOM, the way test/queue-label.test.js
 * does it.
 */

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const read = (f) => fs.readFileSync(path.join(__dirname, '..', 'renderer', f), 'utf8');
const transcriptSource = read('transcript.js');
const appSource = read('app.js');

/** Return the text of a top-level `function name(...) { ... }` in `source`. */
function functionSource(name, source) {
  const start = source.indexOf(`function ${name}(`);
  assert.notEqual(start, -1, `renderer/${name} is no longer defined`);
  const open = source.indexOf('{', start);
  let depth = 0;
  for (let i = open; i < source.length; i++) {
    if (source[i] === '{') depth++;
    else if (source[i] === '}' && --depth === 0) return source.slice(start, i + 1);
  }
  throw new Error(`${name}() has unbalanced braces`);
}

/** `replaceUserNode()` against a fake DOM: one node on screen, and a rebuild that says what it drew. */
function loadReplaceUserNode({ onScreen = true } = {}) {
  const body = functionSource('replaceUserNode', transcriptSource);
  let built = null;
  const factory = new Function('buildMessageNode', `${body}; return replaceUserNode;`);
  const replaceUserNode = factory((tab, item) => {
    built = item;
    return { kind: 'fresh-node' };
  });
  const old = onScreen
    ? { parentNode: { replaceChild(next, prev) { assert.equal(prev, old); this.swappedWith = next; } } }
    : { parentNode: null }; // windowed away, or another tab is showing
  const item = { key: 'k7', kind: 'message', message: { role: 'user', content: 'text only' } };
  const tab = { items: [item], nodes: new Map([['k7', old]]) };
  const echoed = { role: 'user', content: [{ type: 'text', text: 'text only' }, { type: 'image', data: 'AAA', mimeType: 'image/png' }] };
  replaceUserNode(tab, 'k7', echoed);
  return { tab, old, echoed, built: () => built };
}

test('the swapped node is built from the echoed message, and the stored item follows it', () => {
  const { tab, echoed, built } = loadReplaceUserNode();
  assert.equal(tab.items[0].message, echoed, 'the stored item must hold the echoed message, so a reopen draws it too');
  assert.equal(tab.nodes.get('k7').kind, 'fresh-node');
  assert.equal(built().message, echoed, 'buildMessageNode() is the only path that draws image blocks');
});

test('a node that is not on screen still gets its stored item updated', () => {
  const { tab, echoed } = loadReplaceUserNode({ onScreen: false });
  assert.equal(tab.items[0].message, echoed, 'the next renderAll() has to draw the picture');
});

test('an echo with no image blocks does not rebuild the node', () => {
  const { contentHasImages } = (() => {
    const body = functionSource('contentHasImages', appSource);
    const factory = new Function(`${body}; return contentHasImages;`);
    return { contentHasImages: factory() };
  })();
  assert.equal(contentHasImages([{ type: 'text', text: 'hi' }]), false);
  assert.equal(contentHasImages('hi'), false, 'pi can echo a bare string');
  assert.equal(contentHasImages([{ type: 'text', text: 'hi' }, { type: 'image', data: 'AAA' }]), true);
  assert.equal(contentHasImages(undefined), false);
});

test('the append records the item key, and the echo branch hands the echoed message to the builder', () => {
  const append = functionSource('appendUserMessage', appSource);
  assert.match(append, /pendingUserTexts\.push\(\{ text: item\.text, itemKey: key \}\)/, 'the pending text must carry the key it was appended under');
  assert.match(appSource, /const key = appendUserMessage\(tab, item\);/, 'sending must go through the append that records the key');

  const echo = appSource.match(/const at = tab\.pendingUserTexts\.findIndex\([\s\S]*?\n        \} else \{/);
  assert.ok(echo, 'the message_start user branch no longer matches the pending text by index - re-check it by hand');
  assert.match(echo[0], /findIndex\(\(entry\) => entry\.text === text\)/);
  assert.match(echo[0], /if \(contentHasImages\(message\.content\)\) \{\s*replaceUserNode\(tab, pending\.itemKey, message\);/);
  assert.match(echo[0], /tab\.items\.find/, 'a node that is off screen still needs its item updated');
  assert.ok(!/indexOf\(text\)/.test(echo[0]), 'a plain indexOf() cannot carry the key');
});

// AdminInsertImage unit tests (pure helpers, plus the caption input that wire() builds)
// Run with: node --test admin/tests/admin-insert-image.test.js
// Tests: shortcode building (via the real shared module, SR-4) and
// insertAtCursor (replicated here — it's local to admin-insert-image.js).

const test = require('node:test');
const assert = require('node:assert');
const AdminFigureShortcodes = require('../assets/js/admin-figure-shortcodes.js');
require('../assets/vendor/prosemirror/prosemirror.js');
require('../assets/js/admin-rich-text-table.js');
require('../assets/js/admin-rich-text-paste.js');
require('../assets/js/admin-rich-text-editor.js');
const { insertAtCursor, figureFromPickerResult } = require('../assets/js/admin-insert-image.js');

function buildShortcode(imagePath, caption) {
  return AdminFigureShortcodes.buildFigureShortcode({
    src: imagePath,
    caption: caption,
  });
}

// ── buildShortcode ─────────────────────────────────────────────────────────────

test('buildShortcode: with caption', function () {
  var result = buildShortcode('/uploads/2026/01/abc.jpg', 'A manuscript');
  assert.strictEqual(result, '[figure src="/uploads/2026/01/abc.jpg" caption="A manuscript"]');
});

test('buildShortcode: without caption', function () {
  var result = buildShortcode('/uploads/2026/01/abc.jpg', '');
  assert.strictEqual(result, '[figure src="/uploads/2026/01/abc.jpg"]');
});

test('buildShortcode: null caption', function () {
  var result = buildShortcode('/uploads/abc.png', null);
  assert.strictEqual(result, '[figure src="/uploads/abc.png"]');
});

test('buildShortcode: escapes double-quotes in caption', function () {
  var result = buildShortcode('/a.jpg', 'He said "hello"');
  assert.strictEqual(result, '[figure src="/a.jpg" caption="He said &quot;hello&quot;"]');
});

test('buildShortcode: empty imagePath', function () {
  var result = buildShortcode('', 'test');
  assert.strictEqual(result, '[figure src="" caption="test"]');
});

// ── insertAtCursor ─────────────────────────────────────────────────────────────

test('insertAtCursor: middle of text', function () {
  var result = insertAtCursor('Hello world', ' beautiful', 5, 5);
  assert.deepStrictEqual(result, {
    text: 'Hello beautiful world',
    cursorPos: 15,
  });
});

test('insertAtCursor: start of text', function () {
  var result = insertAtCursor('world', 'Hello ', 0, 0);
  assert.deepStrictEqual(result, {
    text: 'Hello world',
    cursorPos: 6,
  });
});

test('insertAtCursor: end of text', function () {
  var result = insertAtCursor('Hello', ' world', 5, 5);
  assert.deepStrictEqual(result, {
    text: 'Hello world',
    cursorPos: 11,
  });
});

test('insertAtCursor: replaces selection', function () {
  var result = insertAtCursor('Hello old world', 'brave new ', 6, 10);
  assert.deepStrictEqual(result, {
    text: 'Hello brave new world',
    cursorPos: 16,
  });
});

test('insertAtCursor: empty text', function () {
  var result = insertAtCursor('', 'hello', 0, 0);
  assert.deepStrictEqual(result, {
    text: 'hello',
    cursorPos: 5,
  });
});

test('insertAtCursor: empty insertion', function () {
  var result = insertAtCursor('hello', '', 2, 3);
  assert.deepStrictEqual(result, {
    text: 'helo',
    cursorPos: 2,
  });
});

// ── wire: spellcheck ─────────────────────────────────────────────────────────

test('wire: the caption input has spellcheck on', function () {
  function FakeElement(tag) {
    this.tag = tag;
    this.children = [];
    this.style = {};
    this.parentNode = null;
  }
  FakeElement.prototype.appendChild = function (c) {
    this.children.push(c);
    return c;
  };
  FakeElement.prototype.insertBefore = function (c) {
    this.children.push(c);
    return c;
  };
  FakeElement.prototype.setAttribute = function () {};
  FakeElement.prototype.addEventListener = function () {};

  var parent = new FakeElement('div');
  var button = new FakeElement('button');
  button.parentNode = parent;
  var textarea = new FakeElement('textarea');
  var savedDocument = global.document;
  global.document = {
    body: new FakeElement('body'),
    querySelector: function (selector) {
      return selector === '#btn' ? button : textarea;
    },
    createElement: function (tag) {
      return new FakeElement(tag);
    },
  };

  try {
    AdminInsertImage.wire('#btn', '#text');

    var prompt = parent.children[0];
    var captionInput = prompt.children.find(function (c) {
      return c.id === 'aimg-insert-caption';
    });
    assert.strictEqual(captionInput.spellcheck, true);
  } finally {
    global.document = savedDocument;
  }
});

// ── Figure-node insert ──────────────────────────────────────────────────────

test('figureFromPickerResult: picker result carries every contract field', function () {
  var figure = figureFromPickerResult({
    picture: {
      id: 9, image_path: '/uploads/x.jpg', width: 800, height: 600,
      alt: 'Registry alt', caption: null, credit: null,
    },
    caption: 'Chosen caption', alt: '', credit: 'Cr', align: 'right', size: '800x600',
  });
  assert.deepStrictEqual(figure, {
    type: 'figure', pictureId: 9, src: '/uploads/x.jpg',
    caption: 'Chosen caption', alt: '', credit: 'Cr',
    align: 'right', size: '800x600',
  });
});

test('figureFromPickerResult: a cancelled picker inserts nothing', function () {
  assert.strictEqual(figureFromPickerResult(null), null);
});

test('wireRichText: picker insert, cancel and failure are all visible outcomes', async function () {
  function FakeElement(tag) {
    this.tag = tag;
    this.children = [];
    this.style = {};
    this.parentNode = null;
    this.listeners = {};
    this.hidden = false;
  }
  FakeElement.prototype.appendChild = function (c) {
    c.parentNode = this;
    this.children.push(c);
    return c;
  };
  FakeElement.prototype.insertBefore = function (c) {
    c.parentNode = this;
    this.children.push(c);
    return c;
  };
  FakeElement.prototype.setAttribute = function () {};
  FakeElement.prototype.addEventListener = function (type, fn) {
    (this.listeners[type] ||= []).push(fn);
  };

  var parent = new FakeElement('div');
  var button = new FakeElement('button');
  button.parentNode = parent;
  var savedDocument = global.document;
  global.document = {
    body: new FakeElement('body'),
    querySelector: function () { return button; },
    createElement: function (tag) { return new FakeElement(tag); },
  };

  var inserted = [];
  var editor = {
    saveSelection: function () {},
    insertFigure: function (figure) { inserted.push(figure); return true; },
  };
  var outcomes = [
    { picture: { id: 9, image_path: '/uploads/x.jpg', width: 8, height: 6 }, alt: 'Alt' },
    null,
    new Error('picker exploded'),
  ];

  try {
    AdminInsertImage.wireRichText('#btn', editor, {
      pickPicture: async function () {
        var next = outcomes.shift();
        if (next instanceof Error) throw next;
        return next;
      },
    });
    var click = button.listeners.click[0];
    await click();
    assert.strictEqual(inserted.length, 1);
    assert.strictEqual(inserted[0].pictureId, 9);
    assert.strictEqual(inserted[0].src, '/uploads/x.jpg');
    assert.strictEqual(inserted[0].size, '8x6');

    await click(); // cancel: nothing more inserted, no error shown
    assert.strictEqual(inserted.length, 1);
    var status = parent.children.find(function (c) {
      return c.className === 'aimg-insert-status';
    });
    assert.strictEqual(status.hidden, true);

    await click(); // failure: visible error
    assert.strictEqual(inserted.length, 1);
    assert.strictEqual(status.hidden, false);
    assert.match(status.textContent, /picker exploded/);
  } finally {
    global.document = savedDocument;
  }
});

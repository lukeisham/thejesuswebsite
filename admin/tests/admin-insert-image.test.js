// AdminInsertImage tests: shortcode building (via the real shared module,
// SR-4), insertAtCursor, the placement step (copied vs explicitly blank),
// click wiring and busy/cancel feedback, and the missing-library error.
// Run with: node --test admin/tests/admin-insert-image.test.js
//
// An empty caption is written as caption="" (explicitly blank, wins over the
// registry); only a null caption is left out.

const test = require('node:test');
const assert = require('node:assert');
const AdminFigureShortcodes = require('../assets/js/admin-figure-shortcodes.js');
require('../assets/vendor/prosemirror/prosemirror.js');
require('../assets/js/admin-rich-text-table.js');
require('../assets/js/admin-rich-text-paste.js');
require('../assets/js/admin-rich-text-editor.js');
const {
  insertAtCursor,
  figureFromPickerResult,
  placementResult,
  placementProblem,
  shortcodeFromResult,
} = require('../assets/js/admin-insert-image.js');
const { makeDocument, collect, findByText, flush } = require('./helpers/fake-dom.js');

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

test('buildShortcode: empty caption is explicitly blank, not dropped', function () {
  var result = buildShortcode('/uploads/2026/01/abc.jpg', '');
  assert.strictEqual(result, '[figure src="/uploads/2026/01/abc.jpg" caption=""]');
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

// ── Placement: inherit vs explicitly blank ──────────────────────────────────

const REGISTRY_PICTURE = {
  id: 9, image_path: '/uploads/x.jpg', thumb_path: '/uploads/x_thumb.jpg',
  width: 800, height: 600,
  alt: 'Registry alt', caption: 'Registry caption', credit: 'Registry credit',
  is_decorative: false,
};

test('placementResult: cleared fields are blank (""), changed fields hold the new text', function () {
  var result = placementResult(REGISTRY_PICTURE, {
    caption: 'Registry caption', alt: '', credit: 'New credit', align: 'left',
  });
  assert.deepStrictEqual(result, {
    picture: REGISTRY_PICTURE,
    caption: 'Registry caption',
    alt: '',
    credit: 'New credit',
    align: 'left',
    size: '800x600',
  });
});

// The public page renders only what the figure itself holds, so a value left
// as prefilled must be copied into the figure or it never shows.
test('placementResult: values left as prefilled are copied into the figure', function () {
  var result = placementResult(REGISTRY_PICTURE, {
    caption: 'Registry caption', alt: 'Registry alt', credit: 'Registry credit',
  });
  assert.strictEqual(result.caption, 'Registry caption');
  assert.strictEqual(result.alt, 'Registry alt');
  assert.strictEqual(result.credit, 'Registry credit');
});

test('placementResult: a decorative picture resolves alt as explicitly blank', function () {
  var picture = Object.assign({}, REGISTRY_PICTURE, { is_decorative: true, alt: null });
  var result = placementResult(picture, { caption: '', alt: 'ignored', credit: '', align: 'centre' });
  assert.strictEqual(result.alt, '');
  assert.strictEqual(result.align, null);
});

test('placementProblem: alt is required unless decorative', function () {
  assert.match(placementProblem(REGISTRY_PICTURE, { alt: '  ' }), /Add alt text/);
  assert.strictEqual(placementProblem(REGISTRY_PICTURE, { alt: 'Alt' }), null);
  var decorative = Object.assign({}, REGISTRY_PICTURE, { is_decorative: true });
  assert.strictEqual(placementProblem(decorative, { alt: '' }), null);
});

test('shortcodeFromResult: fixed order, nulls omitted, blanks written', function () {
  var result = placementResult(REGISTRY_PICTURE, {
    caption: '', alt: 'Registry alt', credit: 'New credit', align: 'right',
  });
  assert.strictEqual(
    shortcodeFromResult(result),
    '[figure src="/uploads/x.jpg" caption="" alt="Registry alt" credit="New credit" align="right" size="800x600"]',
  );
  assert.strictEqual(shortcodeFromResult(null), null);
});

// ── wire: placement dialog, click wiring, busy/cancel ───────────────────────

function wireMarkdown(choosePicture) {
  var fakeDocument = makeDocument();
  var parent = fakeDocument.createElement('div');
  var button = fakeDocument.createElement('button');
  button.textContent = 'Insert Image';
  parent.appendChild(button);
  var textarea = fakeDocument.createElement('textarea');
  textarea.value = 'Before.';
  textarea.selectionStart = textarea.value.length;
  textarea.selectionEnd = textarea.value.length;
  parent.appendChild(textarea);
  fakeDocument.registerSelector('#btn', button);
  fakeDocument.registerSelector('#text', textarea);
  var savedDocument = global.document;
  global.document = fakeDocument;
  var wired = AdminInsertImage.wire('#btn', '#text', { choosePicture: choosePicture });
  return {
    document: fakeDocument, parent: parent, button: button, textarea: textarea,
    wired: wired,
    restore: function () { global.document = savedDocument; },
  };
}

test('wire: Insert click chooses, placement edits caption/alt/credit, shortcode lands at the cursor', async function () {
  var parts = wireMarkdown(async function () { return REGISTRY_PICTURE; });
  try {
    assert.strictEqual(parts.wired, true);
    var clickPromise = parts.button.fire('click');
    await flush();
    assert.strictEqual(parts.button.disabled, true, 'busy while choosing');
    assert.strictEqual(parts.button.textContent, 'Choosing picture…');

    var captionInput = parts.document.getElementById('aimg-place-caption');
    var altInput = parts.document.getElementById('aimg-place-alt');
    var creditInput = parts.document.getElementById('aimg-place-credit');
    assert.strictEqual(captionInput.value, 'Registry caption');
    assert.strictEqual(captionInput.spellcheck, true);
    assert.strictEqual(altInput.spellcheck, true);
    assert.strictEqual(creditInput.spellcheck, false);

    captionInput.value = '';
    creditInput.value = 'New credit';
    parts.document.getElementById('aimg-place-align').value = 'left';
    await findByText(parts.document.body, 'Insert')[0].fire('click');
    await clickPromise;

    assert.strictEqual(
      parts.textarea.value,
      'Before.\n\n[figure src="/uploads/x.jpg" caption="" alt="Registry alt" credit="New credit" align="left" size="800x600"]',
    );
    assert.strictEqual(parts.button.disabled, false, 'busy cleared after insert');
    assert.strictEqual(parts.button.textContent, 'Insert Image');
    assert.strictEqual(parts.textarea.dispatched.length, 1, 'input event fired for panels');
    assert.strictEqual(parts.document.body.children.length, 0, 'dialog removed');
  } finally {
    parts.restore();
  }
});

test('wire: placement without alt is refused in the dialog, then succeeds once filled', async function () {
  var picture = Object.assign({}, REGISTRY_PICTURE, { alt: null, caption: null, credit: null });
  var parts = wireMarkdown(async function () { return picture; });
  try {
    var clickPromise = parts.button.fire('click');
    await flush();
    await findByText(parts.document.body, 'Insert')[0].fire('click');
    await flush();
    var status = collect(parts.document.body, function (el) {
      return el.className === 'pictures-dialog__status';
    })[0];
    assert.match(status.textContent, /Add alt text/);
    assert.strictEqual(parts.textarea.value, 'Before.', 'nothing inserted yet');
    assert.strictEqual(parts.document.body.children.length, 1, 'dialog still open');

    parts.document.getElementById('aimg-place-alt').value = 'Now described';
    await findByText(parts.document.body, 'Insert')[0].fire('click');
    await clickPromise;
    assert.match(parts.textarea.value, /alt="Now described"/);
  } finally {
    parts.restore();
  }
});

test('wire: cancelling placement inserts nothing and clears busy', async function () {
  var parts = wireMarkdown(async function () { return REGISTRY_PICTURE; });
  try {
    var clickPromise = parts.button.fire('click');
    await flush();
    await findByText(parts.document.body, 'Cancel')[0].fire('click');
    await clickPromise;
    assert.strictEqual(parts.textarea.value, 'Before.');
    assert.strictEqual(parts.button.disabled, false);
    assert.strictEqual(parts.button.textContent, 'Insert Image');
    var status = collect(parts.parent, function (el) {
      return el.className === 'aimg-insert-status';
    })[0];
    assert.strictEqual(status.hidden, true, 'cancel shows no error');
  } finally {
    parts.restore();
  }
});

test('wire: cancelling the library choice clears busy and inserts nothing', async function () {
  var parts = wireMarkdown(async function () { return null; });
  try {
    await parts.button.fire('click');
    await flush();
    assert.strictEqual(parts.textarea.value, 'Before.');
    assert.strictEqual(parts.button.disabled, false);
    assert.strictEqual(parts.button.textContent, 'Insert Image');
  } finally {
    parts.restore();
  }
});

test('wire: a missing library script disables the button with a visible reason', function () {
  var fakeDocument = makeDocument();
  var parent = fakeDocument.createElement('div');
  var button = fakeDocument.createElement('button');
  button.textContent = 'Insert Image';
  parent.appendChild(button);
  var textarea = fakeDocument.createElement('textarea');
  fakeDocument.registerSelector('#btn', button);
  fakeDocument.registerSelector('#text', textarea);
  var savedDocument = global.document;
  var savedLibrary = global.AdminPictureLibrary;
  delete global.AdminPictureLibrary;
  global.document = fakeDocument;
  try {
    assert.strictEqual(AdminInsertImage.wire('#btn', '#text'), false);
    assert.strictEqual(button.disabled, true);
    assert.match(button.title, /picture library script is missing/);
    var status = collect(parent, function (el) {
      return el.className === 'aimg-insert-status';
    })[0];
    assert.strictEqual(status.hidden, false);
    assert.match(status.textContent, /not available/);
  } finally {
    global.document = savedDocument;
    if (savedLibrary) global.AdminPictureLibrary = savedLibrary;
  }
});

test('wireButton: creates the Insert Image button after the field; a missing field is reported', async function () {
  var fakeDocument = makeDocument();
  var parent = fakeDocument.createElement('div');
  var field = fakeDocument.createElement('textarea');
  field.id = 'body';
  parent.appendChild(field);
  var toasts = [];
  var savedDocument = global.document;
  var savedToast = global.showToast;
  global.document = fakeDocument;
  global.showToast = function (message, kind) { toasts.push([message, kind]); };
  try {
    var btn = AdminInsertImage.wireButton('body', {
      choosePicture: async function () { return null; },
    });
    assert.strictEqual(btn.textContent, 'Insert Image');
    assert.strictEqual(parent.children[1], btn, 'button sits after the field');
    await btn.fire('click');
    await flush();
    assert.strictEqual(btn.disabled, false, 'busy cleared on cancel');

    assert.strictEqual(AdminInsertImage.wireButton('missing-field'), null);
    assert.match(toasts[toasts.length - 1][0], /missing-field/);
  } finally {
    global.document = savedDocument;
    global.showToast = savedToast;
  }
});

test('Insert click reaches the library dialog, whose Upload click opens the file input', async function () {
  require('../assets/js/admin-picture-library.js');
  var fakeDocument = makeDocument();
  var parent = fakeDocument.createElement('div');
  var button = fakeDocument.createElement('button');
  button.textContent = 'Insert Image';
  parent.appendChild(button);
  var textarea = fakeDocument.createElement('textarea');
  textarea.value = '';
  fakeDocument.registerSelector('#btn', button);
  fakeDocument.registerSelector('#text', textarea);
  global.Admin = {
    api: {
      get: async function () {
        return { items: [], total: 0, page: 1, limit: 60, totalPages: 1 };
      },
    },
  };
  var savedDocument = global.document;
  global.document = fakeDocument;
  try {
    assert.strictEqual(AdminInsertImage.wire('#btn', '#text'), true);
    var clickPromise = button.fire('click');
    await flush();
    var uploadBtn = findByText(fakeDocument.body, 'Upload new picture')[0];
    assert.ok(uploadBtn, 'library dialog opened');
    var fileInput = collect(fakeDocument.body, function (el) {
      return el.tag === 'input' && el.type === 'file';
    })[0];
    await uploadBtn.fire('click');
    assert.strictEqual(fileInput.clickCount, 1);
    await fileInput.fire('cancel');
    await findByText(fakeDocument.body, 'Cancel')[0].fire('click');
    await clickPromise;
    assert.strictEqual(button.disabled, false, 'busy cleared after cancel');
    assert.strictEqual(textarea.value, '');
  } finally {
    global.document = savedDocument;
    delete global.Admin;
  }
});

// ── insertIntoEditor (rich-text toolbar) ────────────────────────────────────

test('insertIntoEditor: saves the selection, inserts the figure, cancel inserts nothing', async function () {
  var calls = [];
  var editor = {
    saveSelection: function () { calls.push('save'); },
    insertFigure: function (figure) { calls.push(figure); return true; },
  };
  var inserted = await AdminInsertImage.insertIntoEditor(editor, {
    pickPicture: async function () {
      return {
        picture: REGISTRY_PICTURE, caption: null, alt: '', credit: null,
        align: 'right', size: '800x600',
      };
    },
  });
  assert.strictEqual(inserted, true);
  assert.strictEqual(calls[0], 'save');
  assert.deepStrictEqual(calls[1], {
    type: 'figure', pictureId: 9, src: '/uploads/x.jpg',
    caption: null, alt: '', credit: null, align: 'right', size: '800x600',
  });

  var cancelled = await AdminInsertImage.insertIntoEditor(editor, {
    pickPicture: async function () { return null; },
  });
  assert.strictEqual(cancelled, false);
  assert.strictEqual(calls.length, 3, 'only the selection save was added');
});

test('insertIntoEditor: a failure is a visible toast, not silence', async function () {
  var toasts = [];
  var savedToast = global.showToast;
  global.showToast = function (message, kind) { toasts.push([message, kind]); };
  try {
    var editor = { saveSelection: function () {}, insertFigure: function () { return true; } };
    var inserted = await AdminInsertImage.insertIntoEditor(editor, {
      pickPicture: async function () { throw new Error('library exploded'); },
    });
    assert.strictEqual(inserted, false);
    assert.match(toasts[0][0], /library exploded/);
    assert.strictEqual(toasts[0][1], 'error');
  } finally {
    global.showToast = savedToast;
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

    await click(); // cancel: nothing more inserted, no error shown, busy cleared
    assert.strictEqual(inserted.length, 1);
    assert.strictEqual(button.disabled, false);
    var status = parent.children.find(function (c) {
      return c.className === 'aimg-insert-status';
    });
    assert.strictEqual(status.hidden, true);

    await click(); // failure: visible error, busy cleared
    assert.strictEqual(inserted.length, 1);
    assert.strictEqual(button.disabled, false);
    assert.strictEqual(status.hidden, false);
    assert.match(status.textContent, /picker exploded/);
  } finally {
    global.document = savedDocument;
  }
});

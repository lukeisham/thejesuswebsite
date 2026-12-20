// AdminImagePicker tests — uses node:test + node:assert.
// Loads the real admin-image-picker.js source into a sandboxed VM context
// with a minimal fake DOM (same style as admin-form-builder.test.js), so we
// exercise the actual implementation — in particular the opt-in caption
// field — rather than a hand-copied replica.

const { test, describe } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const path = require("path");
const vm = require("vm");

const pickerPath = path.resolve(
  __dirname,
  "..",
  "assets",
  "js",
  "admin-image-picker.js",
);
const pickerSource = fs.readFileSync(pickerPath, "utf8");

// ── Minimal fake DOM with an id registry and an Element constructor ────────
// (admin-image-picker.js guards its mount with `container instanceof
// Element`, so elements must actually inherit from a fake Element.)

function makeDocument() {
  var registry = {};

  function Element() {}

  function makeElement(tag) {
    var classSet = new Set();
    var el = Object.create(Element.prototype);
    Object.assign(el, {
      tag: tag,
      type: tag === "input" ? "text" : undefined,
      className: "",
      style: {},
      value: "",
      hidden: false,
      disabled: false,
      textContent: "",
      placeholder: "",
      spellcheck: undefined,
      src: "",
      attrs: {},
      children: [],
      _listeners: {},
      classList: {
        add: function () {},
        remove: function () {},
        contains: function () {
          return classSet.has(arguments[0]);
        },
      },
      appendChild: function (c) {
        this.children.push(c);
        return c;
      },
      setAttribute: function (name, v) {
        this.attrs[name] = v;
      },
      getAttribute: function (name) {
        return this.attrs[name];
      },
      addEventListener: function (type, handler) {
        (this._listeners[type] = this._listeners[type] || []).push(handler);
      },
      fireEvent: function (type) {
        (this._listeners[type] || []).forEach(function (h) {
          h();
        });
      },
    });
    Object.defineProperty(el, "id", {
      get: function () {
        return this._id || "";
      },
      set: function (v) {
        this._id = v;
        registry[v] = el;
      },
    });
    return el;
  }

  return {
    createElement: makeElement,
    getElementById: function (id) {
      return registry[id] || null;
    },
    Element: Element,
  };
}

function makeContainer(fakeDocument) {
  // The container passed to mount() must itself be an instanceof the fake
  // Element — real callers always pass a DOM element.
  return fakeDocument.createElement("div");
}

function makeSandbox(uploadImage) {
  var fakeDocument = makeDocument();
  var sandbox = {
    window: {},
    document: fakeDocument,
    Element: fakeDocument.Element,
    Admin: { uploadImage: uploadImage || (async function () { return {}; }) },
    console: { warn: function () {}, error: function () {} },
  };
  vm.runInNewContext(pickerSource, sandbox);
  return {
    AdminImagePicker: sandbox.window.AdminImagePicker,
    document: fakeDocument,
  };
}

function findByType(root, type) {
  return root.children.find(function (c) {
    return c.type === type || c.tag === "select";
  });
}

function findCaptionInput(root) {
  // The picker appends the alt group first and the caption group second.
  var groups = root.children.filter(function (c) {
    return c.className === "admin-form-group";
  });
  var captionGroup = groups[1];
  if (!captionGroup) return null;
  return captionGroup.children.find(function (c) {
    return c.tag === "input";
  });
}

// ── Spellcheck ─────────────────────────────────────────────────────────────

describe("AdminImagePicker: spellcheck", () => {
  test("alt-text and caption inputs have spellcheck on", () => {
    var { AdminImagePicker, document } = makeSandbox();
    var container = makeContainer(document);
    AdminImagePicker.mount(container, { captionField: true });
    var root = container.children[0];
    var groups = root.children.filter(function (c) {
      return c.className === "admin-form-group";
    });
    var altInput = groups[0].children.find(function (c) {
      return c.tag === "input";
    });
    assert.equal(altInput.spellcheck, true);
    assert.equal(findCaptionInput(root).spellcheck, true);
  });
});

// ── Default (thumbnail) shape — captionField absent ────────────────────────

describe("AdminImagePicker: default shape (no captionField option)", () => {
  test("no caption input is rendered", () => {
    var { AdminImagePicker, document } = makeSandbox();
    var container = makeContainer(document);
    AdminImagePicker.mount(container, {});
    var root = container.children[0];
    assert.equal(findCaptionInput(root), null);
  });

  test("getValue() returns exactly { image_path, alt, thumb_path } — no caption key", () => {
    var { AdminImagePicker, document } = makeSandbox();
    var container = makeContainer(document);
    var picker = AdminImagePicker.mount(container, {
      initialPath: "/a.webp",
      initialAlt: "An image",
    });
    var value = picker.getValue();
    assert.deepEqual(Object.keys(value).sort(), ["alt", "image_path", "thumb_path"]);
    assert.equal(value.image_path, "/a.webp");
    assert.equal(value.alt, "An image");
  });
});

// ── Opt-in caption field ────────────────────────────────────────────────────

describe("AdminImagePicker: captionField: true", () => {
  test("caption input is present, seeded from initialCaption", () => {
    var { AdminImagePicker, document } = makeSandbox();
    var container = makeContainer(document);
    AdminImagePicker.mount(container, {
      captionField: true,
      initialCaption: "A river at dusk",
    });
    var root = container.children[0];
    var captionInput = findCaptionInput(root);
    assert.notEqual(captionInput, null);
    assert.equal(captionInput.value, "A river at dusk");
  });

  test("getValue().caption round-trips typed input", () => {
    var { AdminImagePicker, document } = makeSandbox();
    var container = makeContainer(document);
    var picker = AdminImagePicker.mount(container, { captionField: true });
    var root = container.children[0];
    var captionInput = findCaptionInput(root);

    captionInput.value = "New caption";
    captionInput.fireEvent("input");

    assert.equal(picker.getValue().caption, "New caption");
  });

  test("setValue(path, alt, thumb, caption) populates the caption field", () => {
    var { AdminImagePicker, document } = makeSandbox();
    var container = makeContainer(document);
    var picker = AdminImagePicker.mount(container, { captionField: true });

    picker.setValue("/b.webp", "Alt text", "/thumb.webp", "Set caption");

    assert.equal(picker.getValue().caption, "Set caption");
  });

  test("Remove clears the caption", () => {
    var { AdminImagePicker, document } = makeSandbox();
    var container = makeContainer(document);
    var picker = AdminImagePicker.mount(container, {
      captionField: true,
      initialPath: "/a.webp",
      initialCaption: "Will be cleared",
    });
    var root = container.children[0];
    var removeBtn = root.children.find(function (c) {
      return c.tag === "button" && c.textContent === "Remove";
    });

    removeBtn.fireEvent("click");

    assert.equal(picker.getValue().caption, "");
  });
});

// ── Picture size and display copy ──────────────────────────────────────────

describe("AdminImagePicker: picture size", () => {
  test("setValue size appears in getValue(), Remove clears it", () => {
    var { AdminImagePicker, document } = makeSandbox();
    var container = makeContainer(document);
    var picker = AdminImagePicker.mount(container, { initialPath: "/a.jpg" });
    picker.setValue("/b.jpg", "", "", "", { width: 1200, height: 800, display: "/b_720.jpg" });
    var value = picker.getValue();
    assert.equal(value.image_width, 1200);
    assert.equal(value.image_height, 800);
    assert.equal(value.display_path, "/b_720.jpg");

    var root = container.children[0];
    var removeBtn = root.children.find(function (c) {
      return c.className && c.className.indexOf("aimg-picker__remove-btn") !== -1;
    });
    removeBtn.fireEvent("click");
    value = picker.getValue();
    assert.equal(value.image_width, null);
    assert.equal(value.image_height, null);
    assert.equal(value.display_path, null);
  });

  test("an upload result's size and display_path appear in getValue()", async () => {
    var { AdminImagePicker, document } = makeSandbox(async function () {
      return {
        image_path: "/c.jpg",
        thumb_path: "/c_thumb.jpg",
        display_path: "/c_720.jpg",
        width: 1440,
        height: 785,
      };
    });
    var container = makeContainer(document);
    var changed;
    var uploaded = new Promise(function (resolve) {
      changed = resolve;
    });
    var picker = AdminImagePicker.mount(container, { onChange: changed });
    var fileInput = container.children[0].children.find(function (c) {
      return c.type === "file";
    });

    fileInput.files = [{}];
    fileInput.fireEvent("change");
    await uploaded;

    var value = picker.getValue();
    assert.equal(value.image_width, 1440);
    assert.equal(value.image_height, 785);
    assert.equal(value.display_path, "/c_720.jpg");
  });

  test("initial size options are returned, and an editor that passes none gets undefined", () => {
    var { AdminImagePicker, document } = makeSandbox();
    var withSize = AdminImagePicker.mount(makeContainer(document), {
      initialPath: "/a.jpg",
      initialWidth: 900,
      initialHeight: 600,
      initialDisplay: "/a_720.jpg",
    }).getValue();
    assert.equal(withSize.image_width, 900);
    assert.equal(withSize.display_path, "/a_720.jpg");

    var without = AdminImagePicker.mount(makeContainer(document), { initialPath: "/a.jpg" }).getValue();
    assert.equal(without.image_width, undefined);
    assert.equal(without.image_height, undefined);
    assert.equal(without.display_path, undefined);
  });
});

describe("AdminImagePicker: click feedback", () => {
  test("a click opens the file input and says so until cancelled", () => {
    var { AdminImagePicker, document } = makeSandbox();
    var container = makeContainer(document);
    AdminImagePicker.mount(container, {});
    var root = container.children[0];
    var input = root.children.find(function (c) { return c.className === "aimg-picker__input"; });
    var button = root.children.find(function (c) { return c.textContent === "Choose Image"; });
    var status = root.children.find(function (c) { return c.className === "aimg-picker__status"; });
    var opened = 0;
    input.click = function () { opened += 1; };

    button.fireEvent("click");
    assert.equal(opened, 1);
    assert.equal(status.textContent, "Choose a picture in the file window.");

    input.fireEvent("cancel");
    assert.equal(status.textContent, "");
  });
});

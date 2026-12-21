// AdminImagePicker tests — uses node:test + node:assert.
// Loads the real admin-picture-library.js and admin-image-picker.js sources
// into a sandboxed VM context with a minimal fake DOM, so we exercise the
// actual implementation: the contract picture reference from getValue(),
// the three alt modes, registry metadata saving, and click wiring.
//
// Stage B shape change: caption/credit are always present (no captionField
// opt-in), getValue() returns the whole contract reference (id, derivatives,
// width/height — not image_width/image_height), and a missing library
// script disables the controls with a visible error.

const { test, describe } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const path = require("path");
const vm = require("vm");
const { makeDocument, collect, findByText, flush } = require("./helpers/fake-dom.js");

const jsDir = path.resolve(__dirname, "..", "assets", "js");
const librarySource = fs.readFileSync(
  path.join(jsDir, "admin-picture-library.js"),
  "utf8",
);
const pickerSource = fs.readFileSync(
  path.join(jsDir, "admin-image-picker.js"),
  "utf8",
);

const PICTURE = {
  id: 9,
  image_path: "/uploads/abc.jpg",
  thumb_path: "/uploads/abc_thumb.jpg",
  display_path: "/uploads/abc_720.jpg",
  width: 1200,
  height: 800,
  alt: "Registry alt",
  caption: "Registry caption",
  credit: "Registry credit",
  is_decorative: false,
  tags: "manuscript",
  content_hash: "hash-9",
  deduped: false,
};

// options: {missingLibrary, apiPut, apiGet, toasts}
function makeSandbox(options) {
  options = options || {};
  var fakeDocument = makeDocument();
  var window = {};
  window.Admin = {
    api: {
      put: options.apiPut || (async function (url, body) {
        return Object.assign({}, PICTURE, body);
      }),
      get: options.apiGet || (async function () {
        return { items: [], total: 0, page: 1, limit: 60, totalPages: 1 };
      }),
    },
  };
  if (options.toasts) {
    window.showToast = function (message, kind) {
      options.toasts.push([message, kind]);
    };
  }
  var sandbox = {
    window: window,
    document: fakeDocument,
    console: { warn: function () {}, error: function () {} },
    setTimeout: setTimeout,
    clearTimeout: clearTimeout,
  };
  if (!options.missingLibrary) vm.runInNewContext(librarySource, sandbox);
  vm.runInNewContext(pickerSource, sandbox);
  return {
    AdminImagePicker: window.AdminImagePicker,
    AdminPictureLibrary: window.AdminPictureLibrary,
    document: fakeDocument,
    window: window,
  };
}

function mount(options, sandboxOptions) {
  var sandbox = makeSandbox(sandboxOptions);
  var container = sandbox.document.createElement("div");
  var picker = sandbox.AdminImagePicker.mount(container, options || {});
  return Object.assign({ picker: picker, container: container }, sandbox);
}

function fieldInput(container, suffix) {
  return collect(container, function (el) {
    return el.id && el.id.slice(-suffix.length) === suffix;
  })[0];
}

function buttonByText(container, text) {
  return findByText(container, text)[0];
}

function statusEl(container) {
  return collect(container, function (el) {
    return (el.className || "").indexOf("aimg-picker__status") !== -1;
  })[0];
}

// ── Spellcheck ─────────────────────────────────────────────────────────────

describe("AdminImagePicker: spellcheck", () => {
  test("alt-text and caption inputs have spellcheck on, credit off", () => {
    var { container } = mount({ initialPicture: PICTURE });
    assert.equal(fieldInput(container, "-alt").spellcheck, true);
    assert.equal(fieldInput(container, "-caption").spellcheck, true);
    assert.equal(fieldInput(container, "-credit").spellcheck, false);
  });
});

// ── Contract value shape ────────────────────────────────────────────────────

describe("AdminImagePicker: contract value shape", () => {
  test("caption and credit fields are always rendered, seeded from the picture", () => {
    var { container } = mount({ initialPicture: PICTURE });
    assert.equal(fieldInput(container, "-caption").value, "Registry caption");
    assert.equal(fieldInput(container, "-credit").value, "Registry credit");
  });

  test("getValue() returns exactly the contract reference keys", () => {
    var { picker } = mount({
      initialPicture: PICTURE,
      initialAlt: "Per-use alt",
    });
    var value = picker.getValue();
    assert.deepEqual(Object.keys(value).sort(), [
      "alt",
      "caption",
      "content_hash",
      "credit",
      "deduped",
      "display_path",
      "height",
      "id",
      "image_path",
      "is_decorative",
      "tags",
      "thumb_path",
      "width",
    ]);
    assert.equal(value.id, 9);
    assert.equal(value.image_path, "/uploads/abc.jpg");
    assert.equal(value.alt, "Per-use alt");
    assert.equal(value.caption, "Registry caption");
    assert.equal(value.credit, "Registry credit");
    assert.equal(value.width, 1200);
    assert.equal(value.height, 800);
    assert.equal(value.display_path, "/uploads/abc_720.jpg");
  });

  test("an absent size is null, not undefined, and Remove clears everything", async () => {
    var { picker, container } = mount({ initialPath: "/uploads/a.jpg" });
    var value = picker.getValue();
    assert.equal(value.width, null);
    assert.equal(value.height, null);
    assert.equal(value.display_path, null);
    assert.equal(value.id, null);

    picker.setValue("/uploads/b.jpg", "", "/uploads/b_thumb.jpg", "Cap", {
      width: 1200,
      height: 800,
      display: "/uploads/b_720.jpg",
    });
    value = picker.getValue();
    assert.equal(value.width, 1200);
    assert.equal(value.height, 800);
    assert.equal(value.display_path, "/uploads/b_720.jpg");
    assert.equal(value.caption, "Cap");

    await buttonByText(container, "Remove").fire("click");
    value = picker.getValue();
    assert.equal(value.image_path, "");
    assert.equal(value.width, null);
    assert.equal(value.height, null);
    assert.equal(value.display_path, null);
    assert.equal(value.caption, "");
    assert.equal(value.credit, "");
    assert.equal(value.alt, null);
  });

  test("setValue with a picture object applies the whole reference", () => {
    var { picker } = mount({});
    picker.setValue(PICTURE);
    var value = picker.getValue();
    assert.equal(value.id, 9);
    assert.equal(value.thumb_path, PICTURE.thumb_path);
    assert.equal(value.caption, "Registry caption");
  });
});

// ── Alt modes ───────────────────────────────────────────────────────────────

describe("AdminImagePicker: alt modes", () => {
  test("override mode: null inherits, '' is explicitly blank, inherit button resets", async () => {
    var { picker, container } = mount({
      initialPicture: PICTURE,
      initialAlt: null,
    });
    assert.equal(picker.getValue().alt, null, "null override inherits");

    var altInput = fieldInput(container, "-alt");
    altInput.value = "";
    await altInput.fire("input");
    assert.equal(picker.getValue().alt, "", "typed blank is explicit");

    var inheritBtn = buttonByText(container, "Use the picture's own alt text");
    assert.equal(inheritBtn.hidden, false);
    await inheritBtn.fire("click");
    assert.equal(picker.getValue().alt, null);
  });

  test("snapshot mode returns the effective alt for the record column", () => {
    var { picker } = mount({
      altMode: "snapshot",
      initialPath: "/uploads/a.jpg",
      initialAlt: "Stored alt",
      initialCaption: "Stored caption",
    });
    assert.equal(picker.getValue().alt, "Stored alt");
    assert.equal(picker.getValue().caption, "Stored caption");
  });

  test("canonical mode edits the registry alt itself", async () => {
    var saved = [];
    var { picker, container } = mount(
      { altMode: "canonical", initialPicture: PICTURE },
      {
        apiPut: async function (url, body) {
          saved.push([url, body]);
          return Object.assign({}, PICTURE, body);
        },
      },
    );
    assert.equal(picker.getValue().alt, "Registry alt");
    var altInput = fieldInput(container, "-alt");
    altInput.value = "Canonical alt";
    await altInput.fire("input");
    await altInput.fire("change");
    await flush();
    assert.deepEqual(JSON.parse(JSON.stringify(saved)), [["/pictures/9", { alt: "Canonical alt" }]]);
  });

  test("a decorative picture carries no alt and disables the alt field", async () => {
    var { picker, container } = mount({
      altMode: "snapshot",
      initialPicture: Object.assign({}, PICTURE, { is_decorative: true, alt: null }),
    });
    assert.equal(picker.getValue().alt, "");
    assert.equal(fieldInput(container, "-alt").disabled, true);
  });
});

// ── Registry metadata saving ────────────────────────────────────────────────

describe("AdminImagePicker: registry metadata save", () => {
  test("caption and credit edits save the registry row, blank as null", async () => {
    var saved = [];
    var { container } = mount(
      { initialPicture: PICTURE, initialAlt: null },
      {
        apiPut: async function (url, body) {
          saved.push([url, body]);
          return Object.assign({}, PICTURE, body);
        },
      },
    );
    var captionInput = fieldInput(container, "-caption");
    captionInput.value = "New caption";
    await captionInput.fire("input");
    await captionInput.fire("change");
    await flush();

    var creditInput = fieldInput(container, "-credit");
    creditInput.value = "";
    await creditInput.fire("input");
    await creditInput.fire("change");
    await flush();

    assert.deepEqual(JSON.parse(JSON.stringify(saved)), [
      ["/pictures/9", { caption: "New caption" }],
      ["/pictures/9", { credit: null }],
    ]);
    assert.equal(statusEl(container).textContent, "Picture details saved.");
  });

  test("an override alt edit does not save the registry row", async () => {
    var saved = [];
    var { container } = mount(
      { initialPicture: PICTURE, initialAlt: null },
      {
        apiPut: async function (url, body) {
          saved.push([url, body]);
          return PICTURE;
        },
      },
    );
    var altInput = fieldInput(container, "-alt");
    altInput.value = "Per-use only";
    await altInput.fire("input");
    await altInput.fire("change");
    await flush();
    assert.deepEqual(JSON.parse(JSON.stringify(saved)), []);
  });

  test("toggling decorative saves the flag and clears registry alt", async () => {
    var saved = [];
    var { picker, container } = mount(
      { initialPicture: PICTURE, initialAlt: null },
      {
        apiPut: async function (url, body) {
          saved.push([url, body]);
          return Object.assign({}, PICTURE, body);
        },
      },
    );
    var box = fieldInput(container, "-decorative");
    box.checked = true;
    await box.fire("change");
    await flush();
    assert.deepEqual(JSON.parse(JSON.stringify(saved)), [
      ["/pictures/9", { is_decorative: true, alt: null }],
    ]);
    assert.equal(picker.getValue().is_decorative, true);
    assert.equal(fieldInput(container, "-alt").disabled, true);
  });

  test("a metadata save failure is a visible error", async () => {
    var { container } = mount(
      { initialPicture: PICTURE, initialAlt: null },
      {
        apiPut: async function () {
          throw new Error("read only");
        },
      },
    );
    var captionInput = fieldInput(container, "-caption");
    captionInput.value = "New caption";
    await captionInput.fire("change");
    await flush();
    var status = statusEl(container);
    assert.match(status.textContent, /could not be saved: read only/);
    assert.equal(status.getAttribute("role"), "alert");
  });
});

// ── Click wiring ────────────────────────────────────────────────────────────

describe("AdminImagePicker: click wiring", () => {
  test("Upload click opens the file input; cancelling clears status and busy", async () => {
    var { container } = mount({});
    var fileInput = collect(container, function (c) {
      return c.type === "file";
    })[0];
    var uploadBtn = buttonByText(container, "Upload");

    await uploadBtn.fire("click");
    assert.equal(fileInput.clickCount, 1);
    assert.equal(
      statusEl(container).textContent,
      "Choose a picture in the file window.",
    );

    await fileInput.fire("cancel");
    assert.equal(statusEl(container).textContent, "");
    assert.equal(uploadBtn.disabled, false);
    assert.equal(uploadBtn.textContent, "Upload");
    assert.equal(buttonByText(container, "Choose Image").disabled, false);
  });

  test("Choose click opens the library and applies the chosen picture", async () => {
    var changes = [];
    var { picker, container } = mount({
      choosePicture: async function () {
        return PICTURE;
      },
      onChange: function (value) {
        changes.push(value);
      },
    });
    var chooseBtn = buttonByText(container, "Choose Image");
    await chooseBtn.fire("click");
    await flush();
    assert.equal(picker.getValue().id, 9);
    assert.equal(picker.getValue().alt, null, "chosen picture alt is inherited");
    assert.equal(changes.length, 1);
    assert.equal(chooseBtn.disabled, false);
    assert.equal(chooseBtn.textContent, "Choose Image");
    assert.equal(statusEl(container).textContent, "Picture chosen.");
  });

  test("cancelling the library clears busy and changes nothing", async () => {
    var { picker, container } = mount({
      initialPath: "/uploads/keep.jpg",
      choosePicture: async function () {
        return null;
      },
    });
    var chooseBtn = buttonByText(container, "Choose Image");
    await chooseBtn.fire("click");
    await flush();
    assert.equal(picker.getValue().image_path, "/uploads/keep.jpg");
    assert.equal(chooseBtn.disabled, false);
    assert.equal(chooseBtn.textContent, "Choose Image");
    assert.equal(statusEl(container).textContent, "");
  });

  test("uploading through the file input applies the registered picture", async () => {
    var file = { size: 5, type: "image/jpeg" };
    var { picker, container } = mount({
      uploadPicture: async function (f) {
        assert.equal(f, file);
        return Object.assign({}, PICTURE, { deduped: true });
      },
    });
    var fileInput = collect(container, function (c) {
      return c.type === "file";
    })[0];
    fileInput.files = [file];
    await fileInput.fire("change");
    await flush();
    assert.equal(picker.getValue().id, 9);
    assert.equal(picker.getValue().width, 1200);
    assert.match(statusEl(container).textContent, /already in the library/);
    assert.equal(buttonByText(container, "Upload").disabled, false);
  });

  test("an upload refusal is shown and busy clears", async () => {
    var { container } = mount({
      uploadPicture: async function () {
        throw new Error("That file type is not accepted.");
      },
    });
    var fileInput = collect(container, function (c) {
      return c.type === "file";
    })[0];
    fileInput.files = [{ size: 5, type: "image/svg+xml" }];
    await fileInput.fire("change");
    await flush();
    assert.equal(
      statusEl(container).textContent,
      "That file type is not accepted.",
    );
    assert.equal(buttonByText(container, "Upload").disabled, false);
  });

  test("a missing library script disables the controls with a visible error", () => {
    var toasts = [];
    var { container } = mount({}, { missingLibrary: true, toasts: toasts });
    assert.equal(buttonByText(container, "Choose Image").disabled, true);
    assert.equal(buttonByText(container, "Upload").disabled, true);
    var status = statusEl(container);
    assert.match(status.textContent, /picture library script is missing/);
    assert.equal(status.getAttribute("role"), "alert");
    assert.equal(toasts.length, 1);
    assert.equal(toasts[0][1], "error");
  });
});

// ── Stored-path lookup and legacy paths ─────────────────────────────────────

describe("AdminImagePicker: stored path lookup", () => {
  test("a stored path without an id is looked up, keeping the alt override", async () => {
    var { picker, container } = mount({
      initialPath: PICTURE.image_path,
      initialAlt: "Per-use alt",
      lookupPicture: async function (path) {
        assert.equal(path, PICTURE.image_path);
        return PICTURE;
      },
    });
    await flush();
    var value = picker.getValue();
    assert.equal(value.id, 9);
    assert.equal(value.caption, "Registry caption");
    assert.equal(value.alt, "Per-use alt", "lookup must not overwrite the override");
    assert.equal(fieldInput(container, "-credit").value, "Registry credit");
  });

  test("a legacy external path is flagged and its metadata fields disabled", () => {
    var { container } = mount({
      initialPath: "https://example.org/old.jpg",
      initialAlt: "Old alt",
    });
    assert.match(statusEl(container).textContent, /legacy address/);
    assert.equal(fieldInput(container, "-caption").disabled, true);
    assert.equal(fieldInput(container, "-credit").disabled, true);
  });
});

// ── mountCard ───────────────────────────────────────────────────────────────

describe("AdminImagePicker.mountCard", () => {
  test("mounts the picker inside a titled card and returns its handle", () => {
    var sandbox = makeSandbox();
    var container = sandbox.document.createElement("div");
    var picker = sandbox.AdminImagePicker.mountCard(container, {
      title: "Thumbnail",
      initialPicture: PICTURE,
      initialAlt: null,
    });
    assert.equal(findByText(container, "Thumbnail").length, 1);
    assert.equal(picker.getValue().id, 9);
    assert.equal(sandbox.AdminImagePicker.mountCard(null, {}), null);
  });
});

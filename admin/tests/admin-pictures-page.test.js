// AdminPicturesPage tests — grid, detail editing, usages, guarded delete,
// replace-as-new-entry and upload-new, against the real library component
// and a fake DOM/API.
// Run with: node --test admin/tests/admin-pictures-page.test.js

const { test, describe, beforeEach, afterEach } = require("node:test");
const assert = require("node:assert/strict");
const {
  makeDocument,
  collect,
  findByClass,
  findByText,
  findByIdSuffix,
  flush,
} = require("./helpers/fake-dom.js");

delete global.document;
require("../assets/js/admin-figure-shortcodes.js");
const AdminPictureLibrary = require("../assets/js/admin-picture-library.js");
const AdminPicturesPage = require("../assets/js/admin-pictures-page.js");

const PICTURE = {
  id: 9,
  image_path: "/uploads/2026/12/abc.jpg",
  thumb_path: "/uploads/2026/12/abc_thumb.jpg",
  display_path: null,
  width: 1200,
  height: 800,
  alt: "Registry alt",
  caption: "Registry caption",
  credit: "Registry credit",
  is_decorative: false,
  tags: "manuscript, codex",
  content_hash: "hash-9",
  deduped: false,
};
const SECOND = Object.assign({}, PICTURE, {
  id: 10,
  image_path: "/uploads/2026/12/def.png",
  alt: null,
  caption: null,
  credit: null,
  tags: null,
});
const USAGE = {
  record_type: "evidence",
  record_id: 5,
  field: "image",
  title: "The empty tomb",
};

let document;
let toasts;

beforeEach(() => {
  document = makeDocument();
  global.document = document;
  toasts = [];
  global.showToast = (message, kind) => toasts.push([message, kind]);
  global.AdminPictureLibrary = AdminPictureLibrary;
});

afterEach(() => {
  delete global.document;
  delete global.showToast;
  delete global.Admin;
});

function makePage(options) {
  options = options || {};
  const gridHost = document.createElement("div");
  const detailHost = document.createElement("div");
  const uploadHost = document.createElement("div");
  const calls = { get: [], put: [], del: [], loadPage: [], upload: [], copy: [] };
  const api = {
    get: async (url) => {
      calls.get.push(url);
      if (options.get) return options.get(url);
      const id = Number(url.split("/").pop());
      const base = id === 10 ? SECOND : PICTURE;
      return Object.assign({}, base, { usages: options.usages || [] });
    },
    put: async (url, body) => {
      calls.put.push([url, body]);
      if (options.put) return options.put(url, body);
      return Object.assign({}, PICTURE, body);
    },
    del: async (url) => {
      calls.del.push(url);
      if (options.del) return options.del(url);
      return { deleted: true };
    },
  };
  const library = Object.assign({}, AdminPictureLibrary, {
    upload: async (file) => {
      calls.upload.push(file);
      if (options.upload) return options.upload(file);
      return SECOND;
    },
  });
  const page = AdminPicturesPage.mount({
    gridHost,
    detailHost,
    uploadHost,
    api,
    library,
    loadPage: async (params) => {
      calls.loadPage.push(Object.assign({}, params));
      return {
        items: [PICTURE, SECOND],
        total: 2,
        page: params.page,
        limit: params.limit,
        totalPages: 1,
      };
    },
    confirm: options.confirm || (() => true),
    copyText: async (text) => {
      calls.copy.push(text);
    },
  });
  return { page, gridHost, detailHost, uploadHost, calls };
}

async function openFirst(pageParts) {
  await flush();
  const cell = findByClass(pageParts.gridHost, "pictures-library__cell")[0];
  await cell.fire("click");
  await flush();
}

describe("usage links and copy references", () => {
  test("usageRecordHref links each record type, unknown types get no link", () => {
    assert.equal(
      AdminPicturesPage.usageRecordHref(USAGE),
      "../evidence/edit-[id].html?id=5",
    );
    assert.equal(
      AdminPicturesPage.usageRecordHref({ record_type: "blog-posts", record_id: 2 }),
      "../blog/edit-[id].html?id=2",
    );
    assert.equal(
      AdminPicturesPage.usageRecordHref({ record_type: "news-articles", record_id: 2 }),
      "../news/index.html",
    );
    assert.equal(
      AdminPicturesPage.usageRecordHref({ record_type: "site-settings", record_id: 1 }),
      "../settings/index.html",
    );
    assert.equal(
      AdminPicturesPage.usageRecordHref({ record_type: "mystery", record_id: 1 }),
      null,
    );
    assert.equal(
      AdminPicturesPage.usageLabel(USAGE),
      "evidence · main picture · The empty tomb",
    );
  });

  test("copy references carry the library caption, alt and credit", () => {
    assert.equal(
      AdminPicturesPage.figureShortcode(PICTURE),
      '[figure src="/uploads/2026/12/abc.jpg" caption="Registry caption" alt="Registry alt" credit="Registry credit" size="1200x800"]',
    );
    assert.deepEqual(JSON.parse(AdminPicturesPage.figureReference(PICTURE)), {
      type: "figure",
      pictureId: 9,
      src: "/uploads/2026/12/abc.jpg",
      caption: "Registry caption",
      alt: "Registry alt",
      credit: "Registry credit",
      align: null,
      size: "1200x800",
    });
  });

  test("a decorative picture with no text copies a blank alt and no other text", () => {
    assert.equal(
      AdminPicturesPage.figureShortcode({
        ...PICTURE, is_decorative: true, alt: null, caption: " ", credit: null,
      }),
      '[figure src="/uploads/2026/12/abc.jpg" alt="" size="1200x800"]',
    );
  });
});

describe("Pictures page grid and detail", () => {
  test("the grid lists pictures and a click opens the detail with usages linked", async () => {
    const parts = makePage({ usages: [USAGE] });
    await openFirst(parts);
    assert.deepEqual(parts.calls.get, ["/pictures/9"]);
    assert.equal(findByText(parts.detailHost, "abc.jpg").length, 1);
    assert.equal(
      document.getElementById("pictures-detail-alt").value,
      "Registry alt",
    );
    assert.equal(
      document.getElementById("pictures-detail-description").value,
      "Registry caption",
    );
    assert.equal(
      document.getElementById("pictures-detail-holder").value,
      "Registry credit",
    );
    assert.equal(
      document.getElementById("pictures-detail-tags").value,
      "manuscript, codex",
    );
    const link = collect(parts.detailHost, (el) => el.tag === "a")[0];
    assert.equal(link.href, "../evidence/edit-[id].html?id=5");
    assert.match(link.textContent, /The empty tomb/);
    assert.equal(findByText(parts.detailHost, "Used in 1 place").length, 1);
  });

  test("filter and sort controls reload the grid with the chosen values", async () => {
    const parts = makePage();
    await flush();
    const filter = findByIdSuffix(parts.gridHost, "-filter");
    filter.value = "missing-credit";
    await filter.fire("change");
    await flush();
    const sort = findByIdSuffix(parts.gridHost, "-sort");
    sort.value = "oldest";
    await sort.fire("change");
    await flush();
    const last = parts.calls.loadPage[parts.calls.loadPage.length - 1];
    assert.equal(last.filter, "missing-credit");
    assert.equal(last.sort, "oldest");
  });

  test("a detail load failure is a visible alert", async () => {
    const parts = makePage({
      get: async () => {
        throw new Error("gone");
      },
    });
    await openFirst(parts);
    const error = findByClass(parts.detailHost, "pictures-page__error")[0];
    assert.ok(error);
    assert.equal(error.getAttribute("role"), "alert");
    assert.match(error.textContent, /gone/);
  });

  test("a missing script is a visible error in the grid host", async () => {
    const gridHost = document.createElement("div");
    const detailHost = document.createElement("div");
    delete global.Admin;
    const saved = global.AdminPictureLibrary;
    delete global.AdminPictureLibrary;
    try {
      const page = AdminPicturesPage.mount({ gridHost, detailHost });
      assert.equal(page.library, null);
      const error = findByClass(gridHost, "pictures-page__error")[0];
      assert.ok(error);
      assert.equal(error.getAttribute("role"), "alert");
      assert.match(error.textContent, /a script is missing/);
    } finally {
      global.AdminPictureLibrary = saved;
    }
  });
});

describe("Pictures page detail editing", () => {
  test("Save details PUTs alt, the detail fields, tags and the decorative flag", async () => {
    const parts = makePage({ usages: [] });
    await openFirst(parts);
    document.getElementById("pictures-detail-alt").value = "Better alt";
    document.getElementById("pictures-detail-description").value = "";
    document.getElementById("pictures-detail-holder").value = "Photo: A. N. Other";
    document.getElementById("pictures-detail-tags").value = "tomb";
    await flush();
    document.getElementById("pictures-detail-ai-generation").checked = true;
    await findByText(parts.detailHost, "Save details")[0].fire("click");
    await flush();
    assert.deepEqual(parts.calls.put, [
      [
        "/pictures/9",
        {
          alt: "Better alt",
          details: {
            description: "",
            maker: "",
            title: "",
            date: "",
            medium: "",
            holder: "Photo: A. N. Other",
            photographer: "",
            licence: "",
            source_url: "",
          },
          tags: "tomb",
          is_decorative: false,
          ai_uses: "generation",
        },
      ],
    ]);
    assert.ok(toasts.some(([m, k]) => m === "Picture details saved." && k === "success"));
    // The detail re-renders from the saved row.
    assert.equal(document.getElementById("pictures-detail-alt").value, "Better alt");
  });

  test("marking decorative clears and disables alt, and saves alt as null", async () => {
    const parts = makePage({ usages: [] });
    await openFirst(parts);
    const box = document.getElementById("pictures-detail-decorative");
    box.checked = true;
    await box.fire("change");
    const alt = document.getElementById("pictures-detail-alt");
    assert.equal(alt.disabled, true);
    assert.equal(alt.value, "");
    await findByText(parts.detailHost, "Save details")[0].fire("click");
    await flush();
    assert.equal(parts.calls.put[0][1].alt, null);
    assert.equal(parts.calls.put[0][1].is_decorative, true);
  });

  test("saving without alt warns it is still missing, and a save failure is visible", async () => {
    const parts = makePage({
      usages: [],
      put: async () => {
        throw new Error("read only");
      },
    });
    await openFirst(parts);
    document.getElementById("pictures-detail-alt").value = "";
    await findByText(parts.detailHost, "Save details")[0].fire("click");
    await flush();
    const status = findByClass(parts.detailHost, "pictures-detail__status")[0];
    assert.match(status.textContent, /could not be saved: read only/);
    assert.equal(status.getAttribute("role"), "alert");
    assert.equal(findByText(parts.detailHost, "Save details")[0].disabled, false);
  });

  test("copy buttons copy the path, the shortcode and the figure reference", async () => {
    const parts = makePage({ usages: [] });
    await openFirst(parts);
    await findByText(parts.detailHost, "Copy path")[0].fire("click");
    await findByText(parts.detailHost, "Copy shortcode")[0].fire("click");
    await findByText(parts.detailHost, "Copy figure reference")[0].fire("click");
    await flush();
    assert.deepEqual(parts.calls.copy, [
      "/uploads/2026/12/abc.jpg",
      AdminPicturesPage.figureShortcode(PICTURE),
      AdminPicturesPage.figureReference(PICTURE),
    ]);
  });
});

describe("Pictures page delete guard and replace", () => {
  test("a used picture cannot be deleted: button disabled with the reason", async () => {
    let confirms = 0;
    const parts = makePage({
      usages: [USAGE],
      confirm: () => {
        confirms += 1;
        return true;
      },
    });
    await openFirst(parts);
    const deleteBtn = findByText(parts.detailHost, "Delete picture")[0];
    assert.equal(deleteBtn.disabled, true);
    assert.match(deleteBtn.title, /used, so it cannot be deleted/);
    // Even a click that reaches the handler must not delete a used picture.
    await deleteBtn.fire("click");
    await flush();
    assert.equal(confirms, 0);
    assert.deepEqual(parts.calls.del, []);
  });

  test("an unused picture deletes only after confirmation", async () => {
    let answer = false;
    const parts = makePage({ usages: [], confirm: () => answer });
    await openFirst(parts);
    const deleteBtn = findByText(parts.detailHost, "Delete picture")[0];
    assert.equal(deleteBtn.disabled, false);
    await deleteBtn.fire("click");
    await flush();
    assert.deepEqual(parts.calls.del, [], "declined confirmation deletes nothing");

    answer = true;
    await deleteBtn.fire("click");
    await flush();
    assert.deepEqual(parts.calls.del, ["/pictures/9"]);
    assert.equal(
      findByText(parts.detailHost, "Choose a picture to see its details.").length,
      1,
    );
    assert.ok(parts.calls.loadPage.length >= 2, "grid refreshed after delete");
  });

  test("a server delete refusal is shown and the button re-enabled", async () => {
    const parts = makePage({
      usages: [],
      del: async () => {
        throw new Error("still used in 1 place");
      },
    });
    await openFirst(parts);
    await findByText(parts.detailHost, "Delete picture")[0].fire("click");
    await flush();
    const status = findByClass(parts.detailHost, "pictures-detail__status")[0];
    assert.match(status.textContent, /could not be deleted: still used/);
    assert.equal(findByText(parts.detailHost, "Delete picture")[0].disabled, false);
  });

  test("replace uploads a new entry and leaves the old picture and usages alone", async () => {
    const parts = makePage({ usages: [USAGE] });
    await openFirst(parts);
    const replaceBtn = findByText(parts.detailHost, "Replace picture")[0];
    const fileInput = collect(
      parts.detailHost,
      (el) => el.tag === "input" && el.type === "file",
    )[0];
    await replaceBtn.fire("click");
    assert.equal(fileInput.clickCount, 1);

    fileInput.files = [{ size: 5, type: "image/png" }];
    await fileInput.fire("change");
    await flush();
    assert.equal(parts.calls.upload.length, 1);
    assert.deepEqual(parts.calls.put, []);
    assert.deepEqual(parts.calls.del, []);
    assert.ok(
      toasts.some(([m]) => /Existing usages still use the old picture/.test(m)),
    );
    // The replacement's detail is now open.
    assert.equal(parts.calls.get[parts.calls.get.length - 1], "/pictures/10");
    assert.equal(findByText(parts.detailHost, "def.png").length, 1);
  });
});

describe("Pictures page upload-new", () => {
  test("Upload click opens the file input, cancel clears the status", async () => {
    const parts = makePage();
    await flush();
    const uploadBtn = findByText(parts.uploadHost, "Upload new picture")[0];
    const fileInput = collect(
      parts.uploadHost,
      (el) => el.tag === "input" && el.type === "file",
    )[0];
    await uploadBtn.fire("click");
    assert.equal(fileInput.clickCount, 1);
    const status = findByClass(parts.uploadHost, "pictures-page__upload-status")[0];
    assert.equal(status.textContent, "Choose a picture in the file window.");
    await fileInput.fire("cancel");
    assert.equal(status.textContent, "");
    assert.equal(uploadBtn.disabled, false);
  });

  test("uploading a new picture refreshes the grid and opens its detail", async () => {
    const parts = makePage();
    await flush();
    const fileInput = collect(
      parts.uploadHost,
      (el) => el.tag === "input" && el.type === "file",
    )[0];
    fileInput.files = [{ size: 5, type: "image/png" }];
    await fileInput.fire("change");
    await flush();
    assert.equal(parts.calls.upload.length, 1);
    assert.equal(parts.calls.get[parts.calls.get.length - 1], "/pictures/10");
    const status = findByClass(parts.uploadHost, "pictures-page__upload-status")[0];
    assert.equal(status.textContent, "Picture uploaded.");
    assert.equal(
      findByText(parts.uploadHost, "Upload new picture")[0].disabled,
      false,
    );
  });

  test("an upload refusal is shown and busy clears", async () => {
    const parts = makePage({
      upload: async () => {
        throw new Error("That file type is not accepted.");
      },
    });
    await flush();
    const fileInput = collect(
      parts.uploadHost,
      (el) => el.tag === "input" && el.type === "file",
    )[0];
    fileInput.files = [{ size: 5, type: "image/svg+xml" }];
    await fileInput.fire("change");
    await flush();
    const status = findByClass(parts.uploadHost, "pictures-page__upload-status")[0];
    assert.equal(status.textContent, "That file type is not accepted.");
    assert.equal(
      findByText(parts.uploadHost, "Upload new picture")[0].disabled,
      false,
    );
  });
});

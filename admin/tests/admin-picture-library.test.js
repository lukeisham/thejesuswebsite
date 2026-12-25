// AdminPictureLibrary tests — the one upload client and the shared
// thumbnail grid/dialog. Runs the real script against a fake DOM.
// Run with: node --test admin/tests/admin-picture-library.test.js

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
const AdminPictureLibrary = require("../assets/js/admin-picture-library.js");

const PICTURE = {
  id: 9,
  image_path: "/uploads/2026/12/abc.jpg",
  thumb_path: "/uploads/2026/12/abc_thumb.jpg",
  display_path: "/uploads/2026/12/abc_720.jpg",
  width: 1200,
  height: 800,
  alt: "Registry alt",
  caption: "Registry caption",
  credit: "Registry credit",
  details: null,
  is_decorative: false,
  tags: "manuscript",
  content_hash: "hash-9",
  deduped: false,
};
const SECOND = Object.assign({}, PICTURE, {
  id: 10,
  image_path: "/uploads/2026/12/def.png",
  thumb_path: null,
  alt: null,
  caption: null,
  credit: null,
  is_decorative: true,
});

let document;
let toasts;

beforeEach(() => {
  document = makeDocument();
  global.document = document;
  toasts = [];
  global.showToast = (message, kind) => toasts.push([message, kind]);
});

afterEach(() => {
  delete global.document;
  delete global.showToast;
  delete global.AdminHttp;
  delete global.Admin;
});

function pageOf(items, extra) {
  return Object.assign(
    { items, total: items.length, page: 1, limit: 60, totalPages: 1 },
    extra || {},
  );
}

describe("normalisePicture / pictureFileName", () => {
  test("absent metadata stays null, so inherit is told apart from blank", () => {
    const value = AdminPictureLibrary.normalisePicture({
      id: 3,
      image_path: "/uploads/x.jpg",
      alt: "",
    });
    assert.deepEqual(value, {
      id: 3,
      image_path: "/uploads/x.jpg",
      thumb_path: null,
      display_path: null,
      width: null,
      height: null,
      alt: "",
      caption: null,
      credit: null,
      details: null,
      is_decorative: false,
      tags: null,
      content_hash: null,
      deduped: false,
    });
  });

  test("a full registry row round-trips every contract field", () => {
    assert.deepEqual(AdminPictureLibrary.normalisePicture(PICTURE), PICTURE);
    assert.equal(AdminPictureLibrary.pictureFileName(PICTURE), "abc.jpg");
    assert.equal(AdminPictureLibrary.pictureFileName({}), "");
    assert.equal(
      AdminPictureLibrary.ACCEPT,
      "image/jpeg,image/png,image/gif,image/webp",
    );
  });
});

describe("uploadProblem", () => {
  test("refuses no file, SVG/AVIF types and anything over 5 MB", () => {
    assert.match(AdminPictureLibrary.uploadProblem(null), /Choose a picture/);
    assert.match(
      AdminPictureLibrary.uploadProblem({ size: 10, type: "image/svg+xml" }),
      /not accepted/,
    );
    assert.match(
      AdminPictureLibrary.uploadProblem({ size: 10, type: "image/avif" }),
      /not accepted/,
    );
    assert.match(
      AdminPictureLibrary.uploadProblem({
        size: 6 * 1024 * 1024,
        type: "image/jpeg",
      }),
      /too large \(6\.0 MB\)\. The maximum is 5 MB/,
    );
    assert.equal(
      AdminPictureLibrary.uploadProblem({ size: 10, type: "image/webp" }),
      null,
    );
  });
});

describe("AdminPictureLibrary.upload", () => {
  test("sends the file itself as the raw binary body and resolves the reference", async () => {
    const file = { size: 123, type: "image/png", name: "x.png" };
    let request;
    global.AdminHttp = {
      request: async (url, options) => {
        request = { url, options };
        return { ok: true, status: 201, json: async () => PICTURE };
      },
    };
    const value = await AdminPictureLibrary.upload(file);
    assert.equal(request.url, "/api/uploads?name=x.png");
    assert.equal(request.options.method, "POST");
    assert.equal(request.options.body, file);
    assert.equal(request.options.headers["Content-Type"], "image/png");
    assert.deepEqual(value, PICTURE);
  });

  test("a server refusal rejects with the server's message, string or object", async () => {
    global.AdminHttp = {
      request: async () => ({
        ok: false,
        status: 415,
        json: async () => ({ error: "That file is not a picture." }),
      }),
    };
    await assert.rejects(
      AdminPictureLibrary.upload({ size: 1, type: "image/jpeg" }),
      /That file is not a picture\./,
    );
    global.AdminHttp = {
      request: async () => ({
        ok: false,
        status: 413,
        json: async () => ({ error: { message: "Too large." } }),
      }),
    };
    await assert.rejects(
      AdminPictureLibrary.upload({ size: 1, type: "image/jpeg" }),
      /Too large\./,
    );
    global.AdminHttp = {
      request: async () => ({
        ok: false,
        status: 500,
        json: async () => {
          throw new Error("not json");
        },
      }),
    };
    await assert.rejects(
      AdminPictureLibrary.upload({ size: 1, type: "image/jpeg" }),
      /Upload failed \(500\)/,
    );
  });

  test("a missing upload script is a visible error, not a silent failure", async () => {
    delete global.AdminHttp;
    await assert.rejects(
      AdminPictureLibrary.upload({ size: 1, type: "image/jpeg" }),
      /upload script is missing/,
    );
  });
});

describe("AdminPictureLibrary.fetchPage", () => {
  test("builds the registry query, skipping blanks and encoding values", async () => {
    let url;
    global.Admin = {
      api: {
        get: async (u) => {
          url = u;
          return pageOf([]);
        },
      },
    };
    await AdminPictureLibrary.fetchPage({
      page: 2,
      limit: 60,
      search: "a b&c",
      filter: "missing-alt",
      sort: "name",
      tag: "",
      contentType: "essays",
    });
    assert.equal(
      url,
      "/pictures?page=2&limit=60&search=a%20b%26c&filter=missing-alt&sort=name&contentType=essays",
    );
  });

  test("a missing admin script rejects with a visible reason", async () => {
    delete global.Admin;
    await assert.rejects(
      AdminPictureLibrary.fetchPage({ page: 1 }),
      /a script is missing/,
    );
  });
});

describe("AdminPictureLibrary.mount (grid)", () => {
  test("renders thumbnails with names and alt state, select mode chooses", async () => {
    const container = document.createElement("div");
    const chosen = [];
    const detailed = [];
    AdminPictureLibrary.mount(container, {
      mode: "select",
      loadPage: async () => pageOf([PICTURE, SECOND]),
      onSelect: (p) => chosen.push(p),
      onDetail: (p) => detailed.push(p),
    });
    await flush();
    const cells = findByClass(container, "pictures-library__cell");
    assert.equal(cells.length, 2);
    assert.equal(cells[0].getAttribute("aria-label"), "Choose abc.jpg");
    const img = collect(cells[0], (el) => el.tag === "img")[0];
    assert.equal(img.src, PICTURE.thumb_path);
    assert.equal(img.alt, "");
    assert.equal(findByText(container, "Registry alt").length, 1);
    assert.equal(findByText(container, "Decorative").length, 1);
    assert.equal(findByText(container, "Page 1 of 1 · 2 pictures").length, 1);

    await cells[1].fire("click");
    assert.equal(chosen.length, 1);
    assert.equal(chosen[0].id, 10);
    assert.equal(chosen[0].alt, null);
    assert.deepEqual(detailed, []);
  });

  test("detail mode opens detail and never selects", async () => {
    const container = document.createElement("div");
    const detailed = [];
    AdminPictureLibrary.mount(container, {
      mode: "detail",
      loadPage: async () => pageOf([PICTURE]),
      onSelect: () => assert.fail("detail mode must not select"),
      onDetail: (p) => detailed.push(p),
    });
    await flush();
    const cell = findByClass(container, "pictures-library__cell")[0];
    assert.equal(cell.getAttribute("aria-label"), "Open abc.jpg");
    await cell.fire("click");
    assert.equal(detailed[0].id, 9);
  });

  test("paging walks pages and disables the ends", async () => {
    const container = document.createElement("div");
    const paramsSeen = [];
    const grid = AdminPictureLibrary.mount(container, {
      mode: "select",
      loadPage: async (params) => {
        paramsSeen.push(Object.assign({}, params));
        return pageOf([PICTURE], {
          total: 61,
          page: params.page,
          totalPages: 2,
        });
      },
    });
    await flush();
    const prev = findByText(container, "Previous")[0];
    const next = findByText(container, "Next")[0];
    assert.equal(prev.disabled, true);
    assert.equal(next.disabled, false);

    await next.fire("click");
    await flush();
    assert.equal(grid.getState().page, 2);
    assert.equal(paramsSeen[paramsSeen.length - 1].page, 2);
    assert.equal(findByText(container, "Next")[0].disabled, true);
    assert.equal(findByText(container, "Previous")[0].disabled, false);

    await findByText(container, "Previous")[0].fire("click");
    await flush();
    assert.equal(grid.getState().page, 1);
  });

  test("filter, sort and record-type controls reload from page 1", async () => {
    const container = document.createElement("div");
    const paramsSeen = [];
    AdminPictureLibrary.mount(container, {
      loadPage: async (params) => {
        paramsSeen.push(Object.assign({}, params));
        return pageOf([PICTURE], { page: params.page, totalPages: 3 });
      },
    });
    await flush();

    const filter = findByIdSuffix(container, "-filter");
    filter.value = "missing-alt";
    await filter.fire("change");
    await flush();
    let last = paramsSeen[paramsSeen.length - 1];
    assert.equal(last.filter, "missing-alt");
    assert.equal(last.page, 1);

    const sort = findByIdSuffix(container, "-sort");
    sort.value = "name";
    await sort.fire("change");
    await flush();
    last = paramsSeen[paramsSeen.length - 1];
    assert.equal(last.sort, "name");

    const type = findByIdSuffix(container, "-type");
    type.value = "evidence";
    await type.fire("change");
    await flush();
    last = paramsSeen[paramsSeen.length - 1];
    assert.equal(last.contentType, "evidence");
  });

  test("search and tag inputs reload after the debounce", async () => {
    const container = document.createElement("div");
    const paramsSeen = [];
    AdminPictureLibrary.mount(container, {
      loadPage: async (params) => {
        paramsSeen.push(Object.assign({}, params));
        return pageOf([]);
      },
    });
    await flush();
    const search = findByIdSuffix(container, "-search");
    search.value = "  manuscript  ";
    await search.fire("input");
    const tag = findByIdSuffix(container, "-tag");
    tag.value = "codex";
    await tag.fire("input");
    await new Promise((resolve) => setTimeout(resolve, 320));
    await flush();
    const last = paramsSeen[paramsSeen.length - 1];
    assert.equal(last.search, "manuscript");
    assert.equal(last.tag, "codex");
    assert.equal(last.page, 1);
    assert.equal(
      findByText(container, "No pictures match. Upload one or clear the search.").length,
      1,
    );
  });

  test("a load failure is a visible alert and a toast, not an empty grid", async () => {
    const container = document.createElement("div");
    AdminPictureLibrary.mount(container, {
      loadPage: async () => {
        throw new Error("registry unavailable");
      },
    });
    await flush();
    const status = findByClass(container, "pictures-library__status--error")[0];
    assert.ok(status);
    assert.equal(status.getAttribute("role"), "alert");
    assert.match(status.textContent, /registry unavailable/);
    assert.equal(toasts.length, 1);
    assert.equal(toasts[0][1], "error");
  });

  test("setQuery drives the same controls the author sees", async () => {
    const container = document.createElement("div");
    const paramsSeen = [];
    const grid = AdminPictureLibrary.mount(container, {
      loadPage: async (params) => {
        paramsSeen.push(Object.assign({}, params));
        return pageOf([]);
      },
    });
    await flush();
    await grid.setQuery({ filter: "unused", sort: "oldest", search: "x" });
    const last = paramsSeen[paramsSeen.length - 1];
    assert.deepEqual(
      [last.filter, last.sort, last.search],
      ["unused", "oldest", "x"],
    );
    assert.equal(findByIdSuffix(container, "-filter").value, "unused");
    assert.equal(findByIdSuffix(container, "-search").value, "x");
  });
});

describe("AdminPictureLibrary.choose (dialog)", () => {
  test("choosing from the library resolves the reference and uploads nothing", async () => {
    let uploads = 0;
    const resultPromise = AdminPictureLibrary.choose({
      loadPage: async () => pageOf([PICTURE]),
      upload: async () => {
        uploads += 1;
        return SECOND;
      },
    });
    await flush();
    const cell = findByClass(document.body, "pictures-library__cell")[0];
    await cell.fire("click");
    assert.deepEqual(await resultPromise, PICTURE);
    assert.equal(uploads, 0);
    assert.equal(document.body.children.length, 0, "dialog removed");
  });

  test("cancel resolves null and removes the dialog", async () => {
    const resultPromise = AdminPictureLibrary.choose({
      loadPage: async () => pageOf([]),
    });
    await flush();
    await findByText(document.body, "Cancel")[0].fire("click");
    assert.equal(await resultPromise, null);
    assert.equal(document.body.children.length, 0);
  });

  test("Upload click opens the file input; cancelling the file window clears status and busy", async () => {
    const resultPromise = AdminPictureLibrary.choose({
      loadPage: async () => pageOf([]),
      upload: async () => PICTURE,
    });
    await flush();
    const uploadBtn = findByText(document.body, "Upload new picture")[0];
    const fileInput = collect(
      document.body,
      (el) => el.tag === "input" && el.type === "file",
    )[0];
    await uploadBtn.fire("click");
    assert.equal(fileInput.clickCount, 1);
    const status = findByClass(document.body, "pictures-dialog__status")[0];
    assert.equal(status.textContent, "Choose a picture in the file window.");

    await fileInput.fire("cancel");
    assert.equal(status.textContent, "");
    assert.equal(uploadBtn.disabled, false);
    assert.equal(uploadBtn.textContent, "Upload new picture");

    await findByText(document.body, "Cancel")[0].fire("click");
    assert.equal(await resultPromise, null);
  });

  test("uploading through the file input resolves the registered picture", async () => {
    const file = { size: 5, type: "image/jpeg" };
    const resultPromise = AdminPictureLibrary.choose({
      loadPage: async () => pageOf([]),
      upload: async (f) => {
        assert.equal(f, file);
        return PICTURE;
      },
    });
    await flush();
    const fileInput = collect(
      document.body,
      (el) => el.tag === "input" && el.type === "file",
    )[0];
    fileInput.files = [file];
    await fileInput.fire("change");
    assert.deepEqual(await resultPromise, PICTURE);
    assert.equal(document.body.children.length, 0);
  });

  test("an upload refusal stays in the dialog with the reason and busy cleared", async () => {
    const resultPromise = AdminPictureLibrary.choose({
      loadPage: async () => pageOf([]),
      upload: async () => {
        throw new Error("That file type is not accepted.");
      },
    });
    await flush();
    const fileInput = collect(
      document.body,
      (el) => el.tag === "input" && el.type === "file",
    )[0];
    fileInput.files = [{ size: 5, type: "image/svg+xml" }];
    await fileInput.fire("change");
    await flush();
    const status = findByClass(document.body, "pictures-dialog__status")[0];
    assert.equal(status.textContent, "That file type is not accepted.");
    const uploadBtn = findByText(document.body, "Upload new picture")[0];
    assert.equal(uploadBtn.disabled, false);
    assert.equal(document.body.children.length, 1, "dialog still open");

    await findByText(document.body, "Cancel")[0].fire("click");
    assert.equal(await resultPromise, null);
  });

  test("dropping a file uploads through the same door", async () => {
    const file = { size: 5, type: "image/png" };
    const resultPromise = AdminPictureLibrary.choose({
      loadPage: async () => pageOf([]),
      upload: async (f) => {
        assert.equal(f, file);
        return SECOND;
      },
    });
    await flush();
    const dialog = findByClass(document.body, "pictures-dialog")[0];
    await dialog.fire("drop", { dataTransfer: { files: [file] } });
    assert.equal((await resultPromise).id, 10);
  });
});

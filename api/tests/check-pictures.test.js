// Picture linter tests: audit and check findings, the approval refusal
// on every writing mode, and register, apply and regenerate against a
// fixture database and a temporary uploads root. Nothing here touches a
// real database or a real uploads folder.

const { test, describe, beforeEach, afterEach } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const os = require("os");
const path = require("path");
const sharp = require("sharp");
const { createTestDb } = require("./helpers/db");

const configPath = require.resolve("../config");
require.cache[configPath] = {
  id: configPath,
  filename: configPath,
  loaded: true,
  exports: createTestDb(),
};
const { checkPictures } = require("../scripts/check-pictures");
const pictureModel = require("../models/picture.model");

let db;
let uploadsRoot;
const quiet = () => {};

async function writePicture(storedPath, width = 100, height = 50) {
  const file = path.join(uploadsRoot, storedPath.replace(/^\/uploads\//, ""));
  fs.mkdirSync(path.dirname(file), { recursive: true });
  await sharp({ create: { width, height, channels: 3, background: { r: 3, g: 4, b: 5 } } })
    .jpeg()
    .toFile(file);
}

function writeFile(storedPath, contents = "bytes") {
  const file = path.join(uploadsRoot, storedPath.replace(/^\/uploads\//, ""));
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, contents);
}

function exists(storedPath) {
  return fs.existsSync(path.join(uploadsRoot, storedPath.replace(/^\/uploads\//, "")));
}

function run(mode, extra = {}) {
  return checkPictures({ database: db, uploadsRoot, mode, log: quiet, ...extra });
}

beforeEach(() => {
  db = createTestDb();
  uploadsRoot = fs.mkdtempSync(path.join(os.tmpdir(), "check-pictures-"));
});

afterEach(() => {
  fs.rmSync(uploadsRoot, { recursive: true, force: true });
});

describe("check-pictures audit and check", () => {
  test("names orphan, unregistered, missing and external references", async () => {
    await writePicture("/uploads/2026/01/orphan.jpg");
    await writePicture("/uploads/2026/01/unregistered.jpg");
    db.prepare(
      "INSERT INTO blog_posts (slug, blog_title, blog_thumbnail, hero_image) VALUES (?, ?, ?, ?)",
    ).run("post", "Post", "/uploads/2026/01/unregistered.jpg", "https://example.com/hero.jpg");
    db.prepare(
      "INSERT INTO news_articles (slug, news_article_title, news_article_thumbnail) VALUES (?, ?, ?)",
    ).run("news", "News", "/uploads/2026/01/gone.jpg");

    const audit = await run("audit");
    assert.equal(audit.exitCode, 0);
    assert.deepEqual(audit.findings.orphan_files, ["/uploads/2026/01/orphan.jpg"]);
    assert.equal(audit.findings.unregistered_references.length, 2);
    assert.equal(audit.findings.missing_reference_files.length, 1);
    // The seeded site settings carry their own external references, so
    // the hero is named among them rather than counted exactly.
    assert.ok(
      audit.findings.external_references.some(
        (usage) => usage.path === "https://example.com/hero.jpg",
      ),
    );

    const check = await run("check");
    assert.equal(check.exitCode, 1);
  });

  test("a registered picture no usage names is reported, and no mode removes it", async () => {
    await writePicture("/uploads/2026/01/replaced.jpg");
    const picture = pictureModel.createPicture(
      { image_path: "/uploads/2026/01/replaced.jpg", alt: "Alt", content_hash: "replaced" },
      db,
    );

    const audit = await run("audit");
    assert.deepEqual(audit.findings.unused_pictures, [
      { id: picture.id, path: "/uploads/2026/01/replaced.jpg" },
    ]);
    assert.deepEqual(audit.findings.orphan_files, []);

    const check = await run("check");
    assert.equal(check.counts.unused_pictures, 1);
    assert.equal(check.exitCode, 0);

    await run("apply", { approved: true });
    assert.ok(exists("/uploads/2026/01/replaced.jpg"));
    assert.ok(pictureModel.getPicture(picture.id, db));
  });

  // The uploads folder is kept in git by a placeholder, which no record names.
  test("a dot file is not an upload: it is never an orphan and apply keeps it", async () => {
    writeFile("/uploads/.gitkeep", "");

    const audit = await run("audit");
    assert.deepEqual(audit.findings.orphan_files, []);
    await run("apply", { approved: true });
    assert.equal(exists("/uploads/.gitkeep"), true);
  });

  test("metadata gaps and duplicate hashes are warnings, not failures", async () => {
    await writePicture("/uploads/2026/01/a.jpg");
    await writePicture("/uploads/2026/01/a_thumb.jpg", 80, 40);
    await writePicture("/uploads/2026/01/b.jpg");
    await writePicture("/uploads/2026/01/b_thumb.jpg", 80, 40);
    for (const name of ["a", "b"]) {
      pictureModel.createPicture(
        {
          image_path: `/uploads/2026/01/${name}.jpg`,
          thumb_path: `/uploads/2026/01/${name}_thumb.jpg`,
          width: 100,
          height: 50,
          content_hash: "same-bytes",
        },
        db,
      );
    }
    const check = await run("check");
    assert.equal(check.counts.missing_alt, 2);
    assert.equal(check.counts.duplicate_content_hashes, 1);
    assert.equal(check.exitCode, 0);
  });

  test("an invalid figure node breaks the check", async () => {
    await writePicture("/uploads/2026/01/fig.jpg");
    pictureModel.createPicture(
      { image_path: "/uploads/2026/01/fig.jpg", alt: "Alt", content_hash: "fig" },
      db,
    );
    const document = {
      version: 1,
      blocks: [
        { type: "figure", pictureId: null, src: "/uploads/2026/01/fig.jpg", align: "centre" },
      ],
    };
    db.prepare(
      "INSERT INTO blog_posts (slug, blog_title, blog_content) VALUES (?, ?, ?)",
    ).run("post", "Post", JSON.stringify(document));
    const check = await run("check");
    assert.equal(check.counts.invalid_figures, 1);
    assert.equal(check.exitCode, 1);
  });

  test("a body that is not a document breaks the check", async () => {
    db.prepare(
      "INSERT INTO blog_posts (slug, blog_title, blog_content) VALUES (?, ?, ?)",
    ).run("post", "Post", 'Inline [figure src="/uploads/2026/01/fig.jpg"] here.');
    const check = await run("check");
    assert.equal(check.counts.invalid_figures, 1);
    assert.match(check.findings.invalid_figures[0].problem, /not valid JSON/);
    assert.equal(check.exitCode, 1);
  });
});

describe("check-pictures writing modes", () => {
  test("register, apply and regenerate refuse without approval", async () => {
    await writePicture("/uploads/2026/01/orphan.jpg");
    for (const mode of ["register", "apply", "regenerate-derivatives"]) {
      const report = await run(mode);
      assert.equal(report.refused, true, mode);
      assert.equal(report.exitCode, 2, mode);
    }
    assert.ok(exists("/uploads/2026/01/orphan.jpg"));
    assert.equal(db.prepare("SELECT COUNT(*) AS n FROM pictures").get().n, 0);
  });

  test("register registers files and references, backfills metadata, then is idempotent", async () => {
    await writePicture("/uploads/2026/01/used.jpg", 900, 450);
    await writePicture("/uploads/2026/01/used_thumb.jpg", 80, 40);
    await writePicture("/uploads/2026/01/used_720.jpg", 720, 360);
    await writePicture("/uploads/2026/01/orphan.jpg");
    db.prepare(
      "INSERT INTO evidence (title, slug, image, image_alt, image_caption) VALUES (?, ?, ?, ?, ?)",
    ).run("Evidence", "evidence", "/uploads/2026/01/used.jpg", "Canonical alt", "A caption");

    const dry = await run("register", { approved: true, dryRun: true });
    assert.equal(dry.changed.registered.length, 2);
    assert.equal(dry.changed.metadata_backfilled.length, 1);
    assert.equal(db.prepare("SELECT COUNT(*) AS n FROM pictures").get().n, 0);

    const first = await run("register", { approved: true });
    assert.equal(first.changed.registered.length, 2);
    const used = pictureModel.findPictureByPath("/uploads/2026/01/used.jpg", db);
    assert.equal(used.alt, "Canonical alt");
    assert.equal(used.caption, "A caption");
    assert.equal(used.thumb_path, "/uploads/2026/01/used_thumb.jpg");
    assert.equal(used.display_path, "/uploads/2026/01/used_720.jpg");
    assert.ok(used.content_hash);
    assert.ok(pictureModel.findPictureByPath("/uploads/2026/01/orphan.jpg", db));

    const second = await run("register", { approved: true });
    assert.equal(second.changed.registered.length, 0);
    assert.equal(second.changed.metadata_backfilled.length, 0);
  });

  test("apply removes orphans, stamps pictureId, then is idempotent", async () => {
    await writePicture("/uploads/2026/01/used.jpg");
    const picture = pictureModel.createPicture(
      {
        image_path: "/uploads/2026/01/used.jpg",
        thumb_path: null,
        alt: "Alt",
        content_hash: "used",
      },
      db,
    );
    writeFile("/uploads/2026/01/leftover.txt");
    const document = {
      version: 1,
      blocks: [{ type: "figure", pictureId: null, src: "/uploads/2026/01/used.jpg" }],
    };
    db.prepare(
      "INSERT INTO blog_posts (slug, blog_title, blog_content) VALUES (?, ?, ?)",
    ).run("post", "Post", JSON.stringify(document));

    const first = await run("apply", { approved: true });
    assert.deepEqual(first.changed.orphans_removed, ["/uploads/2026/01/leftover.txt"]);
    assert.equal(exists("/uploads/2026/01/leftover.txt"), false);
    assert.equal(first.changed.picture_ids_stamped.length, 1);
    const stored = JSON.parse(
      db.prepare("SELECT blog_content FROM blog_posts WHERE slug = 'post'").get().blog_content,
    );
    assert.equal(stored.blocks[0].pictureId, picture.id);

    const second = await run("apply", { approved: true });
    assert.equal(second.changed.orphans_removed.length, 0);
    assert.equal(second.changed.picture_ids_stamped.length, 0);
  });

  test("an unreadable body blocks orphan cleanup", async () => {
    writeFile("/uploads/2026/01/leftover.txt");
    db.prepare(
      "INSERT INTO blog_posts (slug, blog_title, blog_content) VALUES (?, ?, ?)",
    ).run("post", "Post", "{not json");
    const report = await run("apply", { approved: true });
    assert.equal(report.refused, true);
    assert.ok(exists("/uploads/2026/01/leftover.txt"));
  });

  test("regenerate rebuilds missing derivatives, then is idempotent", async () => {
    await writePicture("/uploads/2026/01/wide.jpg", 1000, 500);
    const picture = pictureModel.createPicture(
      {
        image_path: "/uploads/2026/01/wide.jpg",
        width: 1000,
        height: 500,
        alt: "Alt",
        content_hash: "wide",
      },
      db,
    );

    const dry = await run("regenerate-derivatives", { approved: true, dryRun: true });
    assert.equal(dry.changed.regenerated.length, 1);
    assert.equal(pictureModel.getPicture(picture.id, db).thumb_path, null);

    const first = await run("regenerate-derivatives", { approved: true });
    assert.equal(first.changed.regenerated.length, 1);
    const after = pictureModel.getPicture(picture.id, db);
    assert.ok(after.thumb_path && exists(after.thumb_path));
    assert.ok(after.display_path && exists(after.display_path));
    assert.equal(after.image_path, "/uploads/2026/01/wide.jpg");

    const second = await run("regenerate-derivatives", { approved: true });
    assert.equal(second.changed.regenerated.length, 0);
  });

  test("regenerate cuts a 720 px display copy from a tall legacy main copy, leaving the main file unchanged", async () => {
    await writePicture("/uploads/2026/01/tall.jpg", 800, 1600);
    await writePicture("/uploads/2026/01/tall_thumb.jpg", 40, 80);
    const picture = pictureModel.createPicture(
      {
        image_path: "/uploads/2026/01/tall.jpg",
        thumb_path: "/uploads/2026/01/tall_thumb.jpg",
        width: 800,
        height: 1600,
        alt: "Alt",
        content_hash: "tall",
      },
      db,
    );
    const mainBytes = fs.readFileSync(path.join(uploadsRoot, "2026/01/tall.jpg"));

    const report = await run("regenerate-derivatives", { approved: true });
    assert.deepEqual(report.changed.failed, []);
    assert.equal(report.changed.regenerated.length, 1);
    const after = pictureModel.getPicture(picture.id, db);
    assert.equal(after.display_path, "/uploads/2026/01/tall_720.jpg");
    const copy = await sharp(path.join(uploadsRoot, "2026/01/tall_720.jpg")).metadata();
    assert.equal(copy.width, 720);
    assert.deepEqual(fs.readFileSync(path.join(uploadsRoot, "2026/01/tall.jpg")), mainBytes);
    assert.equal(after.image_path, "/uploads/2026/01/tall.jpg");
  });

  test("a legacy width from before EXIF rotation is no display-copy gap", async () => {
    const file = path.join(uploadsRoot, "2026/01/turned.jpg");
    fs.mkdirSync(path.dirname(file), { recursive: true });
    await sharp({ create: { width: 1000, height: 500, channels: 3, background: { r: 3, g: 4, b: 5 } } })
      .jpeg()
      .withMetadata({ orientation: 6 })
      .toFile(file);
    await writePicture("/uploads/2026/01/turned_thumb.jpg");
    pictureModel.createPicture(
      {
        image_path: "/uploads/2026/01/turned.jpg",
        thumb_path: "/uploads/2026/01/turned_thumb.jpg",
        width: 1000,
        height: 500,
        alt: "Alt",
        content_hash: "turned",
      },
      db,
    );

    const audit = await run("audit");
    assert.deepEqual(audit.findings.missing_derivatives, []);
    const regenerated = await run("regenerate-derivatives", { approved: true });
    assert.deepEqual(regenerated.changed.failed, []);
  });

  test("register stores the size of a turned picture as a browser draws it", async () => {
    const file = path.join(uploadsRoot, "2026/01/turned.jpg");
    fs.mkdirSync(path.dirname(file), { recursive: true });
    await sharp({ create: { width: 100, height: 50, channels: 3, background: { r: 3, g: 4, b: 5 } } })
      .jpeg()
      .withMetadata({ orientation: 6 })
      .toFile(file);

    await run("register", { approved: true });
    const [picture] = pictureModel.listPictures({ page: 1, limit: 10, database: db }).items;
    assert.equal(picture.width, 50);
    assert.equal(picture.height, 100);
  });
});

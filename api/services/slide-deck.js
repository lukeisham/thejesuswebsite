// Makes the PowerPoint file of a slide collection from the slides in its page,
// which hold the only list of the works. services/collection-page-writer.js calls
// it after it writes the page (setup/ARCHITECTURE/collections.md row 15).

const path = require("node:path");
const PptxGenJS = require("pptxgenjs");

const FRONTEND = path.resolve(__dirname, "..", "..", "frontend");
const SITE = "https://thejesuswebsite.org";

// Colours of frontend/assets/css/base/variables.css. Georgia comes with Office;
// the site's own fonts do not.
const FONT = "Georgia";
const C = {
  text1: "2C2522", text2: "5C524A", background1: "FFFFFF", background2: "F1EDE4",
  accent2: "B8976A", accent4: "7A7066",
};

const unescape = (text) =>
  text.replace(/&quot;/g, '"').replace(/&#x27;/g, "'").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&");

function field(slideHtml, pattern) {
  const found = slideHtml.match(pattern);
  if (!found) throw new Error(`a slide has no ${pattern}`);
  return unescape(found[1]);
}

function readSlides(pageHtml) {
  return pageHtml.split('<article class="slide">').slice(1).map((slide) => {
    const text = (name) => field(slide, new RegExp(`class="slide__${name}"[^>]*>([^<]*)<`));
    return {
      image: field(slide, /<img src="([^"]+)"/),
      alt: field(slide, /alt="([^"]+)"/),
      width: Number(field(slide, / width="(\d+)"/)),
      height: Number(field(slide, / height="(\d+)"/)),
      href: field(slide, /class="slide__link" href="([^"]+)"/),
      title: text("title"), artist: text("artist"), medium: text("medium"),
      label: text("label"), link: text("link"), verses: text("verses"), credit: text("credit"),
    };
  });
}

/**
 * @param {string} html - The text of the slide page.
 * @returns {Promise<Buffer>} The .pptx file.
 */
async function buildSlideDeck(html) {
  const pres = new PptxGenJS();
  pres.layout = "LAYOUT_WIDE";
  pres.title = field(html, /<h1>([^<]+)<\/h1>/);
  pres.author = "The Jesus Website";
  pres.theme = { headFontFace: FONT, bodyFontFace: FONT };

  const TEXT_X = 7.35;
  const TEXT_W = 5.45;
  const placeholder = (name, type, y, h, fontSize, color, valign = "top") => ({
    placeholder: { options: { name, type, x: TEXT_X, y, w: TEXT_W, h, fontSize, color, valign, align: "left", margin: 0 }, text: "" },
  });
  pres.defineSlideMaster({
    title: "Picture and record",
    background: { color: C.background1 },
    objects: [
      { rect: { x: 0, y: 0, w: 6.85, h: 7.5, fill: { color: C.background2 } } },
      { line: { x: TEXT_X, y: 4.15, w: TEXT_W, h: 0, line: { color: C.accent2, width: 1.5 } } },
      placeholder("title", "title", 0.5, 2.35, 34, C.text1, "bottom"),
      placeholder("artist", "body", 3.0, 0.85, 18, C.text2),
      placeholder("record", "body", 4.4, 1.6, 18, C.text2),
      placeholder("credit", "body", 6.35, 0.6, 11, C.accent4, "bottom"),
    ],
  });

  pres.addSection({ title: "Works" });
  for (const work of readSlides(html)) {
    const slide = pres.addSlide({ masterName: "Picture and record", sectionTitle: "Works" });
    const scale = Math.min(5.85 / work.width, 6.5 / work.height);
    const w = work.width * scale;
    const h = work.height * scale;
    slide.addImage({
      path: path.join(FRONTEND, work.image), altText: work.alt, objectName: work.title,
      x: (6.85 - w) / 2, y: (7.5 - h) / 2, w, h,
    });
    slide.addText(work.title, { placeholder: "title" });
    slide.addText([{ text: work.artist, options: { breakLine: true } }, { text: work.medium }], { placeholder: "artist" });
    slide.addText(
      [
        { text: work.label, options: { fontSize: 14, color: C.accent4, breakLine: true } },
        { text: work.link, options: { hyperlink: { url: SITE + work.href }, breakLine: true } },
        { text: work.verses, options: { fontSize: 16 } },
      ],
      { placeholder: "record" },
    );
    slide.addText([{ text: work.credit, options: { breakLine: true } }, { text: "thejesuswebsite.org" }], { placeholder: "credit" });
  }

  return pres.write({ outputType: "nodebuffer" });
}

module.exports = { buildSlideDeck };

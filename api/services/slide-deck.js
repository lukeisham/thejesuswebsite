// Makes the PowerPoint file of a slide show from its picture slides.
// services/collection-deck-writer.js calls it and decides which shows get one.

const path = require("node:path");
const PptxGenJS = require("pptxgenjs");

const ROOT = path.resolve(__dirname, "..", "..");
// nginx serves /uploads/ from public/, and every other path from frontend/.
const pictureFile = (address) => path.join(ROOT, address.startsWith("/uploads/") ? "public" : "frontend", address);
const SITE = "https://thejesuswebsite.org";

// Colours of frontend/assets/css/base/variables.css. Georgia comes with Office;
// the site's own fonts do not.
const FONT = "Georgia";
const C = {
  text1: "2C2522", text2: "5C524A", background1: "FFFFFF", background2: "F1EDE4",
  accent2: "B8976A", accent4: "7A7066",
};

/**
 * @param {{ title: string, slides: object[] }} show - Each slide holds image,
 *   alt, width, height and its words; `record` ({title, url}) is optional.
 * @returns {Promise<Buffer>} The .pptx file.
 */
async function buildSlideDeck({ title, slides }) {
  const pres = new PptxGenJS();
  pres.layout = "LAYOUT_WIDE";
  pres.title = title;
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
  for (const work of slides) {
    const slide = pres.addSlide({ masterName: "Picture and record", sectionTitle: "Works" });
    const scale = Math.min(5.85 / work.width, 6.5 / work.height);
    const w = work.width * scale;
    const h = work.height * scale;
    slide.addImage({
      path: pictureFile(work.image), altText: work.alt, objectName: work.title,
      x: (6.85 - w) / 2, y: (7.5 - h) / 2, w, h,
    });
    slide.addText(work.title, { placeholder: "title" });
    slide.addText([{ text: work.artist, options: { breakLine: true } }, { text: work.medium }], { placeholder: "artist" });
    slide.addText(
      [
        { text: work.label, options: { fontSize: 14, color: C.accent4, breakLine: true } },
        ...(work.record
          ? [{ text: work.record.title, options: { hyperlink: { url: SITE + work.record.url }, breakLine: true } }]
          : []),
        { text: work.verses, options: { fontSize: 16 } },
      ],
      { placeholder: "record" },
    );
    slide.addText([{ text: work.credit, options: { breakLine: true } }, { text: "thejesuswebsite.org" }], { placeholder: "credit" });
  }

  return pres.write({ outputType: "nodebuffer" });
}

module.exports = { buildSlideDeck };

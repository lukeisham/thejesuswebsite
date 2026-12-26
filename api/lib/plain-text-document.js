// Turns plain text into the body document of lib/rich-text-document.js, and
// says when a stored body can be replaced that way without loss.
// scripts/agent.js is the one caller.

const HEADING_MARK = "## ";
const HEADING_LEVEL = 2;

const textContent = (text) => [{ type: "text", text }];

/**
 * A blank line ends a paragraph. A line that starts "## " is a heading.
 *
 * @param {string} text
 * @returns {{version: number, blocks: object[]}}
 */
function documentFromPlainText(text) {
  const blocks = [];
  let lines = [];
  const endParagraph = () => {
    if (lines.length) blocks.push({ type: "paragraph", content: textContent(lines.join(" ")) });
    lines = [];
  };
  for (const line of text.split(/\r?\n/).map((raw) => raw.trim())) {
    if (line.startsWith(HEADING_MARK)) {
      endParagraph();
      blocks.push({
        type: "heading",
        level: HEADING_LEVEL,
        content: textContent(line.slice(HEADING_MARK.length).trim()),
      });
    } else if (line) {
      lines.push(line);
    } else {
      endParagraph();
    }
  }
  endParagraph();
  if (!blocks.length) blocks.push({ type: "paragraph", content: [] });
  return { version: 1, blocks };
}

const isPlainBlock = (block) =>
  (block.type === "paragraph" || (block.type === "heading" && block.level === HEADING_LEVEL)) &&
  block.content.every((node) => node.type === "text" && !node.marks?.length);

/**
 * @param {string|object|null} body - A stored body, as the admin routes send it.
 * @returns {boolean} True when plain text holds everything in the body.
 */
function isPlainDocument(body) {
  if (body === null || body === undefined || body === "") return true;
  const document = typeof body === "string" ? JSON.parse(body) : body;
  return document.blocks.every(isPlainBlock);
}

module.exports = { documentFromPlainText, isPlainDocument };

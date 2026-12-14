/**
 * Turns a `[video]` shortcode into a click-to-play YouTube box. Nothing is
 * requested from YouTube until the visitor presses the button, so the press is
 * the consent. The rules shared with other files are in
 * setup/ARCHITECTURE/video-embed.md.
 *
 * @module utils/video-embed
 */

// excerpt.js strips the same marker from list summaries.
const VIDEO_SHORTCODE = /^\[video id="([A-Za-z0-9_-]{11})" title="([^"]+)"\]$/;

// Both page policies must allow this origin in frame-src, or the player is
// blank in production only.
const PLAYER_ORIGIN = "https://www.youtube-nocookie.com";

/**
 * Replace each paragraph that holds only a `[video]` shortcode with a play box.
 * Call it after the body HTML is in the page. It reads textContent and builds
 * elements, so no shortcode text is ever parsed as HTML.
 *
 * @param {Element|null} container - The element that holds the rendered body.
 * @returns {void}
 */
export function embedVideos(container) {
  if (!container) {
    console.warn("embedVideos: no container, videos not embedded");
    return;
  }

  for (const paragraph of container.querySelectorAll("p")) {
    const text = paragraph.textContent.trim();
    const match = VIDEO_SHORTCODE.exec(text);
    if (match) {
      paragraph.replaceWith(createPlayBox(match[1], match[2]));
    } else if (text.includes("[video ")) {
      console.warn("embedVideos: shortcode left as text", text);
    }
  }
}

function createPlayBox(id, title) {
  const box = document.createElement("div");
  box.className = "video-embed";

  const button = document.createElement("button");
  button.type = "button";
  button.className = "video-embed__play";

  const label = document.createElement("span");
  label.className = "video-embed__title";
  label.textContent = `Play video: ${title}`;

  const note = document.createElement("span");
  note.className = "video-embed__note";
  note.textContent = "Loads the player from YouTube";

  button.append(label, note);
  button.addEventListener("click", () => {
    const player = createPlayer(id, title);
    box.replaceChildren(player);
    player.focus();
  });
  box.append(button);
  return box;
}

function createPlayer(id, title) {
  const player = document.createElement("iframe");
  player.src = `${PLAYER_ORIGIN}/embed/${id}?autoplay=1`;
  player.title = title;
  player.allow = "autoplay; encrypted-media; picture-in-picture";
  player.allowFullscreen = true;
  // YouTube refuses to play when it receives no referrer.
  player.referrerPolicy = "strict-origin-when-cross-origin";
  return player;
}

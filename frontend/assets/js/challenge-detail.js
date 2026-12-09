/**
 * Challenge detail page: fetch challenge by slug, render title, body,
 * and linked response cards at page bottom.
 * Supports both popular and academic challenge types.
 *
 * @module challenge-detail
 */

import {
  getChallengeBySlug,
  getAcademicChallengeBySlug,
  getResponses,
} from "./api.js";
import { getSegment } from "./utils/router.js";
import { requireNode } from "./utils/template-nodes.js";
import { setSEO } from "./seo.js";
import { html, raw } from "./utils/templates.js";
import { showToast } from "./utils/toasts.js";
import { parseContentBody } from "./utils/content-markers.js";
import { numberFigures } from "./utils/figures.js";
import { formatMlaCitation } from "./utils/mla.js";

// ─── DOM refs (cached — JS-6) ───────────────────────────────────────────────
// requireNode warns for an id the template dropped; the `if ($node)` guards below
// then keep the rest of the page rendering.

const $skeleton = requireNode("skeleton-state", "challenge-detail");
const $error = requireNode("error-state", "challenge-detail");
const $empty = requireNode("empty-state", "challenge-detail");
const $content = requireNode("challenge-content", "challenge-detail");
const $h1 = requireNode("page-h1", "challenge-detail");
const $breadcrumbs = requireNode("breadcrumbs", "challenge-detail");

const $title = requireNode("challenge-title", "challenge-detail");
const $picture = requireNode("challenge-picture", "challenge-detail");
const $body = requireNode("challenge-body", "challenge-detail");
const $responses = requireNode("challenge-responses", "challenge-detail");
const $responsesList = requireNode("challenge-responses-list", "challenge-detail");
const $references = requireNode("challenge-references", "challenge-detail");
const $referencesList = requireNode("challenge-references-list", "challenge-detail");

// ─── Determine challenge type from URL ───────────────────────────────────────

function getChallengeType() {
  // URL pattern: /debate/{type}-challenges/{slug}
  // getSegment(1) is e.g. 'popular-challenges' or 'academic-challenges'
  const typeSegment = getSegment(1);
  if (typeSegment === "academic-challenges") return "academic";
  return "popular";
}

function getSlugFromUrl() {
  const segment = getSegment(2);
  if (!segment) {
    showError("No challenge specified.");
    return null;
  }
  return segment;
}

// ─── State helpers ───────────────────────────────────────────────────────────

function showSkeleton() {
  if ($skeleton) $skeleton.hidden = false;
  if ($error) $error.hidden = true;
  if ($empty) $empty.hidden = true;
  if ($content) $content.hidden = true;
}

function hideSkeleton() {
  if ($skeleton) $skeleton.hidden = true;
}

function showError(message) {
  hideSkeleton();
  if ($error) {
    $error.hidden = false;
    const msg = $error.querySelector(".error-state__message");
    if (msg) msg.textContent = message;
  }
  if ($empty) $empty.hidden = true;
  if ($content) $content.hidden = true;
}

function showEmpty() {
  hideSkeleton();
  if ($error) $error.hidden = true;
  if ($empty) $empty.hidden = false;
  if ($content) $content.hidden = true;
}

function showContent() {
  hideSkeleton();
  if ($error) $error.hidden = true;
  if ($empty) $empty.hidden = true;
  if ($content) $content.hidden = false;
}

// ─── Render functions ────────────────────────────────────────────────────────

function renderBreadcrumbs(challenge) {
  if (!$breadcrumbs) return;

  const isAcademic = getChallengeType() === "academic";
  const sectionLabel = isAcademic
    ? "Academic Challenges"
    : "Popular Challenges";
  const sectionHref = isAcademic
    ? "/debate/academic-challenges.html"
    : "/debate/popular-challenges.html";

  $breadcrumbs.innerHTML = html`
    <span class="breadcrumb-item"><a href="/">Home</a></span>
    <span class="breadcrumb-separator">/</span>
    <span class="breadcrumb-item"><a href="/debate/">Debate</a></span>
    <span class="breadcrumb-separator">/</span>
    <span class="breadcrumb-item"
      ><a href="${sectionHref}">${sectionLabel}</a></span
    >
    <span class="breadcrumb-separator">/</span>
    <span class="breadcrumb-item current">${challenge.title}</span>
  `;
}

function renderHeader(challenge) {
  if ($title) $title.textContent = challenge.title || "Untitled Challenge";
}

function renderPicture(challenge) {
  if (!$picture) return;

  if (!challenge.challenge_picture) {
    $picture.hidden = true;
    $picture.innerHTML = "";
    return;
  }

  const caption = challenge.challenge_picture_caption || "";
  $picture.innerHTML = `<figure>
      <img src="${html`${challenge.challenge_picture}`}" alt="${html`${challenge.challenge_picture_alt || ""}`}" loading="lazy" />
      ${caption ? `<figcaption>${html`${caption}`}</figcaption>` : ""}
    </figure>`;
  $picture.hidden = false;
}

function renderBodyContent(challenge) {
  if (!$body) return;

  if (!challenge.body) {
    $body.innerHTML = "";
    return;
  }

  $body.innerHTML = parseContentBody(challenge.body, {
    mlaSources: challenge.mla_sources || [],
    identifiers: challenge.identifiers || [],
    citationStyle: "superscript",
    useMarkdown: true,
  });

  // numberFigures runs over #challenge-content (not just #challenge-body) so
  // the picture — rendered just above, inside the same container — and any
  // inline [figure] shortcodes in the body share one continuous Fig. N
  // sequence. numberFigures resets its counter on every call, so calling it
  // separately on #challenge-picture as well would restart the body's
  // figures at Fig. 1 too.
  numberFigures($content);
}

function renderReferences(challenge) {
  if (
    !challenge.bibliography ||
    !Array.isArray(challenge.bibliography) ||
    challenge.bibliography.length === 0
  ) {
    if ($references) $references.hidden = true;
    return;
  }

  const citations = challenge.bibliography
    .map(formatMlaCitation)
    .filter(Boolean);

  if (citations.length === 0) {
    if ($references) $references.hidden = true;
    return;
  }

  if ($references) $references.hidden = false;
  if ($referencesList) {
    $referencesList.innerHTML = citations
      .map((citation, i) => {
        const ref = challenge.bibliography[i];
        return ref && ref.id
          ? html`<li id="mla-${ref.id}">${raw(citation)}</li>`
          : html`<li>${raw(citation)}</li>`;
      })
      .join("");
  }
}

/**
 * Response dates are free text (for example "Spring 2020"). Text that does not
 * parse as a date is shown as written.
 *
 * @param {string} value
 * @returns {string}
 */
function formatResponseDate(value) {
  if (!value) return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleDateString("en-GB", {
    year: "numeric",
    month: "long",
    day: "numeric",
  });
}

function renderResponseCard(response) {
  const responseUrl = `/debate/responses/${encodeURIComponent(response.slug || "")}`;
  const date = formatResponseDate(response.response_date || response.created_at);

  return html`
    <div class="response-card">
      <a class="response-card-title" href="${responseUrl}"
        >${response.response_title || "Untitled Response"}</a
      >
      ${date ? html`<div class="response-card-meta">${date}</div>` : ""}
      ${response.response_author
        ? html`<div class="response-card-meta">${response.response_author}</div>`
        : ""}
    </div>
  `;
}

/**
 * @param {object[]} responses Published responses of one challenge.
 */
function renderResponses(responses) {
  if (!$responses || !$responsesList) return;

  if (responses.length === 0) {
    $responses.hidden = true;
    return;
  }

  $responsesList.innerHTML = responses.map(renderResponseCard).join("");
  $responses.hidden = false;
}

async function loadResponses(challengeId) {
  const { data, error } = await getResponses({ challenge_id: challengeId });

  if (error || !Array.isArray(data)) {
    console.warn(
      "challenge-detail: responses did not load for challenge",
      challengeId,
      error,
    );
    return;
  }

  renderResponses(data);
}

// ─── SEO ─────────────────────────────────────────────────────────────────────

function applySEO(challenge) {
  const typeLabel =
    getChallengeType() === "academic"
      ? "Academic Challenge"
      : "Popular Challenge";
  const title = challenge.title
    ? `${challenge.title} — ${typeLabel} — The Jesus Website`
    : `${typeLabel} — The Jesus Website`;

  const description = challenge.summary
    ? truncateText(challenge.summary, 160)
    : `A ${typeLabel.toLowerCase()} from The Jesus Website.`;

  setSEO({ title, description });
}

// ─── Utilities ───────────────────────────────────────────────────────────────

function truncateText(text, maxLen) {
  if (text.length <= maxLen) return text;
  return text.slice(0, maxLen - 1).trimEnd() + "\u2026";
}

// ─── Main ────────────────────────────────────────────────────────────────────

async function init() {
  const slug = getSlugFromUrl();
  if (!slug) return;

  const type = getChallengeType();

  showSkeleton();

  const fetchFn =
    type === "academic" ? getAcademicChallengeBySlug : getChallengeBySlug;
  const { data, error } = await fetchFn(slug);

  if (error) {
    const is404 =
      error === "Slug is required" ||
      (typeof error === "object" && error.code === "E-PERSIST-004");
    if (is404) {
      showEmpty();
    } else {
      showError("Failed to load this challenge.");
      showToast("Failed to load challenge", "error");
    }
    return;
  }

  if (!data) {
    showEmpty();
    return;
  }

  if ($h1) $h1.textContent = data.title || "Challenge";

  renderBreadcrumbs(data);
  renderHeader(data);
  renderPicture(data);
  renderBodyContent(data);
  renderReferences(data);

  applySEO(data);

  showContent();

  // Not awaited: the responses list loads after the page content shows.
  loadResponses(data.id);
}

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", init);
} else {
  init();
}

/**
 * Shows slides one at a time. collection-detail.js calls startSlides() for a
 * slide show.
 *
 * @module slides
 */

/**
 * @param {Object} parts
 * @param {HTMLElement[]} parts.slides - At least one slide, in page order.
 * @param {HTMLElement} parts.previous
 * @param {HTMLElement} parts.next
 * @param {HTMLElement} parts.position - Receives "3 of 17".
 * @returns {void}
 */
export function startSlides({ slides, previous, next, position }) {
  let current = 0;

  // Wraps at both ends, so neither button is ever disabled under the keyboard focus.
  const show = (index) => {
    current = (index + slides.length) % slides.length;
    slides.forEach((slide, number) => {
      slide.hidden = number !== current;
    });
    // The pictures are lazy in the page. The next one loads now, so that it is
    // ready when the visitor asks for it.
    for (const slide of [slides[current], slides[(current + 1) % slides.length]]) {
      const picture = slide.querySelector("img");
      if (picture) picture.loading = "eager";
    }
    position.textContent = `${current + 1} of ${slides.length}`;
  };

  previous.addEventListener("click", () => show(current - 1));
  next.addEventListener("click", () => show(current + 1));
  show(0);
}


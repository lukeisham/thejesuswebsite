// Smoke tests for assets/js/slides.js.
import { test } from "node:test";
import assert from "node:assert/strict";
import { startSlides } from "../assets/js/slides.js";

function start(count) {
  const button = () => ({
    addEventListener(_type, listener) {
      this.click = listener;
    },
  });
  const slide = () => {
    const picture = { loading: "lazy" };
    return { picture, querySelector: () => picture };
  };
  const parts = { slides: Array.from({ length: count }, slide), previous: button(), next: button(), position: {} };
  startSlides(parts);
  return parts;
}

test("one slide shows at a time, and Next moves to the following one", () => {
  const { slides, next, position } = start(3);
  assert.deepEqual(slides.map((slide) => slide.hidden), [false, true, true]);
  next.click();
  assert.deepEqual(slides.map((slide) => slide.hidden), [true, false, true]);
  assert.equal(position.textContent, "2 of 3");
});

test("Previous on the first slide wraps to the last", () => {
  const { previous, position } = start(3);
  previous.click();
  assert.equal(position.textContent, "3 of 3");
});

test("only the shown picture and the next one load", () => {
  const { slides } = start(3);
  assert.deepEqual(slides.map(({ picture }) => picture.loading), ["eager", "eager", "lazy"]);
});

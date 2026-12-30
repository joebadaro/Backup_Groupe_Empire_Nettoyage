// Keep the original image URLs and alt text in the HTML for each language.
// The initial pair is enough to start the first crossfade. After that,
// reveal one more lazy image at a time, only for the visible layout.
document.querySelectorAll<HTMLElement>(".slideshow-container").forEach((container) => {
  const slides = Array.from(container.querySelectorAll<HTMLImageElement>("img.slide"));
  if (slides.length < 2) return;
  let current = 0;
  let next = 1;
  const cycle = window.setInterval(() => {
    if (!container.isConnected) {
      window.clearInterval(cycle);
      return;
    }
    if (document.hidden || !container.getClientRects().length) return;
    const candidate = slides[next];
    if (!candidate.complete) return;
    if (candidate.naturalWidth > 0) {
      slides[current].classList.remove("active");
      candidate.classList.add("active");
      current = next;
    }
    // Skip a failed download without fading the visible image to blank.
    next = (next + 1) % slides.length;
    slides[next].classList.add("slide-ready");
  }, 4000);
});

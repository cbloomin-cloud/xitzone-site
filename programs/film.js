// Plays the program video when someone taps it, pauses it when they scroll away, and puts the picture back at the end.
const box = document.querySelector(".film");
if (box) {
  const v = box.querySelector("video"), p = box.querySelector(".fposter");
  p.onclick = () => { p.hidden = true; v.controls = true; v.currentTime = 0; v.play().catch(() => {}); v.focus({ preventScroll: true }); };
  v.onended = () => { if (document.fullscreenElement) document.exitFullscreen(); v.controls = false; p.hidden = false; };
  new IntersectionObserver(([e]) => { if (!e.isIntersecting && document.fullscreenElement !== v) v.pause(); }).observe(box);
}

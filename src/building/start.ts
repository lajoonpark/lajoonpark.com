/* The only 3D code that everyone downloads. It checks that the hall can run here before fetching the rest. */
const root = document.documentElement;
const stage = document.querySelector<HTMLElement>("[data-stage]")!;
const wide = matchMedia("(min-width: 900px) and (hover: hover) and (pointer: fine)");

function start() {
  if (!wide.matches) return;
  wide.removeEventListener("change", start);

  const canvas = document.createElement("canvas");
  canvas.setAttribute("aria-hidden", "true");

  /** Back to the pictures. There's nothing to scroll through then, so the page gets short again too. */
  function showPictures() {
    canvas.remove();
    // Gives the graphics chip its memory back.
    canvas.getContext("webgl2")?.getExtension("WEBGL_lose_context")?.loseContext();
    root.classList.remove("js");
    for (const state of ["live", "calm", "page", "there"]) root.removeAttribute(`data-${state}`);
  }
  /** The same once the page has been in use: you stay at the scene you were in. */
  function giveUp() {
    if (!canvas.isConnected) return;
    const here = [...document.querySelectorAll(".scene")].findLast((scene) => scene.getBoundingClientRect().top <= 1);
    showPictures();
    here?.scrollIntoView();
  }
  // The renderer uses this same context later, so these are its real settings.
  if (!canvas.getContext("webgl2", { antialias: false, powerPreference: "high-performance", failIfMajorPerformanceCaveat: true })) return showPictures();
  canvas.addEventListener("webglcontextlost", giveUp);
  stage.append(canvas);

  const fail = (error: unknown) => {
    giveUp();
    console.error(error);
  };
  import("./main").then(({ run }) => run(stage, canvas, wide, fail)).catch(fail);
}

wide.addEventListener("change", start);
start();

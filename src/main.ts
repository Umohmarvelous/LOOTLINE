// Entry. ?dev=studio shows one model; the default is the look-dev village.
const params = new URLSearchParams(location.search);
const dev = params.get("dev");

if (dev === "studio") void import("./dev/studio").then((m) => m.start(params));
else if (dev === "visibility") void import("./dev/visibility").then((m) => m.start(params));
else void import("./dev/lookdev").then((m) => m.start(params));

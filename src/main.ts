// Entry. The game (PLAY screen → walk the village) by default. Dev views: ?dev=design (Phase 0 boards), ?dev=studio (one model), ?dev=visibility,
// ?dev=look or any ?shot / ?cam / ?capture (the look-dev village that tools/shoot.mjs drives).
const params = new URLSearchParams(location.search);
const dev = params.get("dev");

if (dev === "design") void import("./dev/design").then((m) => m.start(params));
else if (dev === "anim") void import("./dev/anim").then((m) => m.start(params));
else if (dev === "mythic") void import("./dev/mythic").then((m) => m.start(params));
else if (dev === "studio") void import("./dev/studio").then((m) => m.start(params));
else if (dev === "grasscard") void import("./dev/grasscard").then((m) => m.start(params));
else if (dev === "visibility") void import("./dev/visibility").then((m) => m.start(params));
else if (dev === "look" || params.has("shot") || params.has("cam") || params.has("capture")) void import("./dev/lookdev").then((m) => m.start(params));
else void import("./game/game").then((m) => m.start(params));

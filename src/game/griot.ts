// Griot's script (BRIEF §9): a fixed set of reusable lines, each with an id, its trigger and its subtitle. She talks,
// never sings; one or two sentences a line; directions, warnings before consequences, memories of Valin, dry wit under
// fire; Ajire answers sometimes, in short inner lines. Until the ElevenLabs voice is picked and the lines generated
// offline, every line shows as a subtitle with a soft radio tone (src/game/audio.ts radio()). Ids with a per-house or
// per-event suffix (e.g. "elder-E1") use the line of their base id ("elder").
export interface Line { id: string; who: "Griot" | "Ajire" | "Valin"; trigger: string; text: string }

export const SCRIPT: Line[] = [
  // ---- the opening film (src/game/film.ts), re-cut 16 Dec (owner: slower, Griot tells everything in the hut, Ajire
  // answers, Valin reads her letter): about twenty seconds of it teach the game. ----
  { id: "film-gasp", who: "Ajire", trigger: "film: his eyes open", text: "(a sharp breath)" },
  { id: "film-alive", who: "Griot", trigger: "film: she leans over him", text: "He breathes. Ajire... you came back to us." },
  { id: "film-where", who: "Ajire", trigger: "film: his eyes clear", text: "Where... where am I?" },
  { id: "film-home", who: "Griot", trigger: "film: she answers", text: "In your mother's house. I am Griot. I kept Valin's oath, and I kept you." },
  { id: "film-howlong", who: "Ajire", trigger: "film: he turns to her", text: "Kept me? How long did I sleep?" },
  { id: "film-twenty", who: "Griot", trigger: "film: he sits up, slowly", text: "Twenty years, child. I fed you, I watched over you, and I waited." },
  { id: "film-valin", who: "Griot", trigger: "film: he stands", text: "Your mother, Valin, was the last Line-Keeper. Her Line kept the Eleni out of this village." },
  { id: "film-broken", who: "Griot", trigger: "film: the two of them", text: "When she died, Majan's Eleni broke it. They killed our men and took the mothers. The village sleeps, waiting for a Keeper." },
  { id: "film-me", who: "Ajire", trigger: "film: close on him", text: "And the Keeper... is me." },
  { id: "film-teach", who: "Griot", trigger: "film: she tells him what to do", text: "Drag the Line back onto its scar. Tie a knot at every door, and the souls inside are safe. Set guards on your knots. Shoot anything that cuts the rope." },
  { id: "film-hands", who: "Ajire", trigger: "film: he looks at his hands", text: "Then I'll need more than my hands." },
  { id: "film-gear", who: "Griot", trigger: "film: she points to the bench", text: "Your mother kept your things. Take them." },
  { id: "film-wait", who: "Griot", trigger: "film: at the door", text: "Wait. She left you this. She made me promise." },
  { id: "film-letter", who: "Valin", trigger: "film: the letter opens", text: "My son, I was a Line-Keeper. I fought my whole life to protect the Line. Now it is yours. Under the cabinet in this room is my box. Open it. Take what is inside. When you hold it, you become a Keeper." },
  { id: "film-blade", who: "Griot", trigger: "film: the box opens", text: "Valin's blade. Only a Keeper's hand can bind the Line." },
  { id: "film-eyes", who: "Griot", trigger: "film: she steps back", text: "Now go. I will be your eyes above the village." },
  { id: "film-close", who: "Ajire", trigger: "film: the bird on his shoulder", text: "Stay close, Griot." },
  // ---- the first minutes ----
  { id: "start", who: "Griot", trigger: "play begins", text: "Ajire. Your mother laid this Line. The attack shifted it. Find the tangle by the gold scar and hold E. Pull it back." },
  { id: "bind1", who: "Griot", trigger: "first stretch bound", text: "There. The glyphs know your hand. The next stretch lies on toward the Acacia. Follow the gold arrow." },
  { id: "bind1-reply", who: "Ajire", trigger: "first stretch bound (after Griot)", text: "It's warm. Like her hands." },
  { id: "enemy1", who: "Griot", trigger: "first Eleni seen", text: "Eleni. Uninvited, as always. Shoot first, Ajire. Ask the ancestors later." },
  { id: "kill1", who: "Griot", trigger: "first Eleni killed", text: "Good. Watch the Thread: it runs along a lit rope to your feet." },
  { id: "need-thread", who: "Griot", trigger: "tries to tie or summon without Thread", text: "Not enough Thread. The fallen Eleni leave it; it runs along the lit Line to you." },
  { id: "threat1", who: "Griot", trigger: "first Threat Sense", text: "Close your eyes and feel them. Red is where they mean to go." },
  { id: "low", who: "Griot", trigger: "health under 35%", text: "Breathe, Ajire. Get a wall between you and them." },
  // ---- memories of Valin ----
  { id: "acacia", who: "Griot", trigger: "first time near the Acacia", text: "Your mother used to sit under that Acacia and braid this rope while you slept on her lap." },
  { id: "elder-first", who: "Griot", trigger: "first Elder's house in sight", text: "Do you know why your mother always knotted the Elder's house first? The old ones remember the way home." },
  { id: "well-first", who: "Griot", trigger: "first time near the Deep Well", text: "The Deep Well. Valin said the Line drinks there. The last knot belongs to it." },
  { id: "first-knot", who: "Griot", trigger: "first knot tied", text: "Look at the lamp take fire. That family can breathe again." },
  { id: "first-knot-reply", who: "Ajire", trigger: "first knot tied (after Griot)", text: "One house. Twenty more." },
  // ---- houses, guards, power ----
  { id: "elder", who: "Griot", trigger: "an Elder's knot tied", text: "The Elders' knot gives your hands speed. But Majan felt it. A Nyati hunter is coming for that house." },
  { id: "royal", who: "Griot", trigger: "a Royal knot tied", text: "The Royal knot gives your arm its strength. Now hear them cry. Majan will throw his worst at you." },
  { id: "breach", who: "Griot", trigger: "a knot breaks", text: "A line has been breached. The voices of the fallen cry out for help." },
  { id: "lost", who: "Griot", trigger: "a Soul Thief escapes with a family", text: "They took them. I hear the children crying under the ground. Don't let it happen again." },
  { id: "thief-rise", who: "Griot", trigger: "a Soul Thief rises", text: "A Soul Thief rises. It wants the souls you saved. Don't let it reach an obelisk." },
  { id: "nest", who: "Griot", trigger: "Nestlings wake under a house (Waking Cost)", text: "Listen. Something woke under that house. Nestlings. Small, but they bite." },
  { id: "sab1", who: "Griot", trigger: "first obelisk silenced", text: "Good. That one sleeps a while. Sixty breaths, no more." },
  { id: "starve-warn", who: "Griot", trigger: "the Line grows hungry", text: "The Line grows hungry, Ajire. Feed it a knot soon." },
  { id: "starve", who: "Griot", trigger: "the Line starves", text: "Ajire, the Line is starving. You must feed it with knots, or it will feed on you." },
  { id: "fake", who: "Griot", trigger: "Majan's false call (a stolen voice)", text: "Ajire! The Severers are at the Deep Well. Run, now, leave everything!" },
  { id: "fake-real", who: "Griot", trigger: "after the false call", text: "That was not my voice. Majan speaks with stolen mouths. Trust the arrow, not the whisper." },
  { id: "mganga-coil", who: "Griot", trigger: "the Mganga's Coil", text: "Aido-Hwedo coils round the knot. Let them drown in it." },
  { id: "ngome-walls", who: "Griot", trigger: "the Ngome's Walls of the Ancients", text: "The old walls rise for him. Nothing passes the Granite King." },
  { id: "nyota-crown", who: "Griot", trigger: "the Nyota's Sunrise Crown", text: "Nyota came through the sun for you. Stand up, Keeper." },
  // ---- the sky and the end ----
  { id: "sky-clears", who: "Griot", trigger: "the village passes half its strength", text: "Look up. The cloud is breaking. Majan is losing his grip on us." },
  { id: "family", who: "Griot", trigger: "the first family steps out of its door", text: "There they are. Every knot you tie gives someone back." },
  { id: "allbound", who: "Griot", trigger: "every stretch bound", text: "The Line runs whole. Go to the Deep Well and tie the Final Knot." },
  { id: "wake", who: "Griot", trigger: "the Final Knot is tied", text: "Hear that? Heartbeats, in every house. The village is awake, Ajire. Your mother would be proud." },
  { id: "wake-reply", who: "Ajire", trigger: "the Final Knot is tied (after Griot)", text: "She is. I can feel it in the rope." },
];

const BY_ID = new Map(SCRIPT.map((l) => [l.id, l]));

/** The script's line for an id (or its base id: "elder-E1" → "elder"; "starve-warn-2" → "starve-warn"). */
export function lineOf(id: string): Line | undefined {
  if (BY_ID.has(id)) return BY_ID.get(id);
  const parts = id.split("-");
  for (let n = parts.length - 1; n > 0; n--) { const b = parts.slice(0, n).join("-"); if (BY_ID.has(b)) return BY_ID.get(b); }
  return undefined;
}

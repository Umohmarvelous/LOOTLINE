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
  { id: "film-broken", who: "Griot", trigger: "film: the two of them", text: "When she died, Majan's Eleni broke it. Majan is a sorcerer who feeds on souls. He commands an army of Eleni, shadow beasts made from stolen breath. His army killed our men and took the mothers. The village sleeps, waiting for a Keeper." },
  { id: "film-me", who: "Ajire", trigger: "film: close on him", text: "And the Keeper... is me. But how do I protect the Line? Will you teach me how my mother did it?" },
  { id: "film-yes", who: "Griot", trigger: "film: she answers his question", text: "Yes, child. I will teach you." },
  { id: "film-teach", who: "Griot", trigger: "film: she tells him what to do", text: "Drag the Line back onto its scar. Tie a knot at every door, and the souls inside are safe. Set guards on your knots. Shoot anything that cuts the rope." },
  { id: "film-hands", who: "Ajire", trigger: "film: he looks at his hands", text: "Then I'll need more than my hands." },
  { id: "film-gear", who: "Griot", trigger: "film: she points to the bench", text: "Your mother kept your things. Take them." },
  { id: "film-wait", who: "Griot", trigger: "film: at the door", text: "Wait. She left you this. She made me promise." },
  { id: "film-open", who: "Griot", trigger: "film: he holds the letter", text: "Open it, child. Read what she wrote." },
  { id: "film-letter", who: "Valin", trigger: "film: the letter opens", text: "My son, I was a Line-Keeper. I fought my whole life to protect the Line. Now it is yours. Under the cabinet in this room is my box. Open it. Take what is inside. When you hold it, you become a Keeper." },
  { id: "film-blade", who: "Griot", trigger: "film: the box opens", text: "Valin's blade. Only a Keeper's hand can bind the Line." },
  { id: "film-eyes", who: "Griot", trigger: "film: she steps back", text: "Now go. I will be your eyes above the village." },
  { id: "film-close", who: "Ajire", trigger: "film: the bird on his shoulder", text: "Stay close, Griot." },
  // ---- the first minutes ----
  { id: "start", who: "Griot", trigger: "play begins", text: "Ajire. Your mother laid this Line, and the attack knocked it loose. Find the tangle by the gold scar, and hold E to pull it back." },
  { id: "bind1", who: "Griot", trigger: "first stretch bound", text: "There. The rope knows your hand. The next piece lies toward the big Acacia tree. Follow the gold arrow." },
  { id: "bind1-reply", who: "Ajire", trigger: "first stretch bound (after Griot)", text: "It's warm. Like her hands." },
  { id: "enemy1", who: "Griot", trigger: "first Eleni seen", text: "Eleni! Shoot them before they reach the rope." },
  { id: "kill1", who: "Griot", trigger: "first Eleni killed", text: "Good. See that glowing Thread? The Eleni drop it when they fall. It slides along the rope to you. You spend it to tie knots and call guards." },
  { id: "need-thread", who: "Griot", trigger: "tries to tie or summon without Thread", text: "You need more Thread. Kill Eleni. They drop it, and it comes to you along the lit rope." },
  { id: "threat1", who: "Griot", trigger: "first Threat Sense", text: "Close your eyes and feel them. The red shows where they are going." },
  { id: "low", who: "Griot", trigger: "health under 35%", text: "You are hurt, Ajire. Get behind a wall and breathe." },
  // ---- memories of Valin ----
  { id: "acacia", who: "Griot", trigger: "first time near the Acacia", text: "Your mother sat under that Acacia and braided this rope while you slept on her lap." },
  { id: "elder-first", who: "Griot", trigger: "first Elder's house in sight", text: "That is the Elder's house. Your mother always tied the Elder's knot first. The old ones remember the way home." },
  { id: "well-first", who: "Griot", trigger: "first time near the Deep Well", text: "The Deep Well. Your mother said the Line drinks there. The last knot belongs to it." },
  { id: "first-knot", who: "Griot", trigger: "first knot tied", text: "Look, the lamp is burning. That family is safe now." },
  { id: "first-knot-reply", who: "Ajire", trigger: "first knot tied (after Griot)", text: "One house safe. Many more to go." },
  // ---- houses, guards, power ----
  { id: "elder", who: "Griot", trigger: "an Elder's knot tied", text: "The Elder's knot makes your hands faster. But Majan felt it. A hunter is coming for that house." },
  { id: "royal", who: "Griot", trigger: "a Royal knot tied", text: "The Royal knot makes your arm stronger. Now Majan will send his worst." },
  { id: "breach", who: "Griot", trigger: "a knot breaks", text: "A knot has broken! The family inside is in danger. Go help them." },
  { id: "lost", who: "Griot", trigger: "a Soul Thief escapes with a family", text: "They took them. I can hear the children crying under the ground. Do not let that happen again." },
  { id: "thief-rise", who: "Griot", trigger: "a Soul Thief rises", text: "A Soul Thief is rising. It wants the souls you saved. Stop it before it reaches the tall black stones." },
  { id: "nest", who: "Griot", trigger: "Nestlings wake under a house (Waking Cost)", text: "Listen. Something woke up under that house. Small biters. Shoot them." },
  { id: "sab1", who: "Griot", trigger: "first obelisk silenced", text: "Good. That stone sleeps for a while. Sixty breaths, no more." },
  { id: "starve-warn", who: "Griot", trigger: "the Line grows hungry", text: "The Line is getting hungry, Ajire. Tie a knot soon." },
  { id: "starve", who: "Griot", trigger: "the Line starves", text: "The Line is starving! Tie knots to feed it, or it will start to feed on you." },
  { id: "fake", who: "Griot", trigger: "Majan's false call (a stolen voice)", text: "Ajire! The Severers are at the Deep Well! Run, now, leave everything!" },
  { id: "fake-real", who: "Griot", trigger: "after the false call", text: "That was not me. Majan steals voices to trick you. Trust the arrow, not the whisper." },
  { id: "mganga-coil", who: "Griot", trigger: "the Mganga's Coil", text: "The great snake wraps around the knot. Nothing gets through." },
  { id: "ngome-walls", who: "Griot", trigger: "the Ngome's Walls of the Ancients", text: "The old stone walls rise up for him. Nothing passes the Granite King." },
  { id: "nyota-crown", who: "Griot", trigger: "the Nyota's Sunrise Crown", text: "Nyota came down with the sun to help you. Stand up, Keeper." },
  // ---- the sky and the end ----
  { id: "sky-clears", who: "Griot", trigger: "the village passes half its strength", text: "Look up. The dark cloud is breaking. Majan is losing his hold on us." },
  { id: "family", who: "Griot", trigger: "the first family steps out of its door", text: "There they are. Every knot you tie brings a family back." },
  { id: "allbound", who: "Griot", trigger: "every stretch bound", text: "The whole Line is back in place. Go to the Deep Well and tie the Final Knot." },
  { id: "wake", who: "Griot", trigger: "the Final Knot is tied", text: "Do you hear that? Heartbeats, in every house. The village is awake, Ajire. Your mother would be proud." },
  { id: "wake-reply", who: "Ajire", trigger: "the Final Knot is tied (after Griot)", text: "She is. I can feel it in the rope." },
  // ---- Griot talks with him through play (owner, 16 Dec: "I do not hear Griot speaking to Ajire"): when nothing else
  // has been said for a while, and in a fight. ----
  { id: "idle1", who: "Griot", trigger: "quiet for a while", text: "Stay close to the rope, Ajire. The Line is your strength." },
  { id: "idle2", who: "Griot", trigger: "quiet for a while", text: "I see more lamps waiting for knots. Every dark door is a family asleep." },
  { id: "idle3", who: "Griot", trigger: "quiet for a while", text: "Your mother used to hum while she worked. The rope remembers her song." },
  { id: "idle4", who: "Griot", trigger: "quiet for a while", text: "Watch the edges of the village. The Eleni come from the tall black stones." },
  { id: "idle5", who: "Griot", trigger: "quiet for a while", text: "If a rope goes dark, it is cut. Stand by it and press R to fix it." },
  { id: "idle6", who: "Griot", trigger: "quiet for a while", text: "Use your guards. Stand by a tied knot and press Q to call one." },
  { id: "behind", who: "Griot", trigger: "hit from behind", text: "Behind you, Ajire!" },
  { id: "fight", who: "Griot", trigger: "a long fight", text: "Keep firing! I will watch from up here." },
];

const BY_ID = new Map(SCRIPT.map((l) => [l.id, l]));

/** The script's line for an id (or its base id: "elder-E1" → "elder"; "starve-warn-2" → "starve-warn"). */
export function lineOf(id: string): Line | undefined {
  if (BY_ID.has(id)) return BY_ID.get(id);
  const parts = id.split("-");
  for (let n = parts.length - 1; n > 0; n--) { const b = parts.slice(0, n).join("-"); if (BY_ID.has(b)) return BY_ID.get(b); }
  return undefined;
}

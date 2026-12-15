// Bundled selections from locations.json. See public/scenes/credits.txt.
const scenes: Record<string, string> = {
  "bali-indonesia": "Wikimedia Commons · CC BY-SA 3.0",
  "lake-bled-slovenia": "Canadianhockey91 · CC BY-SA 3.0",
  "lisbon-portugal": "Vitor Oliveira · CC BY-SA 2.0",
  "kyoto-japan": "Jordy Meow · CC BY-SA 3.0",
  "queenstown-new-zealand": "Bernard Spragg. NZ · CC0",
  "cape-town-south-africa": "Der Berzerker · CC BY-SA 2.0",
  "sydney-australia": "Benh LIEU SONG · CC BY-SA 4.0",
};

export function localScene(id?: string) {
  if (!id || !Object.hasOwn(scenes, id)) return null;
  return { src: `/scenes/${id}.jpg`, credit: scenes[id] };
}

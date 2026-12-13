# Source of truth for the generated art. Run: python tools/art_prompts.py  -> rewrites design/assets.csv (prompt column) and design/art-prompts.json
import csv, json, io, os
STYLE = ("Stylized 3D video game environment art in a clean low-poly toy look: simple chunky geometric shapes, flat matte colors with soft gradient shading, "
 "crisp readable silhouettes, no outlines, no photorealism, no film grain, no lens flare, no depth-of-field blur. Bold limited palette, one soft key light, "
 "gentle glow on lit parts. Evenly exposed, texture-ready image filling the whole frame edge to edge, with no logos, no watermark, no signature, no people, "
 "no vehicles, no frame and no border.")
P = {
 "sky_highway": ("4:1", "SUBJECT: an ultra-wide horizon panorama used as the far backdrop of a racing game level set at dusk on an elevated highway above a neon city. "
  "The horizon line runs perfectly level across the whole image at 30% of the height from the bottom. "
  "SKY (upper 70%): a smooth vertical gradient from deep indigo #0d0b2b at the very top, through violet #2a1a5e and magenta-plum #8e3f7a, down to a hot orange #ff8f5a and pale peach #ffcf8f glow sitting right on the horizon. "
  "Six or seven long, thin, flat-bottomed cloud bands float in the lower half of the sky, dark plum on top and lit orange-pink underneath. The top fifth of the image is plain empty indigo: no clouds, no stars. "
  "SKYLINE: a continuous band of far-away blocky skyscrapers stands on the horizon across the full width, evenly spread, with no single hero tower. Rooftop heights vary between 8% and 22% of the image height. "
  "The towers are dark purple silhouettes #2b1a3a, slightly lighter and hazier toward their bases, dotted with tiny square lit windows in warm yellow, cyan and pink, and a few thin antenna spires each tipped with one red light. "
  "GROUND (lower 30%): dark violet haze #5b3462 just under the skyline with faint rows of tiny street lights, fading smoothly to flat near-black purple #07060d at the bottom edge. "
  "The left and right edges of the image look alike (same sky tones, similar building heights) so the image tiles when mirrored. No sun disc, no moon, no text, no signs."),
 "sky_canal": ("4:1", "SUBJECT: an ultra-wide horizon panorama used as the far backdrop of a racing game level in a sun-bleached concrete flood channel on a hot, hazy afternoon. "
  "The horizon line runs perfectly level across the whole image at 30% of the height from the bottom. "
  "SKY (upper 70%): a smooth vertical gradient from clear blue #3f8fd8 at the very top, through pale blue #8cc3ea, down to warm cream haze #f6e9cf at the horizon. "
  "Eight to ten small puffy flat-bottomed cumulus clouds, white with pale cream undersides, are scattered through the middle band of the sky. The top fifth of the image is plain blue with no clouds. "
  "HORIZON BAND: a far-away low city seen through heat haze across the full width: an evenly spread row of pale blue-grey blocky mid-rise buildings and flat warehouses, between 4% and 14% of the image height tall, "
  "with a few lattice power pylons carrying sagging wires, two or three water towers, and tall thin palm trees with small round crowns in a slightly darker dusty teal-grey. A low line of soft tan hills sits behind them. Everything on the horizon is pale and desaturated by haze, with no single hero building. "
  "GROUND (lower 30%): flat dusty sand-beige #e9dcc0 haze fading to #cfc3a8 at the bottom edge, with only a few faint scrub dots. "
  "The left and right edges of the image look alike so the image tiles when mirrored. No sun disc, no text, no signs."),
 "sky_snow": ("4:1", "SUBJECT: an ultra-wide horizon panorama used as the far backdrop of a racing game level in a small mountain town on a clear winter night. "
  "The horizon line runs perfectly level across the whole image at 30% of the height from the bottom. "
  "SKY (upper 70%): a smooth vertical gradient from near-black navy #03061a at the very top, through deep blue #0b1638, down to dusky blue #24365f at the horizon. "
  "Two soft ribbons of aurora in teal-green with a faint violet upper edge drift across the middle band of the sky as smooth flat curtains. Sparse small stars, denser toward the top. The top fifth of the image is plain navy with stars only. "
  "MOUNTAINS: a continuous range of angular, faceted low-poly snow peaks spans the full width, evenly spread, with no single hero peak. The peaks rise between 14% and 30% of the image height above the horizon. Moonlit faces are pale blue #b8c8ff and shadow faces slate blue #39456b. "
  "In front of them, along the horizon, runs a dark band of small triangular pine trees in blue-black, with five or six tiny warm amber cabin window lights tucked among them. "
  "GROUND (lower 30%): a smooth blue-grey snowfield #1a2440 fading to dark navy #0a0f1f at the bottom edge. "
  "The left and right edges of the image look alike so the image tiles when mirrored. No moon, no text, no signs."),
 "billboards": ("4:3", "This asset is a flat texture sheet that gets mapped onto roadside billboards in that game world. "
  "SUBJECT: a sheet of six different billboard poster designs arranged in a strict grid of 2 columns by 3 rows that fills the entire image. Every panel is exactly the same size with a 2:1 wide shape. "
  "The panels touch each other directly: no gaps, no gutters, no margins, no rounded corners, no drop shadows. Each panel is seen perfectly flat and front-on, as printed artwork, not as a photo of a billboard. "
  "Each panel is a bold flat graphic poster made of big simple geometric shapes plus one short headline in heavy rounded sans-serif capitals, spelled exactly as written here. "
  "Row 1 left: hot-pink background, a big cyan half-circle and three yellow stripes, headline \"DOUBLE TUBE\" in white. "
  "Row 1 right: deep indigo background, three orange chevrons pointing right and a yellow lightning zigzag, headline \"HEAT III\" in pale yellow. "
  "Row 2 left: warm yellow background, a stack of three rounded red-orange blocks, headline \"FOAM BRICK\" in black. "
  "Row 2 right: teal background, white concentric rings radiating from the centre, headline \"NEON PULSE\" in white. "
  "Row 3 left: off-white background, big overlapping paint splats in magenta, cyan and yellow, headline \"PAINT BOMB\" in black. "
  "Row 3 right: black background, a row of five small orange traffic cones built from flat triangles above a pink-to-orange stripe, headline \"CONE ZONE\" in white. "
  "Saturated neon-poster colors. The text is crisp and correctly spelled. No other words, no small print."),
 "mural": ("21:9", "This asset is a flat texture that gets mapped onto the sloped concrete banks of a flood channel in that game world. "
  "SUBJECT: one continuous abstract mural painted on a long concrete wall, seen perfectly front-on and filling the whole frame as a texture: no wall edges, no ground, no sky, no perspective. "
  "Big overlapping abstract shapes in a street-mural style: sweeping arcs, fat wavy ribbons, half-circles, zigzags, dots and small checker patches in tomato red #ff5a36, sunflower yellow #ffd23f, teal #2ec4b6, cream #f4efe2, cobalt blue #3a86ff and hot pink #ff4f9a, with a few solid black accent shapes. "
  "The shapes are large and evenly distributed so that every quarter of the image is equally busy and colorful. "
  "The paint is flat and matte with slightly soft edges, and the faint pores, hairline cracks and straight expansion joints of the concrete show through subtly. "
  "No letters, no words, no tags, no characters, no faces."),
}
here = os.path.dirname(os.path.abspath(__file__)); root = os.path.dirname(here)
reqs = [{"id": k, "aspect_ratio": a, "prompt": STYLE + " " + t} for k, (a, t) in P.items()]
json.dump({"style_formula": STYLE, "model": "nano_banana_3", "resolution": "2k", "thinking_level": "high", "requests": reqs}, open(os.path.join(root, "design", "art-prompts.json"), "w", encoding="utf-8"), indent=1)
path = os.path.join(root, "design", "assets.csv")
rows = list(csv.DictReader(open(path, encoding="utf-8")))
for r in rows:
    r.setdefault("prompt", "")
    if r["id"] in P: r["prompt"] = STYLE + " " + P[r["id"]][1]; r["source"] = "Higgsfield Nano Banana 3, %s, 2k, thinking high" % P[r["id"]][0]
    if r["id"] == "title": r["status"] = "cut"; r["purpose"] = "Title key art. Cut: the live attract race is the title backdrop, so no credits spent"
with open(path, "w", encoding="utf-8", newline="") as f:
    w = csv.DictWriter(f, fieldnames=["id", "kind", "source", "file", "purpose", "status", "prompt"]); w.writeheader(); w.writerows(rows)
print(len(STYLE.split()), "words in style formula")
for r in reqs: print(r["id"], r["aspect_ratio"], len(r["prompt"]), "chars")

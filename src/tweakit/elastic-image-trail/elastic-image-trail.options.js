// Customized Elastic Image Trail. Use with package 0.1.0-prototype.2.
import { configurationContract as contract } from "./src/configuration.js";

// Image slots. Preview images are not included: each slot shows its own
// placeholder from ./images/ until you replace it. Save your image over the
// placeholder, keeping its file name and format, or change the path below to
// your own image: a project path such as "/images/hero.jpg" served from your
// site's public folder, or an http(s) URL. INSTALL.md lists the accepted values.
// For slots with an alt-text setting, describe the image there in saved.values.
// Tallyfork: the placeholder files are removed. The slots point at dish photos in
// public/recipes; the site wrapper passes base-aware absolute URLs at mount.
const images = {
  "imageUrls.0": "/recipes/pancakes.jpg",
  "imageUrls.1": "/recipes/grain_bowl.jpg",
  "imageUrls.2": "/recipes/lemon_chicken_sheet_pan.jpg",
  "imageUrls.3": "/recipes/tacos.jpg",
  "imageUrls.4": "/recipes/skillet_pasta.jpg",
  "imageUrls.5": "/recipes/curry.jpg",
};

const saved = {
  "mediaProvenance": [],
  "assetId": "elastic-image-trail",
  "assetVersion": "0.1.0-prototype.2",
  "configurationSchemaVersion": 1,
  "values": {
    "imageCount": 6,
    "mediaIds": [
      "ice-lagoon",
      "volcanic-road",
      "salt-flats",
      "horse-steppe",
      "waterfall-gorge",
      "bamboo-path"
    ],
    "imageUrls": [
      "",
      "",
      "",
      "",
      "",
      ""
    ],
    "imageAlt": [
      "Image 1",
      "Image 2",
      "Image 3",
      "Image 4",
      "Image 5",
      "Image 6"
    ],
    "cardWidth": 208,
    "cardHeight": 143,
    "trailLength": 14,
    "spacing": 52,
    "elasticity": 0.68,
    "rotation": 12,
    "fadeSpeed": 1,
    "corners": 16,
    "imageCropX": [
      50,
      50,
      50,
      50,
      50,
      50
    ],
    "imageCropY": [
      50,
      50,
      50,
      50,
      50,
      50
    ],
    "touchMode": "interact",
    "strings": {
      "name": "Elastic image trail",
      "instructions": "Move the pointer or drag to draw. Arrow keys place images; Escape clears."
    }
  }
};
if (saved.assetId !== contract.templateId || saved.configurationSchemaVersion !== contract.schemaVersion) throw new Error("Settings do not match this asset configuration contract.");
const values = contract.normalize(saved.values);
if (JSON.stringify(values) !== JSON.stringify(saved.values)) throw new Error("Settings are invalid for this package. Export them again.");
for (const [key, path] of Object.entries(images)) {
  const parts = key.split(".");
  parts.slice(0, -1).reduce((owner, part) => owner[part], values)[parts.at(-1)] = path;
}
const configured = contract.normalize(values);
// A path this package does not accept leaves the slot on its built-in placeholder.
if (typeof document !== "undefined") for (const key of Object.keys(images)) {
  if (!key.split(".").reduce((value, part) => value?.[part], configured)) console.warn(`${key}: this image path is not supported, so the slot shows its built-in placeholder. Use a path such as "/images/hero.jpg" or an http(s) URL.`);
}
export default contract.toRuntimeOptions(configured);
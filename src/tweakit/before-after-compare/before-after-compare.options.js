// Customized Before / After Compare. Use with package 0.1.0-prototype.5.
import { beforeAfterCompareConfigurationContract as contract } from "./src/configuration.js";

// Image slots. Preview images are not included: each slot shows its own
// placeholder from ./images/ until you replace it. Save your image over the
// placeholder, keeping its file name and format, or change the path below to
// your own image: a project path such as "/images/hero.jpg" served from your
// site's public folder, or an http(s) URL. INSTALL.md lists the accepted values.
// For slots with an alt-text setting, describe the image there in saved.values.
// Tallyfork: the placeholder files are removed. The slots point at the compare
// photos in public/compare; the site wrapper passes base-aware absolute URLs at mount.
const images = {
  "beforeUrl": "/compare/sloppy_pasta.jpg",
  "afterUrl": "/compare/good_pasta.jpg",
};

const saved = {
  "mediaProvenance": [],
  "assetId": "before-after-compare",
  "assetVersion": "0.1.0-prototype.5",
  "configurationSchemaVersion": 1,
  "values": {
    "schemaVersion": 1,
    "sizeMode": "custom",
    "corners": 20,
    "backdropColor": "#15191b",
    "frameWidth": 780,
    "frameHeight": 520,
    "mediaPair": "arctic-study",
    "beforeImage": "arctic-study-before",
    "afterImage": "arctic-study-after",
    "beforeUrl": "",
    "afterUrl": "",
    "beforeAlt": "Before image",
    "afterAlt": "After image",
    "dividerOrientation": "vertical-divider",
    "initialSplit": 50,
    "edgeInset": 5,
    "keyboardStep": 5,
    "mediaFit": "cover",
    "sharedFocalX": 0.5,
    "sharedFocalY": 0.58,
    "handleSize": 48,
    "narrowPolicy": "keep",
    "narrowBreakpoint": 620,
    "dividerTreatment": "pill",
    "accent": "#f2c14e"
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

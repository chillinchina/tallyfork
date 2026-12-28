// Customized Wordmorrow. Use with package 0.1.0-prototype.1.
import { configurationContract as contract } from "./src/configuration.js";

const saved = {
  "mediaProvenance": [],
  "assetId": "wordmorrow",
  "assetVersion": "0.1.0-prototype.1",
  "configurationSchemaVersion": 1,
  "values": {
    "text": "Plan the week.\nPrice the list.\nCook it your way.",
    "font": "inherit",
    "fontSize": 58,
    "fontWeight": 600,
    "lineHeight": 1.05,
    "tracking": -0.02,
    "alignment": "start",
    "tag": "h1",
    "ink": "#fbf6ea",
    "mode": "both",
    "origin": "center",
    "duration": 900,
    "stagger": 80,
    "delay": 150,
    "easing": "ease-out",
    "intensity": 1
  }
};
if (saved.assetId !== contract.templateId || saved.configurationSchemaVersion !== contract.schemaVersion) throw new Error("Settings do not match this asset configuration contract.");
const values = contract.normalize(saved.values);
if (JSON.stringify(values) !== JSON.stringify(saved.values)) throw new Error("Settings are invalid for this package. Export them again.");
export default contract.toRuntimeOptions(values);
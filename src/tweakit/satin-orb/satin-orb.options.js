// Customized Satin Orb. Use with package 0.1.0-prototype.1.
import { configurationContract as contract } from "./src/configuration.js";

const saved = {
  "mediaProvenance": [],
  "assetId": "satin-orb",
  "assetVersion": "0.1.0-prototype.1",
  "configurationSchemaVersion": 1,
  "values": {
    "readout": "custom",
    "progress": 0,
    "size": 300,
    "intensity": 85,
    "count": 40,
    "weight": 86,
    "angle": 0,
    "depth": 94,
    "glow": 58,
    "pulse": 55,
    "beats": 2,
    "turns": 1,
    "twist": 45,
    "swell": 75,
    "offset": 0,
    "labelSize": 18,
    "labelGap": 14,
    "ink": "#fbf6ea",
    "accent": "#f2c14e",
    "period": 5.45,
    "autoContrast": false,
    "labelColor": "#fbf6ea",
    "label": "Building your plan…",
    "reverse": false,
    "activity": "planning"
  }
};
if (saved.assetId !== contract.templateId || saved.configurationSchemaVersion !== contract.schemaVersion) throw new Error("Settings do not match this asset configuration contract.");
const values = contract.normalize(saved.values);
if (JSON.stringify(values) !== JSON.stringify(saved.values)) throw new Error("Settings are invalid for this package. Export them again.");
export default contract.toRuntimeOptions(values);
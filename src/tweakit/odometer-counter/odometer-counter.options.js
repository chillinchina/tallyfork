// Customized Odometer Counter. Use with package 0.1.0-prototype.1.
import { configurationContract as contract } from "./src/configuration.js";

const saved = {
  "mediaProvenance": [],
  "assetId": "odometer-counter",
  "assetVersion": "0.1.0-prototype.1",
  "configurationSchemaVersion": 1,
  "values": {
    "schemaVersion": 1,
    "value": 10053,
    "from": 0,
    "unit": "",
    "unitStyle": "superscript",
    "grouping": true,
    "trigger": "view",
    "duration": 2.6,
    "steps": 0,
    "bounce": 0.4,
    "speed": 1,
    "font": "serif",
    "fontWeight": 600,
    "fontSize": 96,
    "tracking": -0.03,
    "ink": "#1e3529",
    "unitColor": "#e4572e"
  }
};
if (saved.assetId !== contract.templateId || saved.configurationSchemaVersion !== contract.schemaVersion) throw new Error("Settings do not match this asset configuration contract.");
const values = contract.normalize(saved.values);
if (JSON.stringify(values) !== JSON.stringify(saved.values)) throw new Error("Settings are invalid for this package. Export them again.");
export default contract.toRuntimeOptions(values);
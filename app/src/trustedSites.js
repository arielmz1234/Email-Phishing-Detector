import BRANDS from "./data/brands.json" with { type: "json" };
import COMMON_SITES from "./data/commonSites.json" with { type: "json" };

// Well-known honest sites. They are never treated as copies or as phishing sites.
export const TRUSTED_SITES = new Set([...Object.values(BRANDS).flat(), ...COMMON_SITES]);

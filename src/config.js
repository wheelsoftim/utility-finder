// Single configuration file for Alaska Utility Finder.
// Forks: edit this file to customize branding, base path, examples, and app links.
export const config = {
  appName: "Alaska Utility Finder",
  shortName: "Utilities",
  version: "1.0.0",
  // Must start with "/" and have no trailing slash (use "" to serve at site root "/").
  basePath: "/utilities",
  tagline: "Alaska · Anchorage · Mat-Su · Statewide",
  heading: "Who provides utilities here?",
  description: "Enter an Alaska street address to find electric, natural gas, water, sewer, trash, and internet providers with official phone numbers and start-service links.",

  // Header bar & footer branding. Set brand.show = false to hide the <wot-bar> header.
  brand: {
    name: "Wheels of Tim",
    link: "/",
    show: true,
    // Add hostnames here (e.g. "49thstateproperties.com") to hide the header bar on embedded/partner domains.
    hideOnHosts: [],
  },

  // Links shown in the <wot-bar> header switcher.
  apps: [
    { name: "Utilities", href: "/utilities" },
    { name: "Vote", href: "/vote" },
    { name: "Trash", href: "/trash" },
    { name: "Apps", href: "/apps/" },
    { name: "Home", href: "/" },
  ],

  // Cross-links shown in relevant result cards and footer.
  trashAppUrl: "/trash",
  voteAppUrl: "/vote",
  appsPageUrl: "https://wheelsoftim.com/apps/#web-apps",

  // Quick example chips shown below the search box.
  examples: [
    { label: "Downtown Anchorage", query: "632 W 6TH AVE" },
    { label: "Eagle River", query: "12001 BUSINESS BLVD" },
    { label: "Wasilla", query: "290 E HERNING AVE" },
    { label: "Palmer", query: "350 E DAHLIA AVE" },
  ],

  // Public GIS endpoints (no API keys).
  sources: {
    moaArcgis: "https://services2.arcgis.com/Ce3DhLRthdwbHlfF/arcgis/rest/services",
    msbArcgis: "https://maps.matsugov.us/map/rest/services/OpenData",
    dcraUtilities: "https://maps.commerce.alaska.gov/server/rest/services/Services/CDO_Utilities/MapServer",
    awwuArcgis: "https://services9.arcgis.com/9bTu0Bx1uBAJ9l8T/arcgis/rest/services/AWWU_Certified_Boundaries/FeatureServer",
    recollectApi: "https://api.recollect.net/api",
    censusGeocoder: "https://geocoding.geo.census.gov/geocoder/locations/onelineaddress",
  },

  // Optional anonymous weekly ping (app name, version, hostname only — never addresses or visitor data).
  // Set telemetry: false to disable. Collector URL is empty until enabled on wheelsoftim.com.
  telemetry: true,
  telemetryUrl: "",

  disclaimer: "For informational purposes only. Service territory polygons and municipal boundaries come from public GIS records and may lag recent annexations or line extensions. Always confirm utility service and move-in requirements with your landlord and the provider before starting service.",
};

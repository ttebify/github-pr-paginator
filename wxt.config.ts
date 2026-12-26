import { defineConfig } from "wxt";

export default defineConfig({
  srcDir: "src",
  publicDir: "public",
  manifestVersion: 3,
  manifest: ({ browser }) => ({
    name: "Page Right for GitHub",
    short_name: "Page Right",
    permissions: ["storage"],
    // The page numbers in the Paper and Ink looks.
    web_accessible_resources: [
      { resources: ["fonts/Besley-Variable.woff2"], matches: ["https://github.com/*"] },
    ],
    ...(browser === "firefox" && {
      browser_specific_settings: {
        gecko: {
          // Firefox ties updates and saved data to this ID, so it must never change
          // once the extension is on addons.mozilla.org.
          id: "page-right@ttebify",
          strict_min_version: "140.0",
          data_collection_permissions: { required: ["none"] },
        },
      },
    }),
  }),
});

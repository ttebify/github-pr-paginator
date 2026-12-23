import { defineConfig } from "wxt";

export default defineConfig({
  srcDir: "src",
  publicDir: "public",
  manifestVersion: 3,
  manifest: ({ browser }) => ({
    name: "PR Paginator for GitHub",
    permissions: ["storage"],
    ...(browser === "firefox" && {
      browser_specific_settings: {
        gecko: {
          // Firefox ties updates and saved data to this ID, so it must never change.
          id: "pr-paginator@ttebify",
          strict_min_version: "140.0",
          data_collection_permissions: { required: ["none"] },
        },
      },
    }),
  }),
});

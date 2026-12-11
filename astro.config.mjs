// @ts-check
import { defineConfig } from "astro/config";
import mdx from "@astrojs/mdx";
import sitemap from "@astrojs/sitemap";
import tailwind from "@astrojs/tailwind";
import rehypeKatex from "rehype-katex";
import remarkMath from "remark-math";

// https://astro.build/config
export default defineConfig({
  output: "static",
  site: "https://mranmay.github.io",
  vite: {
    plugins: [{
      name: "neuron-directory-index",
      apply: "serve",
      configureServer(server) {
        // Match the static host's directory-index behavior during local development.
        server.middlewares.use((request, _, next) => {
          if (request.url?.split("?", 1)[0] === "/neurons/") {
            request.url = request.url.replace("/neurons/", "/neurons/index.html");
          }
          next();
        });
      },
    }],
  },
  integrations: [
    mdx(),
    sitemap({
      filter: (url) => !["/about/", "/publications/"].includes(new URL(url).pathname),
    }),
    tailwind(),
  ],
  markdown: {
    remarkPlugins: [remarkMath],
    rehypePlugins: [rehypeKatex],
    shikiConfig: {
      theme: "github-dark-high-contrast",
    },
  },
});

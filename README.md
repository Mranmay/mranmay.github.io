# Mranmay Shetty

Academic portfolio at [mranmay.github.io](https://mranmay.github.io). Astro generates static pages, with publications on the homepage and dedicated research, CV, and blog pages. Use the existing GitHub Pages workflow to deploy by merging into `main`.

## Develop

Use Node 20.19 or later. Install the locked dependencies with `npm ci`, run `npm run dev` for a local preview, and run `npm run build` to generate `dist/`.

## Add a post on GitHub

1. Under `src/content/blog/`, create `my-post.md`. The filename becomes `/blog/my-post/`.
2. Start with the frontmatter below. Dates use YYYY-MM-DD. Add ordinary Markdown below it.
3. Upload images to `public/images/posts/my-post/`. Reference their public paths and describe each image for readers using a screen reader.
4. Commit the post and its images on a branch, then merge the pull request. The blog index, latest writing, RSS feed, and sitemap are generated automatically.

```md
---
title: "A title for the post"
description: "One sentence about the question the post explores."
pubDate: 2026-11-23
author: "Mranmay Shetty"
tags: [neuroscience]
---

Write the post here.

![Description of the plotted result](/images/posts/my-post/figure.webp)
```

For a caption, use `<figure><img src="/images/posts/my-post/figure.webp" alt="Description of the plot" loading="lazy" /><figcaption>What to notice in the figure.</figcaption></figure>`. Optional frontmatter fields are `updatedDate`, `heroImage`, and `heroImageAlt`. Use `$…$` for inline math and `$$` on its own lines for display equations.

For an interactive figure, use a `.mdx` extension, import an Astro component below the frontmatter, and insert it in the text. The existing dynamical-systems post demonstrates this with `RecoveryFigure.astro`.

## Update the portfolio

Edit project descriptions in `src/data/projects.ts`, the homepage introduction in `src/components/Hero.astro`, CV entries in `src/pages/cv.astro`, and publications in `src/data/papers.ts`.

## Homepage neuron data

The homepage and [`/neurons/`](https://mranmay.github.io/neurons/) share the same 150 neurons from mouse primary visual cortex in MICrONS `minnie65` materialization v1300. The cohort retains the positions and colors of 150 cells from the original homepage. It includes 102 dendrite reconstructions and 48 proofread reconstructions with traced axons. The measured skeletons and cell-body meshes are displayed together in one coordinate system. [MICrONS static data](https://tutorial.microns-explorer.org/static-repositories.html) · [Segmentation mesh documentation](https://tutorial.microns-explorer.org/quickstart_notebooks/06-cloudvolume-download-mesh.html)

The explorer includes 529 directed connections with 1,076 documented synapses. Matched recordings supply orientation tuning for 104 cells. The other 46 are marked as having no matched recording. The light that travels along the branches after a click or tap is an illustrative simulation. The homepage renders the same field directly, with a theme-matched first frame while the 3D data loads. [Cell manifest, source data and anatomical accuracy](docs/neurons/README.md)

MICrONS Consortium et al., “Functional connectomics spanning multiple areas of mouse visual cortex,” *Nature* **640**, 435–447 (2025). Adapted under the Creative Commons Attribution 4.0 International license. [Paper](https://doi.org/10.1038/s41586-025-08790-w) · [License](https://creativecommons.org/licenses/by/4.0/) · [MICrONS citation policy](https://www.microns-explorer.org/citation-policy)

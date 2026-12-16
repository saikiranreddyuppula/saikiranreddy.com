This is a [Next.js](https://nextjs.org/) project bootstrapped with [`create-next-app`](https://github.com/vercel/next.js/tree/canary/packages/create-next-app).

## Getting Started

First, run the development server:

```bash
npm run dev
# or
yarn dev
```

Open [http://localhost:3000](http://localhost:3000) with your browser to see the result.

You can start editing the page by modifying `pages/index.tsx`. The page auto-updates as you edit the file.

[API routes](https://nextjs.org/docs/api-routes/introduction) can be accessed on [http://localhost:3000/api/hello](http://localhost:3000/api/hello). This endpoint can be edited in `pages/api/hello.ts`.

The `pages/api` directory is mapped to `/api/*`. Files in this directory are treated as [API routes](https://nextjs.org/docs/api-routes/introduction) instead of React pages.

## Learn More

To learn more about Next.js, take a look at the following resources:

- [Next.js Documentation](https://nextjs.org/docs) - learn about Next.js features and API.
- [Learn Next.js](https://nextjs.org/learn) - an interactive Next.js tutorial.

You can check out [the Next.js GitHub repository](https://github.com/vercel/next.js/) - your feedback and contributions are welcome!

## Deploy on Vercel

The easiest way to deploy your Next.js app is to use the [Vercel Platform](https://vercel.com/new?utm_medium=default-template&filter=next.js&utm_source=create-next-app&utm_campaign=create-next-app-readme) from the creators of Next.js.

Check out our [Next.js deployment documentation](https://nextjs.org/docs/deployment) for more details.

## Portfolio scenes

The section anchors are `#hero`, `#about`, `#journey`, `#travel`, `#tools`,
`#leadership`, `#chicago` and `#contact`. The old `#industries` link resolves
to Engineering. The four chapters between Adventure and Contact share scroll,
visibility and keyboard handling in `components/Chapters.tsx`. Each renderer in
`components/scenes/` owns its drawing resources. Test a running local build
with `npm run test:e2e -- --workers=1` after installing Playwright Chromium.
Set `PLAYWRIGHT_BASE_URL` to test a different local port.

### Mount Rainier

The [National Park Service](https://www.nps.gov/mora/index.htm) lists the
peak elevation as 14,410 ft. The camera views describe the terrain.

United States 3DEP (formerly NED) and global GMTED2010 and SRTM terrain data
courtesy of the U.S. Geological Survey. See [terrain credits](public/rainier/credits.txt).
The 257 × 257 grid uses denser sampling near Columbia Crest, with 1.58× vertical
exaggeration. The light map bakes raking light and terrain shadows into the
surface. Both assets are checked in and served locally.

To regenerate the assets, run `python scripts/rainier.py` from the repository
root with NumPy, SciPy and Pillow installed. The script downloads the relevant
Terrarium elevation tiles. An optional directory argument caches the source
tiles for subsequent runs. No Python tooling is needed for the website build.

The Latin subsets of Cormorant Garamond Light and Space Mono Regular are
served locally. The SIL Open Font Licenses are in `public/fonts/`.

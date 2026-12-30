# Special & Unique Community Projects (`special-projects/`)

Have an original idea, hackathon build, dev tool, game, or unique project outside the 99 curated projects? You can showcase it here!

### How to Feature Your Project
1. Fork [`Akash-C17/projecthub`](https://github.com/Akash-C17/projecthub).
2. Create a folder: `special-projects/<your-project-slug>/`
3. Add your project files (include `index.html` or a `dist/` / `build/` folder if you want it hosted live on GitHub Pages!).
4. Optionally add a `mergeforge.json` in your folder:
   ```json
   {
     "title": "My Unique Project",
     "owner": "your-github-username",
     "category": "AI / DevTool / Game / Web",
     "summary": "One-line description of what makes it special",
     "stack": ["TypeScript", "Canvas"],
     "liveUrl": "https://optional-external-demo-url"
   }
   ```
5. Open a Pull Request! Once merged:
   - Static/built web apps are automatically published live at `https://akash-c17.github.io/projecthub/live/special/<your-project-slug>/`.
   - Your project and `@github-username` (plus any co-builders as **Shared Owners**) appear in the **Special & Unique Projects** section on [MergeForge Showcase](https://akash-c17.github.io/projecthub/showcase).

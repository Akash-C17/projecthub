# Contributing to ProjectHub

Thank you for helping make ProjectHub better for students!

## Before You Start

1. Browse open issues or open a new one using our issue templates.
2. **Comment on the issue first** and ask to be assigned before writing code so two contributors don't work on the same task.

## Making a Change

1. Fork this repository and clone your fork:
   ```bash
   git clone https://github.com/<your-username>/projecthub.git
   cd projecthub
   ```
2. Create a feature branch:
   ```bash
   git checkout -b feat/<short-description>
   ```
3. Install dependencies and run the dev server:
   ```bash
   npm install
   npm run dev
   ```
4. Make your changes and keep PRs focused on a single issue.
5. Verify before committing:
   ```bash
   npm run lint
   npm run build
   ```
6. Commit and push to your fork:
   ```bash
   git add .
   git commit -m "feat: describe your change"
   git push -u origin feat/<short-description>
   ```
7. Open a Pull Request referencing the issue (`Closes #<number>`).

## Suggesting a Project

Want to add a project to `src/data/projects.json`? Use the **Suggest a Project** issue template or the `/submit` page on the website so the repository can be verified against GitHub first.

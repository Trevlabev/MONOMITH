# MONOMITH

GreenKappa Labs — linked screenplay, storyboard and audiovisual preproduction workspace.

Development repository. No production release or deployment is authorized by this initialization. Use only original synthetic samples in this public repository; unpublished scripts, artwork and credentials remain external.

## Prototype 0.1-P
Run `python -m http.server 8000` from repository root, then open http://localhost:8000/ for product information or http://localhost:8000/studio/ for the application. No runtime dependencies, accounts or AI calls. See PROTOTYPE.md. Run `npm test` with Node 20+.

## Browser development preview (GitHub Pages)
The owner has authorized a public **development preview**, not a production release. In [Pages settings](https://github.com/Trevlabev/MONOMITH/settings/pages), select Deploy from a branch, `feat/linked-storyboard-prototype`, `/(root)`, then Save. Expected URL: https://trevlabev.github.io/MONOMITH/ (availability must be verified after configuration). `.nojekyll` allows direct static file serving; relative assets and module imports support the repository subpath. Subsequent commits to the selected branch publish preview updates automatically when Pages builds succeed. Keep this branch as the preview integration target until a dedicated development branch is adopted. Main is unchanged. No build step or server-side API is needed.

The repository and preview are public; no unpublished scripts, artwork, secrets, or real collaborator data belong in committed fixtures. The app stores projects locally, not in GitHub. Browser storage is not authenticated or encrypted by the app and is shared by origin; use only synthetic test material until private hosting is established. Export a JSON backup before updates. `noindex` is not access control. Check the Pages deployment status and live interface before reporting a successful release.

## Preview routes
- Product landing page: https://trevlabev.github.io/MONOMITH/
- Application: https://trevlabev.github.io/MONOMITH/studio/
The studio uses the original root app.js, model.js and style.css; local storage key and schema are unchanged. The landing illustration is conceptual, and feature labels separate prototype capabilities from planned work. Deployment and browser checks remain separate from source commits.

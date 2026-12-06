# abdiarale.com

Personal portfolio of **Abdi Arale**, DevOps & Cloud Engineer (Toronto).

A dependency-free static site: plain HTML, CSS and JavaScript. No build step.

## Pages

| Path | File | Contents |
| --- | --- | --- |
| `/` | `index.html` | Hero with animated Terraform → AWS CLI → Argo CD consoles, problems solved, system-design simulation, experience, Kubernetes lab, debugging case, message form |
| `/projects` | `projects.html` | Problem-first project list |
| `/projects/nexacore-iam` | `projects/nexacore-iam.html` | Case study: retiring a shared AWS root account |
| `/projects/servicehub` | `projects/servicehub.html` | Case study: three-tier AWS platform in Terraform |
| `/projects/secure-file-hosting` | `projects/secure-file-hosting.html` | Case study: secure file hosting |
| `/lab` | `lab.html` | Kubernetes lab simulation + exercises ([kubernetes-lab](https://github.com/abdiarale86/kubernetes-lab)) and CI/CD pipeline simulation |
| `/experience` | `experience.html` | Full work history |
| `/about` | `about.html` | Bio, skills, certifications, clearance |
| `/contact` | `contact.html` | Email, LinkedIn, GitHub, message form |
| — | `404.html` | Not-found page |

## Features

- **System design simulation**: a normal day, a traffic spike (auto scaling) and a database failure (Multi-AZ failover), step by step
- **Kubernetes lab simulation**: scale up, drain a node, rolling update, crash loop
- **Delivery pipeline simulation**: clean release, release blocked by a scan, rollback
- **Message form**: “Have a question? Send me a message”, delivered by email
- Dark (teal / amber) and light (sand / rust) themes, following the OS by default
- Site search with <kbd>Ctrl</kbd>/<kbd>⌘</kbd> + <kbd>K</kbd> or <kbd>/</kbd>
- Respects `prefers-reduced-motion`; responsive down to phone widths

## Structure

```
assets/
  site.css     all styles (design tokens at the top)
  site.js      theme, header, menu, search, loader, reveal, rail, message form
  home.js      hero console story + delivery pipeline simulation
  sims.js      system design + Kubernetes lab simulations
partials/      header, footer, k8s sim, message form (shared by every page)
projects/      case study pages
scripts/
  sync_partials.py
```

### Shared partials

The header, footer, Kubernetes sim and message form live once in `partials/`. Pages mark where they go:

```html
<!--#header--> … <!--/header-->
```

After editing a partial, run:

```bash
python3 scripts/sync_partials.py
```

CI runs it with `--check` and fails if a page is out of date.

## Message form setup (one time)

The form posts to [FormSubmit](https://formsubmit.co), which forwards submissions to `A.arale86@gmail.com`. No account or server needed.

1. After the site is live, send one test message from the form.
2. FormSubmit emails an **activation link** to that address. Click it.
3. Every message after that arrives in the inbox.

To hide the address from the page source, replace the email in `partials/message-form.html` (`data-endpoint`) with the random alias FormSubmit gives you after activation, then run the sync script.

## Run locally

```bash
python3 -m http.server 8080
# open http://localhost:8080
```

Clean URLs (`/projects` → `projects.html`) work on GitHub Pages. Locally, add `.html` (e.g. `/projects/servicehub.html`).

## Deploy (GitHub Pages)

Deployed by GitHub Actions ([`.github/workflows/deploy.yml`](.github/workflows/deploy.yml)). Every push to `main`:

1. **Checks**: JavaScript syntax, partials in sync, HTML validation, internal links.
2. **Deploys** to GitHub Pages if the checks pass. Pull requests run the checks only.

Pages source is set to **GitHub Actions** (Settings → Pages).

To serve it at `abdiarale.com`: remove the custom domain from the old site's repo, add a `CNAME` file containing `abdiarale.com` here, and set the same domain under Settings → Pages.

## Editing content

All content is in the HTML files. The search index is the `INDEX` array in `assets/site.js`. Update it when you add a page or project, and add new pages to `sitemap.xml`.

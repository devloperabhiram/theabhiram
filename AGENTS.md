# AGENTS.md

## Architecture

Static single-page site. Everything — markup, styles, and behavior — lives in `index.html`: CSS in a `<style>` block, JS in a `<script>` block at the end of the body. There is no bundler, framework, or build step.

## Key directories

- `index.html` — the entire site (nav, hero, about, skills, services, experience, achievements, projects, testimonials, contact, footer).
- `assets/` — static images, currently just `profile.png` (the profile/logo photo used in the nav bar and hero section).

## Conventions

- Sections are identified by `id` (`#hero`, `#about`, `#skills`, etc.) and linked from the nav and footer via anchor links.
- Scroll-reveal animations are driven by the `reveal` / `reveal-delay-N` classes plus an IntersectionObserver in the script block.
- Dark/light theme is toggled via a `data-theme` attribute on `<html>`.

## Non-obvious decisions

- The contact section intentionally has no working submit action — the form fields are display-only (no submit button, no JS handler wired to them). Do not re-add a send/submit mechanism unless explicitly asked.
- `showToast()` is still used by the resume-download button, so it was kept even after removing the contact form's submit handler.

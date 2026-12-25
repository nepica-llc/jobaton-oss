# Accessibility Notes

## ARIA Usage Observed

| Component | Role | Usage |
|-----------|------|-------|
| Onboarding dialog | `role="dialog"` with `aria-modal="true"` | Correct modal semantics |
| Onboarding title | `aria-labelledby="onboarding-title"` | Dialog labeled by heading |
| Navigation | `<nav>` element | Semantic landmark |
| Tour skip button | `aria-label="Skip the tour"` | Accessible label for icon-only button |
| Form inputs | Standard `<input>`, `<button>` | Native semantics used |

## Keyboard Interaction

- Tour supports Escape key to skip (`e.key === "Escape"`)
- Standard tab navigation through forms (settings, job creation, resume editor)

## Notes

- Tests primarily use `getByRole()` and `getByText()` locators, which exercise accessibility tree correctness
- No automated accessibility audit (e.g., axe-core) was run as part of this phase
- Recommendation: Add `@axe-core/playwright` integration for WCAG compliance scanning

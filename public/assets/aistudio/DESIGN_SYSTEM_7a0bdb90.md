# Design System — Purple + White

## 1. Brand personality

SAHAR INSTITUTE should feel:
- Bold and direct.
- Academically credible.
- Modern and energetic.
- Clear and reassuring for students and parents.
- Premium without looking flashy.

## 2. Color tokens

| Token | Hex | Usage |
|---|---|---|
| `brand-700` | `#5420B8` | Primary brand, key buttons |
| `brand-600` | `#6D28D9` | Hover and active states |
| `brand-500` | `#7C3AED` | Accent and highlights |
| `brand-100` | `#EDE5FF` | Soft backgrounds |
| `brand-50` | `#F7F3FF` | Section backgrounds |
| `ink` | `#171321` | Main text |
| `muted` | `#6B6675` | Secondary text |
| `border` | `#E8E3EF` | Dividers and card borders |
| `surface` | `#FFFFFF` | Cards and page surfaces |
| `success` | `#15803D` | Success feedback |
| `danger` | `#B42318` | Error feedback |

Use purple as an accent with generous white space. Do not make every section purple.

## 3. Typography

Recommended:
- Headings: Plus Jakarta Sans, weight 700–800.
- Body: Inter, weight 400–500.
- Buttons and labels: Inter, weight 600.

Guidelines:
- Use short, assertive headlines.
- Keep paragraph widths comfortable.
- Use a clear hierarchy from H1 to H3.
- Avoid all-caps for long paragraphs.

## 4. Layout

- Mobile-first responsive design.
- Consistent content container and spacing scale.
- Large hero section with one primary action.
- Clear section separation.
- Cards should use subtle borders and restrained shadows.
- Use consistent corner radii rather than rounding every element excessively.

## 5. Component inventory

### Global
- AnnouncementBar
- Header
- DesktopNavigation
- MobileNavigation
- Footer
- WhatsAppContactButton
- PageContainer
- SectionHeading

### Marketing
- HeroSection
- AdmissionEnquiryForm
- CourseCard
- FacultyCard
- ResultCard
- TestimonialCard
- FAQAccordion
- GalleryGrid
- LocationSection
- CTASection

### Portal
- DashboardShell
- SidebarNavigation
- StatCard
- DataTable
- SearchAndFilter
- StatusBadge
- EmptyState
- FormField
- ConfirmDialog

## 6. Animation principles

Use Framer Motion for purposeful motion only.

| Interaction | Recommended behavior |
|---|---|
| Initial hero | Fade in with a small upward movement |
| Headline | Staggered line or word reveal |
| Section entry | Subtle scroll-triggered fade and rise |
| Cards | Small hover lift and border/color transition |
| Buttons | Quick color and scale transition |
| Images | Gentle hover zoom where appropriate |
| Navigation | Smooth active/hover state |
| Page changes | Short opacity transition, if it does not harm navigation |

Suggested timing:
- Micro-interactions: 120–180 ms.
- Standard transitions: 180–280 ms.
- Section reveals: 350–600 ms.
- Stagger: 40–80 ms between children.

Avoid:
- Large parallax effects.
- Constantly moving backgrounds.
- Long intro animations that delay content.
- Animations that cause layout shifts.
- Motion on every element.

Respect `prefers-reduced-motion`. Content must remain understandable if animation is disabled.

## 7. Accessibility

- Maintain sufficient text/background contrast.
- All controls must be keyboard accessible.
- Provide visible focus states.
- Use semantic headings and landmarks.
- Label every form field.
- Do not communicate status using color alone.
- Provide reduced-motion behavior.

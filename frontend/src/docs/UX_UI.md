# Frontend design

New interface work uses Tailwind CSS v4 and [Paubha](https://paubha.tech), the shadcn-style component set checked into this app. Existing Material UI screens stay as they are until a task is explicitly about replacing them.

## Stack

- Tailwind is loaded from `src/index.css` with `@import "tailwindcss"`.
- Semantic tokens live in `src/styles/tokens.css` and are mapped in `src/styles/theme.css`.
- Components are copied in with `npx paubha add <name>`. The registry is `components.json`.
- Shared class helper: `src/lib/cn.ts`.

Do not add a `tailwind.config.js`. Do not put a universal `margin` or `padding` reset outside `@layer base`. Unlayered CSS overrides Tailwind utilities.

## Color

Use semantic utilities, not raw palette classes or hex values:

- Surfaces: `bg-bg-primary`, `bg-bg-secondary`, `bg-bg-elevated`
- Text: `text-fg-primary`, `text-fg-secondary`, `text-fg-tertiary`
- Lines: `border-border-default`, `border-border-strong`
- Status: `bg-bg-success-subtle`, `text-fg-error`, and the matching Badge variants
- Focus: `focus-visible:shadow-[var(--shadow-glow-focus)]`

## Type

Product screens use one sans and the sizes in `src/styles/theme.css`. Do not set a second font family, and do not use Tailwind’s default scale (`text-xs`, `text-sm`, `text-base`, `text-lg`, `text-xl`, `text-2xl`, `text-3xl`) or an arbitrary `text-[…]`. Those sizes do not match the tokens, so two screens that look “similar” end up at different sizes.

Care and admin work is read quickly, often on a shared monitor. Anything a person must read to finish a task is at least 14px. 12px (`text-ui-xs`, Badge `size="sm"`) is not used. Display sizes above `text-display-xs` are for marketing, not the product.

| Role | Class | Size (desktop) | Weight | Use |
| --- | --- | --- | --- | --- |
| Page title | `text-display-xs` | 24px | 600 | One `h1` per screen |
| Record value | `text-body-md` | 16px | 400, name 500 | Table cells, the value a person scans |
| Task text | `text-body-sm` | 14px | 400 | Description, breadcrumb, inputs, pagination, secondary lines such as email |
| Status | Badge `size="lg"` (`text-ui-md`) | 14px | 500 | Role and status chips |
| Column title | `text-ui-sm` | 13px | 500 | `TableHead` only. Do not restyle it |

### Responsive type (root — do not per-page)

Mobile density is controlled once in `src/styles/responsive-type.css`, imported from `index.css`. It scales `html` rem and re-locks `--text-*` tokens under 768px / 480px so **admin, client, and worker** all pick it up. Prefer token classes everywhere; do not add page-level `text-[…]` or mobile `text-*` overrides for “make fonts smaller.” Spacing stays on px tokens, so layout does not shrink with type. Task text stays ≥14px after scaling.

Dates, counts, pages, money, and identifiers use `tabular-nums` so columns stay aligned. Do not add `leading-*` or `tracking-*` on these classes; the token already sets line height and letter spacing. A supporting sentence stays within `max-w-2xl`.

## Components

Before building a button, input, select, badge, table, or dialog, check Paubha and add it:

```bash
npx paubha add table
```

Tables use `Table`, `TableHeader`, `TableBody`, `TableRow`, `TableHead`, and `TableCell` from `src/components/ui/table`. Status labels use `Badge`. Give every table an `aria-label`.

Long writing uses `RichTextField` from `src/components/ui/rich-text/RichTextField.jsx`. Professional summary and each job description use that same field: one toolbar, `text-body-sm` in the writing area, a hairline `border-border-default` that becomes `border-border-brand` while focused, and a plain-text count. Do not add a second editor or a plain textarea for those two.

A phone number uses `PhoneNumberField` from `src/components/ui/fields/PhoneField.jsx`. The country list comes from the phone number library. The number is checked for the selected country and saved in international form. Work-history reference phones use this field, and that control sits on the same row and at the same height as the reference email field. Do not add a plain text box that only accepts an Australian mobile.

A required label keeps a red asterisk (`text-fg-error`). The asterisk is hidden from assistive tech; the control itself stays `required`. Work history and reference labels use that same red asterisk.

Text fields, time fields, and selects share one chrome, owned by `Input` in `src/components/ui/input`. At rest the fill is `bg-bg-secondary` and the line is a single `border-border-default`. Hover moves that line to `border-border-strong`. **Focus is a minimal 1px `border-border-brand` only** — the fill returns to `bg-bg-primary`, with **no** second ring, **no** `shadow-glow-focus`, and **no** outer blue halo on the field. An invalid field uses one `border-border-error`. A native select uses the same rule (`filterSelectClass` / `filterFieldClass`): brand border on focus, never a glow. Do not give a field its own border, fill, or focus shadow. Buttons and icon controls may still use `shadow-glow-focus` for keyboard focus; **inputs do not**.

### Admin directory filter bars

Filter panels on list pages (clients, timesheets, care record logs, references, users) keep one horizontal flex row of controls. Every control in that row shares the same height and chrome as `DateField` / `Input` at `size="md"` (`h-10`):

- Text search and id fields use `Input` with `size="md"` and `className="bg-bg-secondary focus-within:bg-bg-primary"` (leading search icon allowed).
- Native selects use `filterSelectClass` from `src/components/admin/RecordCard` (same secondary fill, brand border on focus, no focus glow).
- Dates always use `DateField` with `size="md"` so they sit on the same baseline as text and selects. Do not leave DateField at a taller size next to `h-10` siblings.
- Labels above each control are `text-body-sm font-medium text-fg-secondary` with `mb-1.5`.
- Reset stays a `Button` `variant="secondary"` `size="md"` with `h-10` so it aligns with the fields.
- Show/Hide filters lives in the page header next to Export/Refresh; the panel itself is a bordered elevated card.

Do not mix `bg-bg-primary` / `bg-bg-elevated` one-off inputs with `DateField` on the same filter row. If a date picker is present, every sibling field must match it.

A data table is one frame. The column titles stay above the scrollbars, and the footer (rows per page, page, previous, and next) stays pinned under them. Both scrollbars start at the first row. Sideways scrolling moves the titles with the rows so the columns stay aligned. Pass that footer through the `footer` prop and give the frame a height with `containerClassName` (usually `min-h-0 flex-1` inside a viewport-height page). Do not put pagination in the page flow under the table, where it disappears as the rows move.

The document stays `class="light"` on `<html>` until the navbar and sidebar have a dark theme. Paubha otherwise follows the operating system and new screens turn dark beside the light shell.

## Layout

Admin pages keep `WorkerNavbar` and `AdminSidebar`. Account, worker, and client detail screens share `AdminPage`, `AdminBreadcrumb`, `DetailHeader`, and `RecordCard` in `src/components/admin`. Do not add a page CSS file for those screens. The sidebar is Tailwind, not Material UI. The navbar is 70px tall, and 84px at 768px and below. The sidebar starts on that line and runs to the bottom of the viewport. The top of the sidebar keeps role badges (and the collapse control) with 12px padding. Avatar and display name sit in the bottom footer above Sign Out—not in the header, with a hairline divider between the profile row and Sign Out. Sign Out opens shared `SignOutConfirmDialog` (`FormDialog`: Cancel + destructive confirm). Do not put a spacer or an empty block between the navbar and the badge row.

The same control collapses and expands the sidebar on every screen. Expanded, it is 280px and shows labels. Collapsed, it is a 72px icon rail. Sidebar controls use `cursor-pointer`. Icons and the logout control keep 12px inside the rail so they do not sit on the border.

From 900px the page sits to the right of the sidebar width (`--admin-sidebar-width`): 280px when open, 72px when closed. Below 900px the rail stays at 72px, and expanding it opens the 280px menu over the page. The horizontal inset of the page is 16px on both sides and does not grow when the sidebar opens or closes. The content fills that space. Do not center it in a max width that leaves an empty band beside the table.

A dialog keeps its title fixed, then its tabs, then a scrolling body, then the actions. The scrollbar starts at the body, under the title and tabs, and the action row stays pinned. Its width and height stay the same when the tab content changes; shorter content leaves empty space in the body, and longer content scrolls there. Fields inside use the same label and value sizes as a record card.

Form dialogs use `FormDialog` from `src/components/ui/dialog`. Below 640px the dialog covers the viewport: no outer margin, no rounded corners, and the title, scrolling body, and actions each keep their own band. The close control is a 40px target. The title is `text-body-lg` and becomes `text-display-xs` from 640px up. Body text stays `text-body-sm` or `text-body-md`. The footer stacks: the note on its own line, then the actions in a two-column row that fills the width. Respect the safe-area inset so the title and actions stay clear of the screen edges. From 640px up it is a centered card again, 16px in from the viewport. `size="default"` is 440px wide. `size="wide"` is for a long form and grows to 80rem, still capped by the viewport. Do not build a one-off modal frame. Escape and the close control take the same cancel path, including an unsaved-changes check. Outside click does not close it.

A side editor, such as edit availability, uses `FormDrawer` from the same folder. It keeps the same title, scrolling body, and pinned actions. Below 640px the drawer covers the viewport, edge to edge. From 640px up it is a full-height panel on the right, 36rem wide and capped by the screen, with the page still visible behind the overlay. Do not build a separate drawer frame.

Record tabs (`RecordTabs`) are a true tab strip, not a segmented pill track. The list has a hairline `border-y border-border-default`. Each tab is label-width, `h-12` (same height as default text fields), with a `border-b-2` that sits on the bottom rule (`-mb-px`). The selected tab uses `border-border-brand`, `text-fg-brand`, and medium weight. Idle tabs use `border-transparent` and `text-fg-secondary`. Hover (unselected only) moves the underline to `border-border-strong` and the label to `text-fg-primary`—never the brand fill—so hover stays distinct from selected. Prefer wrapping over a horizontal scrollbar when labels do not fit; avoid `overflow-x-auto` on short section strips (profile, settings). Do not put record tabs on a `bg-bg-secondary` pill track. On the dashboard, directory shortcuts stay on the title row; those stay a bordered elevated track, separate from `RecordTabs`.

Add user is `/users/add`, inside the same navbar and sidebar as the directory. The form uses shared Paubha `Input`, `PhoneField` / `PhoneNumberField`, and `filterSelectClass` — not one-off bare `<input>` chrome. Fields: first name, last name, email, phone (optional), password, role. Role choices come from the directory filters (`worker`, `client`, `employer`, `admin`). By default the account is **unverified**: create sends the same verification email as public signup; opening the link marks `isVerified`. Admins may opt in to “Mark verified now (skip email)” when creating staff they already trust. Labels are `text-body-sm font-medium`, values use `Input` `size="md"` (`text-body-sm`), and the fields sit 16px apart.

An account, worker, or client record leads with the name, then the status badges, then one description. Header actions sit at the end of that row and wrap underneath on a narrow screen. Inside a card, the label is `text-body-sm` and the value is `text-body-md`. On a narrow screen the label sits above the value. From `sm` upward the labels share one column and the values share the next, so email, phone, money, and skill lists read down the page. Dates, counts, money, and phone numbers use `tabular-nums`.

The page scrollbar belongs to the content under the navbar. The navbar stays fixed, and the scrollbar track starts at the navbar's bottom edge: 70px from 769px up, 84px at 768px and below. Do not scroll the document, which draws that track through the navbar. Page content starts 24px below the navbar. A table footer control, such as the rows select, keeps at least 16px from the frame. Filter fields sit 16px apart. A select hides the browser arrow and draws its own 12px inside the right edge, with text padding beyond that icon so the label and the arrow do not meet.

Filters sit in one column on a phone and wrap into a grid as the width grows. Search, filters, sort, and pagination belong in the URL.

## Client settings

Client settings pages live under `/client/settings/*` (General, Language & region, Notifications, Consents & privacy, Security). They use `WorkerNavbar` + `ClientSidebar` with the **same page margins as worker and admin shells**: content `px-4 pb-10`, title block supplies the top `pt-6`, rail `ml-[72px]` below 900px, then `--client-sidebar-width` from 900px. The shell is `h-dvh max-h-dvh overflow-hidden contain-paint` so only `main` scrolls—never the document. On `main` use `overflow-y-auto overflow-x-clip` (not `overflow-x-hidden`) so sticky section tabs keep working. Content is full width — do not center in `max-w-3xl` or leave an empty band beside the form.

Shared pieces: `ClientSettingsShell` (page title + horizontal section tabs using the same underline pattern as `RecordTabs`) and `SettingsPrimitives` (`SettingsCard`, `SettingsRow`, `SettingsToggle`). Section tabs are `h-12`, sticky at `top-0` inside `main`, with `bg-bg-secondary` so form cards pass underneath cleanly; do not put a scrollbar on the tab row (wrap if needed). `statusBanner` renders **below** the sticky tabs (not between title and tabs) so switching sections does not shift the tab bar. Focused fields keep a single 1px brand border (`border-border-brand`) with no ring or shadow. Do not introduce a second settings chrome or MUI on these screens. Toggles are switch buttons with `aria-checked`; selected brand fill matches other Paubha controls. Save actions sit in the card footer, right-aligned. Supporting copy may keep `max-w-2xl`; the page column itself fills the content area.

After admin verifies a profile, matching-related notification toggles still apply; unverified accounts see a warning banner on General but can still edit locale, consents, notifications, and password.

## Client profile

Client profile pages live under `/client/profile` (Basic information, Care preferences, Communication). They use `ClientProfileShell` with the same shell margins, `contain-paint` scroll ownership, and sticky `h-12` underline section tabs as settings. These screens reuse `SettingsCard` / `SettingsRow` / `SettingsToggle`, Paubha `Checkbox`, `TextField`, `DateField`, `PhoneNumberField`, `SuburbSearchField` (WA suburb list for service regions), `Badge`, `Button`, and Paubha `Skeleton`. Do not keep Material UI or page CSS files on these screens. Save and Reset sit in the last card footer, right-aligned. Organization accounts hide Care preferences and show a warning banner instead. When the profile is verified, Basic information locks account type / organization name / ABN and shows a `StatusBanner` with `variant="locked"` (SettingsCard chrome, lock icon, success status badge)—not a warning wash. Section `statusBanner`s sit under the sticky tabs so the tab row stays aligned across Basic / Preferences / Communication. `StatusBanner` keeps semantic color on the icon/badge; title uses `text-fg-primary` and body `text-fg-secondary`.

Loading: show `ProfileFormSkeleton` (layout-matched cards/fields) only while TanStack Query `isLoading` — i.e. no cached data yet. Do not replace the form with a skeleton on background refetch (`isFetching` with data). `ClientProfileShell` prefetches basic / preferences / communication on mount so tab switches stay warm; section tabs may skeleton briefly until the full profile resolves (for org vs individual nav).

Communication matches Care preferences patterns: method + language in `sm:grid-cols-2` with Paubha `SelectV2` (`size="lg"`, secondary fill); accessibility needs use the Add + chip row; notes use compact `RichTextField` without duplicating the card title as a field label.

Basic information uses the same dense grids: account type via `SelectV2`; service address fields in `sm:grid-cols-2` (street full-width); suburb via `SuburbSearchField` (selecting a WA suburb can fill postcode and state); state via `SelectV2` with AU codes; Additional details uses `flex flex-col` stacking that becomes `lg:flex-row` with equal `flex-1` columns for NDIS, emergency name, and AU-locked emergency phone (`lockCountry`, `isValidAuPhone` / `toE164Au`). Do not use left-label / right-control `SettingsRow` for these short fields.

Care preferences layout: pair short selects and dates in `sm:grid-cols-2` (no left-label / right-control `SettingsRow` that leaves a large empty band). Preference selects (gender, age group, session duration) and Basic Information selects use shared `ProfileFieldSelect` (`SelectV2` / `SelectTriggerV2` `size="lg"`, `text-ui-sm` labels matching `Field`/`TextField`, `h-12` + `px-3` secondary fill)—so State/Postcode and other grid pairs stay aligned. Do not use a native `<select>` or a taller `text-body-sm` select label beside text inputs. Tag lists (regions, allergies, faith, observances, habits, interests, values) share one Add + chip pattern; Add is `Button` secondary `md` at `h-12` beside the field—not a full-width control. Faith is stored as a string array (legacy comma-separated values are coerced on read/write). Notes and special requirements use compact `RichTextField` (`min-h-24` editor, 800 char count), not plain textareas. On validation failure, scroll the first invalid field into view inside `main` and focus it; required group errors (categories, regions) stay inline under that section.

## Writing

Controls name the action. Empty states say what is missing. Errors say what failed and how to try again. Do not rely on color alone for status.

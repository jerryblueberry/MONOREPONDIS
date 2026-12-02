# SAJAN KOIRALA

**Full-Stack Software Engineer | AI Applications · React · Next.js · Node.js**

Kathmandu, Nepal · +977 9861816233 · sajankoi46@gmail.com  
[GitHub](https://github.com/sajankoirala) · [LinkedIn](https://www.linkedin.com/in/sajankoirala) · [hitechgroupnepal.com](https://www.hitechgroupnepal.com) · [yatrahimalaya.com](https://www.yatrahimalaya.com) · [wholesaledai.com](https://wholesaledai.com)

---

## Professional summary

Full-Stack Software Engineer who builds production web, mobile, and SaaS products and integrates LLM and document features into those products. Delivers React and Next.js interfaces, Node.js and Django APIs, and the data layer behind them in PostgreSQL and MongoDB. Shipped a multi-role care platform where document suggestions are reviewed before they become profile data, a tourism assistant that answers from retrieved CMS content, a wholesale marketplace across web and mobile, and a parametric Three.js product site. Deploys with Docker, Nginx on AWS EC2, and Cloudflare Workers.

---

## Technical skills

**AI application engineering** — LLM API integration (Groq, LangChain), RAG, local embeddings, pgvector, hybrid retrieval, OCR review workflows, structured outputs

**Frontend** — React, Next.js, TypeScript, Tailwind CSS, TanStack Query, Zustand

**Backend** — Node.js, Express.js, Django, REST APIs, JWT, role-based access

**Databases and data** — PostgreSQL, Prisma, pgvector, MongoDB, Redis

**Realtime and async** — Django Channels, WebSockets, Redis, Mongo outbox, scheduled jobs

**Cloud and delivery** — Docker, AWS EC2, Nginx, Cloudflare Workers, Caddy, Linux, SSL

**Mobile and interface** — React Native, Expo, Three.js, React Three Fiber, GSAP

---

## Professional experience

### Full-Stack Engineer — Aecus Tech
**Jan 2025 – Present** · Remote · Australia-facing care SaaS

- Build worker, client, employer, and admin areas in React (Vite) and Express, with JWT sessions and Google sign-in.
- Send document uploads to a separate intelligence service and store its field suggestions, confidence, and issues in a review record, not on the verified profile.
- Require an admin decision on each field — accept, correct, or reject — before a certificate is updated, and write an audit entry when extraction is applied.
- Run certificate-expiry checks and email through a Mongo outbox with a lock, so overlapping scheduled calls do not double-send.

### Full-Stack Engineer — Hi-Tech Group Nepal
**Aug 2026 – Present** · Contract · Kathmandu · [hitechgroupnepal.com](https://www.hitechgroupnepal.com)

- Shipped the public site for Hi-Tech uPVC on Cloudflare Workers, including catalog, gallery, guide, and service-area pages from validated JSON.
- Generate window and door frames in Three.js from meter-scale opening specs, instead of loading downloaded 3D files.
- Animate casement, sliding, tilt-and-turn, folding, and French units so the handle moves before the leaf, and let finish, hardware, and glazing update that same model.
- Render on demand by device tier: capable browsers get live WebGL, others get pre-rendered sequences, and missing WebGL or reduced motion falls back to stills.

### Full-Stack & Mobile Developer — WholesaleDAI
**2024 – Present** · Independent product · [wholesaledai.com](https://wholesaledai.com)

- Built a wholesale marketplace on Django and PostgreSQL: a React buyer storefront, a Next.js seller and staff dashboard, and an Expo app on the same REST API.
- Separate buyer and seller accounts, and let a seller update line status while staff update the order.
- Use Redis for cache and for Django Channels at a shared WebSocket; the dashboard listens on that socket, and the storefront polls notifications.
- Run the API on AWS EC2 with Docker Compose (PostgreSQL, Redis, Daphne) behind Nginx and HTTPS.

### Software Engineering Intern — Amnil Technologies
**Jan 2023 – Mar 2023** · Kathmandu

- Built Expo and React Native screens and Node/Express APIs with PostgreSQL and Prisma in a shared Git workflow.
- Added request validation, Swagger documentation, Cloudinary uploads, logging, and error handling.

### Junior Web Developer — Encodes Technologies
**Aug 2022 – Jan 2023** · Kathmandu

- Built responsive pages from design mockups for school and restaurant clients, and kept layouts consistent across browsers and screen sizes.

---

## Selected projects

### Yatra Himalaya — Tourism CMS and grounded assistant
Solo · [yatrahimalaya.com](https://www.yatrahimalaya.com) · 2025 – Present

Next.js public site and admin CMS for treks and company content. The assistant answers from that content, not from an ungrounded prompt.

- Ingest CMS records into chunks, embed them locally, store the vectors in PostgreSQL (pgvector), and retrieve with vector plus keyword search.
- Generate the reply with Groq through LangChain, constrained to the retrieved context, and return a low-confidence answer when retrieval is empty. Appointment requests use a guided flow.

**Stack:** Next.js, Express, Prisma, PostgreSQL, pgvector, LangChain, Groq, Docker

### AecusCare — Document review on a care platform
Aecus Tech · 2025 – Present

The host application does not treat model output as compliance data.

- Staff see suggested fields with confidence and source, and only accepted or corrected values are written onto the worker certificate.
- The review record and the audit log stay separate from the live profile.

**Stack:** React, Vite, Tailwind CSS, TanStack Query, Zustand, Node.js, Express, MongoDB

### Hi-Tech uPVC — Parametric product studio
Hi-Tech Group Nepal · [hitechgroupnepal.com](https://www.hitechgroupnepal.com) · Aug 2026 – Present

- Visitors filter windows, doors, and panels, then send a quote through WhatsApp from the product page.
- The studio plays the selected opening and updates finish, hardware, and glazing on one generated model.

**Stack:** Next.js, TypeScript, Tailwind CSS, Three.js, React Three Fiber, GSAP, Cloudflare Workers

### WholesaleDAI — Shared marketplace API
Independent product · [wholesaledai.com](https://wholesaledai.com) · 2024 – Present

- Buyers, sellers, and the Expo app use one catalog and order API.
- Seller line status and staff order status are updated on different fields of the same order.

**Stack:** Django, PostgreSQL, Redis, Django Channels, React, Next.js, Expo

### Pet community — Social app with geospatial posts
Final-year project · Expo · Node.js · MongoDB

Mobile social app for pet owners: wellbeing updates, interaction, share, chat, and lost-and-found posts.

- Filter nearby posts with MongoDB geospatial queries (`2dsphere`), including lost-and-found discovery on a map.
- Support chat and share flows between owners around those posts.

**Stack:** Expo, React Native, Node.js, Express, MongoDB geospatial

---

## Education

**Bachelor of Information Technology (BIT)**  
IIMS College — UCSI University pathway, Kathmandu, Nepal · 2024

**Higher Secondary Education (+2 Science)**  
Kathmandu World School, Bhaktapur, Nepal

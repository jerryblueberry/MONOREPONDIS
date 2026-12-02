#!/usr/bin/env python3
"""ATS-friendly two-page CV, Version B. Generated from audited evidence."""

from docx import Document
from docx.shared import Pt, Inches, RGBColor, Twips
from docx.enum.text import WD_TAB_ALIGNMENT, WD_LINE_SPACING
from docx.opc.constants import RELATIONSHIP_TYPE as RT
from docx.oxml.ns import qn
from docx.oxml import OxmlElement

OUT = (
    "/Users/sajankoirala/Documents/Sajan Personal/SAASNDIS/docs/cv-version-b/"
    "cv_version_b.docx"
)

NAVY = RGBColor(0x1B, 0x3A, 0x4B)
DARK = RGBColor(0x1A, 0x1A, 0x1A)
MUTED = RGBColor(0x5C, 0x65, 0x70)
RULE = "1B3A4B"
CONTENT_WIDTH = Inches(7.14)


def set_run(run, *, bold=False, size=10.5, color=DARK, italic=False):
    run.bold = bold
    run.italic = italic
    run.font.size = Pt(size)
    run.font.color.rgb = color
    run.font.name = "Calibri"
    run._element.rPr.rFonts.set(qn("w:eastAsia"), "Calibri")


def set_spacing(paragraph, *, before=0, after=2, line=230):
    fmt = paragraph.paragraph_format
    fmt.space_before = Pt(before)
    fmt.space_after = Pt(after)
    fmt.line_spacing_rule = WD_LINE_SPACING.EXACTLY
    fmt.line_spacing = Twips(line)


def mark_keep(paragraph, *, next_para=False, lines=False):
    p_pr = paragraph._p.get_or_add_pPr()
    if next_para:
        p_pr.append(OxmlElement("w:keepNext"))
    if lines:
        p_pr.append(OxmlElement("w:keepLines"))


def add_bottom_border(paragraph, color=RULE, sz="10"):
    p_pr = paragraph._p.get_or_add_pPr()
    p_bdr = OxmlElement("w:pBdr")
    bottom = OxmlElement("w:bottom")
    bottom.set(qn("w:val"), "single")
    bottom.set(qn("w:sz"), sz)
    bottom.set(qn("w:space"), "1")
    bottom.set(qn("w:color"), color)
    p_bdr.append(bottom)
    p_pr.append(p_bdr)


def add_hyperlink(paragraph, text, url, size_pt=10):
    part = paragraph.part
    r_id = part.relate_to(url, RT.HYPERLINK, is_external=True)
    hyperlink = OxmlElement("w:hyperlink")
    hyperlink.set(qn("r:id"), r_id)
    new_run = OxmlElement("w:r")
    r_pr = OxmlElement("w:rPr")
    color = OxmlElement("w:color")
    color.set(qn("w:val"), "1B3A4B")
    r_pr.append(color)
    underline = OxmlElement("w:u")
    underline.set(qn("w:val"), "single")
    r_pr.append(underline)
    size = OxmlElement("w:sz")
    size.set(qn("w:val"), str(int(size_pt * 2)))
    r_pr.append(size)
    fonts = OxmlElement("w:rFonts")
    fonts.set(qn("w:ascii"), "Calibri")
    fonts.set(qn("w:hAnsi"), "Calibri")
    r_pr.append(fonts)
    new_run.append(r_pr)
    text_elem = OxmlElement("w:t")
    text_elem.set(qn("xml:space"), "preserve")
    text_elem.text = text
    new_run.append(text_elem)
    hyperlink.append(new_run)
    paragraph._p.append(hyperlink)
    return hyperlink


def add_heading(doc, text):
    p = doc.add_paragraph()
    set_spacing(p, before=9, after=2, line=220)
    set_run(p.add_run(text.upper()), bold=True, size=11, color=NAVY)
    add_bottom_border(p)
    mark_keep(p, next_para=True)
    return p


def add_text(doc, text, **kwargs):
    before = kwargs.pop("before", 0)
    after = kwargs.pop("after", 1)
    line = kwargs.pop("line", 226)
    p = doc.add_paragraph()
    set_spacing(p, before=before, after=after, line=line)
    set_run(p.add_run(text), **kwargs)
    return p


def add_runs(doc, parts, *, before=0, after=0, line=214):
    p = doc.add_paragraph()
    set_spacing(p, before=before, after=after, line=line)
    for text, kwargs in parts:
        set_run(p.add_run(text), **kwargs)
    return p


def add_linked_line(doc, parts, *, size=9.5, before=0, after=1, line=210, color=MUTED, italic=True):
    p = doc.add_paragraph()
    set_spacing(p, before=before, after=after, line=line)
    for index, part in enumerate(parts):
        if index:
            set_run(p.add_run("  ·  "), size=size, color=color)
        if isinstance(part, tuple):
            add_hyperlink(p, part[0], part[1], size_pt=size)
        else:
            set_run(p.add_run(part), size=size, color=color, italic=italic)
    return p


def add_bullet(doc, text, *, keep_next=False):
    p = doc.add_paragraph(style="List Bullet")
    set_spacing(p, before=0, after=1, line=222)
    p.paragraph_format.left_indent = Inches(0.2)
    mark_keep(p, next_para=keep_next, lines=True)
    if p.runs:
        p.runs[0].text = text
        set_run(p.runs[0], size=10.5, color=DARK)
    else:
        set_run(p.add_run(text), size=10.5, color=DARK)
    return p


def add_role(doc, title, dates, meta, bullets):
    p = doc.add_paragraph()
    set_spacing(p, before=6, after=0, line=220)
    mark_keep(p, next_para=True)
    p.paragraph_format.tab_stops.add_tab_stop(CONTENT_WIDTH, WD_TAB_ALIGNMENT.RIGHT)
    set_run(p.add_run(title), bold=True, size=11, color=DARK)
    set_run(p.add_run("\t" + dates), size=9.5, color=MUTED, italic=True)
    meta_line = add_linked_line(doc, meta, before=0, after=1)
    mark_keep(meta_line, next_para=True)
    for index, bullet in enumerate(bullets):
        add_bullet(doc, bullet, keep_next=index < len(bullets) - 1)


def add_project(doc, title, meta, summary, functions, stack):
    title_p = add_text(doc, title, bold=True, size=11, before=5, after=0, line=220)
    mark_keep(title_p, next_para=True)
    meta_line = add_linked_line(doc, meta, before=0, after=1)
    mark_keep(meta_line, next_para=True)
    if summary:
        summary_p = add_text(doc, summary, size=10.5, before=0, after=1, line=222)
        mark_keep(summary_p, next_para=True)
    for item in functions:
        add_bullet(doc, item, keep_next=True)
    stack_p = add_runs(
        doc,
        [
            ("Stack: ", {"bold": True, "size": 9.5, "color": NAVY}),
            (stack, {"size": 9.5, "color": MUTED}),
        ],
        before=0,
        after=1,
        line=206,
    )
    mark_keep(stack_p, lines=True)


def main():
    doc = Document()
    for section in doc.sections:
        section.page_width = Inches(8.5)
        section.page_height = Inches(11)
        section.top_margin = Inches(0.52)
        section.bottom_margin = Inches(0.48)
        section.left_margin = Inches(0.68)
        section.right_margin = Inches(0.68)
        section.header_distance = Inches(0.3)
        section.footer_distance = Inches(0.3)

    normal = doc.styles["Normal"]
    normal.font.name = "Calibri"
    normal.font.size = Pt(10.5)
    normal.font.color.rgb = DARK

    name = doc.add_paragraph()
    set_spacing(name, before=0, after=0, line=260)
    set_run(name.add_run("SAJAN KOIRALA"), bold=True, size=20, color=DARK)

    add_text(
        doc,
        "Full-Stack Software Engineer  |  AI Applications  ·  React  ·  Next.js  ·  Node.js",
        bold=True,
        size=11,
        color=NAVY,
        before=1,
        after=1,
        line=216,
    )
    add_text(
        doc,
        "Kathmandu, Nepal    ·    +977 9861816233    ·    sajankoi46@gmail.com",
        size=10,
        color=MUTED,
        before=0,
        after=0,
        line=200,
    )
    links = add_linked_line(
        doc,
        [
            ("GitHub", "https://github.com/sajankoirala"),
            ("LinkedIn", "https://www.linkedin.com/in/sajankoirala"),
            ("hitechgroupnepal.com", "https://www.hitechgroupnepal.com"),
            ("yatrahimalaya.com", "https://www.yatrahimalaya.com"),
            ("wholesaledai.com", "https://wholesaledai.com"),
        ],
        size=10,
        before=1,
        after=1,
        line=200,
        italic=False,
    )
    add_bottom_border(links, sz="12")

    add_heading(doc, "Professional summary")
    add_text(
        doc,
        "Full-Stack Software Engineer who builds production web, mobile, and SaaS products and integrates "
        "LLM and document features into those products. Delivers React and Next.js interfaces, Node.js and "
        "Django APIs, and the data layer behind them in PostgreSQL and MongoDB. Shipped a multi-role care "
        "platform where document suggestions are reviewed before they become profile data, a tourism assistant "
        "that answers from retrieved CMS content, a wholesale marketplace across web and mobile, and a "
        "parametric Three.js product site. Deploys with Docker, Nginx on AWS EC2, and Cloudflare Workers.",
        size=10.5,
        before=1,
        after=1,
        line=226,
    )

    add_heading(doc, "Technical skills")
    skills = [
        ("AI application engineering", "LLM API integration (Groq, LangChain), RAG, local embeddings, pgvector, hybrid retrieval, OCR review workflows, structured outputs"),
        ("Frontend", "React, Next.js, TypeScript, Tailwind CSS, TanStack Query, Zustand"),
        ("Backend", "Node.js, Express.js, Django, REST APIs, JWT, role-based access"),
        ("Databases and data", "PostgreSQL, Prisma, pgvector, MongoDB, Redis"),
        ("Realtime and async", "Django Channels, WebSockets, Redis, Mongo outbox, scheduled jobs"),
        ("Cloud and delivery", "Docker, AWS EC2, Nginx, Cloudflare Workers, Caddy, Linux, SSL"),
        ("Mobile and interface", "React Native, Expo, Three.js, React Three Fiber, GSAP"),
    ]
    for label, value in skills:
        add_runs(
            doc,
            [
                (label, {"bold": True, "size": 10.5, "color": NAVY}),
                ("   " + value, {"size": 10.5, "color": DARK}),
            ],
        )

    add_heading(doc, "Professional experience")
    add_role(
        doc,
        "Full-Stack Engineer — Aecus Tech",
        "Jan 2025 – Present",
        ["Remote", "Australia-facing care SaaS"],
        [
            "Build worker, client, employer, and admin areas in React (Vite) and Express, with JWT sessions and Google sign-in.",
            "Send document uploads to a separate intelligence service and store its field suggestions, confidence, and issues in a review record, not on the verified profile.",
            "Require an admin decision on each field — accept, correct, or reject — before a certificate is updated, and write an audit entry when extraction is applied.",
            "Run certificate-expiry checks and email through a Mongo outbox with a lock, so overlapping scheduled calls do not double-send.",
        ],
    )
    add_role(
        doc,
        "Full-Stack Engineer — Hi-Tech Group Nepal",
        "Aug 2026 – Present",
        ["Contract", "Kathmandu", ("hitechgroupnepal.com", "https://www.hitechgroupnepal.com")],
        [
            "Shipped the public site for Hi-Tech uPVC on Cloudflare Workers, including catalog, gallery, guide, and service-area pages from validated JSON.",
            "Generate window and door frames in Three.js from meter-scale opening specs, instead of loading downloaded 3D files.",
            "Animate casement, sliding, tilt-and-turn, folding, and French units so the handle moves before the leaf, and let finish, hardware, and glazing update that same model.",
            "Render on demand by device tier: capable browsers get live WebGL, others get pre-rendered sequences, and missing WebGL or reduced motion falls back to stills.",
        ],
    )
    add_role(
        doc,
        "Full-Stack & Mobile Developer — WholesaleDAI",
        "2024 – Present",
        ["Independent product", ("wholesaledai.com", "https://wholesaledai.com")],
        [
            "Built a wholesale marketplace on Django and PostgreSQL: a React buyer storefront, a Next.js seller and staff dashboard, and an Expo app on the same REST API.",
            "Separate buyer and seller accounts, and let a seller update line status while staff update the order.",
            "Use Redis for cache and for Django Channels at a shared WebSocket; the dashboard listens on that socket, and the storefront polls notifications.",
            "Run the API on AWS EC2 with Docker Compose (PostgreSQL, Redis, Daphne) behind Nginx and HTTPS.",
        ],
    )
    add_role(
        doc,
        "Software Engineering Intern — Amnil Technologies",
        "Jan 2023 – Mar 2023",
        ["Kathmandu"],
        [
            "Built Expo and React Native screens and Node/Express APIs with PostgreSQL and Prisma in a shared Git workflow.",
            "Added request validation, Swagger documentation, Cloudinary uploads, logging, and error handling.",
        ],
    )
    add_role(
        doc,
        "Junior Web Developer — Encodes Technologies",
        "Aug 2022 – Jan 2023",
        ["Kathmandu"],
        [
            "Built responsive pages from design mockups for school and restaurant clients, and kept layouts consistent across browsers and screen sizes.",
        ],
    )

    add_heading(doc, "Selected projects")
    add_project(
        doc,
        "Yatra Himalaya — Tourism CMS and grounded assistant",
        ["Solo", ("yatrahimalaya.com", "https://www.yatrahimalaya.com"), "2025 – Present"],
        "Next.js public site and admin CMS. The assistant answers from ingested content, not from an ungrounded prompt.",
        [
            "Ingest CMS records into chunks, embed them locally, store the vectors in PostgreSQL (pgvector), and retrieve with vector plus keyword search.",
            "Generate the reply with Groq through LangChain, constrained to the retrieved context, and return a low-confidence answer when retrieval is empty. Appointment requests use a guided flow.",
        ],
        "Next.js, Express, Prisma, PostgreSQL, pgvector, LangChain, Groq, Docker",
    )
    add_project(
        doc,
        "AecusCare — Document review on a care platform",
        ["Aecus Tech", "2025 – Present"],
        "The host application does not treat model output as compliance data.",
        [
            "Staff see suggested fields with confidence and source, and only accepted or corrected values are written onto the worker certificate.",
            "The review record and the audit log stay separate from the live profile.",
        ],
        "React, Vite, Tailwind CSS, TanStack Query, Zustand, Node.js, Express, MongoDB",
    )
    add_project(
        doc,
        "Hi-Tech uPVC — Parametric product studio",
        ["Hi-Tech Group Nepal", ("hitechgroupnepal.com", "https://www.hitechgroupnepal.com"), "Aug 2026 – Present"],
        None,
        [
            "Visitors filter windows, doors, and panels, then send a quote through WhatsApp from the product page.",
            "The studio plays the selected opening and updates finish, hardware, and glazing on one generated model.",
        ],
        "Next.js, TypeScript, Tailwind CSS, Three.js, React Three Fiber, GSAP, Cloudflare Workers",
    )
    add_project(
        doc,
        "WholesaleDAI — Shared marketplace API",
        ["Independent product", ("wholesaledai.com", "https://wholesaledai.com"), "2024 – Present"],
        None,
        [
            "Buyers, sellers, and the Expo app use one catalog and order API.",
            "Seller line status and staff order status are updated on different fields of the same order.",
        ],
        "Django, PostgreSQL, Redis, Django Channels, React, Next.js, Expo",
    )
    add_project(
        doc,
        "Pet community — Social app with geospatial posts",
        ["Final-year project", "Expo, Node.js, MongoDB"],
        "Mobile social app for pet owners: wellbeing updates, interaction, share, chat, and lost-and-found posts.",
        [
            "Filter nearby posts with MongoDB geospatial queries (2dsphere), including lost-and-found discovery on a map.",
            "Support chat and share flows between owners around those posts.",
        ],
        "Expo, React Native, Node.js, Express, MongoDB geospatial",
    )

    add_heading(doc, "Education")
    add_text(doc, "Bachelor of Information Technology (BIT)", bold=True, size=11, before=4, after=0, line=214)
    add_text(
        doc,
        "IIMS College — UCSI University pathway, Kathmandu, Nepal  ·  2024",
        size=10,
        color=MUTED,
        italic=True,
        before=0,
        after=2,
        line=200,
    )
    add_text(doc, "Higher Secondary Education (+2 Science)", bold=True, size=11, before=1, after=0, line=214)
    add_text(
        doc,
        "Kathmandu World School, Bhaktapur, Nepal",
        size=10,
        color=MUTED,
        italic=True,
        before=0,
        after=0,
        line=200,
    )

    doc.save(OUT)
    print(OUT)


if __name__ == "__main__":
    main()

#!/usr/bin/env python3
"""Generate a clean, ATS-friendly full-stack CV (DOCX)."""

from docx import Document
from docx.shared import Pt, Inches, RGBColor, Twips
from docx.enum.text import WD_TAB_ALIGNMENT, WD_LINE_SPACING
from docx.opc.constants import RELATIONSHIP_TYPE as RT
from docx.oxml.ns import qn
from docx.oxml import OxmlElement

OUT = "/Users/sajankoirala/Documents/Sajan Personal/SAASNDIS/docs/Sajan_Koirala_CV.docx"
OUT_SEND = (
    "/Users/sajankoirala/Documents/Sajan Personal/SAASNDIS/docs/"
    "Sajan_Koirala_Full_Stack_Engineer_CV.docx"
)

NAVY = RGBColor(0x1B, 0x3A, 0x4B)
DARK = RGBColor(0x1A, 0x1A, 0x1A)
MUTED = RGBColor(0x5C, 0x65, 0x70)
RULE = "1B3A4B"


def set_run(run, *, bold=False, size=10.5, color=DARK, italic=False):
    run.bold = bold
    run.italic = italic
    run.font.size = Pt(size)
    run.font.color.rgb = color
    run.font.name = "Calibri"
    run._element.rPr.rFonts.set(qn("w:eastAsia"), "Calibri")


def set_spacing(paragraph, *, before=0, after=2, line=240):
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


def add_hyperlink(paragraph, text, url, size_pt=10.5):
    part = paragraph.part
    r_id = part.relate_to(url, RT.HYPERLINK, is_external=True)
    hyperlink = OxmlElement("w:hyperlink")
    hyperlink.set(qn("r:id"), r_id)
    new_run = OxmlElement("w:r")
    r_pr = OxmlElement("w:rPr")
    color = OxmlElement("w:color")
    color.set(qn("w:val"), "1B3A4B")
    r_pr.append(color)
    u = OxmlElement("w:u")
    u.set(qn("w:val"), "single")
    r_pr.append(u)
    sz = OxmlElement("w:sz")
    sz.set(qn("w:val"), str(int(size_pt * 2)))
    r_pr.append(sz)
    sz_cs = OxmlElement("w:szCs")
    sz_cs.set(qn("w:val"), str(int(size_pt * 2)))
    r_pr.append(sz_cs)
    r_fonts = OxmlElement("w:rFonts")
    r_fonts.set(qn("w:ascii"), "Calibri")
    r_fonts.set(qn("w:hAnsi"), "Calibri")
    r_pr.append(r_fonts)
    new_run.append(r_pr)
    text_elem = OxmlElement("w:t")
    text_elem.set(qn("xml:space"), "preserve")
    text_elem.text = text
    new_run.append(text_elem)
    hyperlink.append(new_run)
    paragraph._p.append(hyperlink)


def add_heading(doc, text):
    p = doc.add_paragraph()
    set_spacing(p, before=11, after=3, line=230)
    run = p.add_run(text.upper())
    set_run(run, bold=True, size=11, color=NAVY)
    add_bottom_border(p)
    mark_keep(p, next_para=True)
    return p


def add_text(doc, text, *, bold=False, size=10.5, color=DARK, italic=False, before=0, after=2, line=240):
    p = doc.add_paragraph()
    set_spacing(p, before=before, after=after, line=line)
    set_run(p.add_run(text), bold=bold, size=size, color=color, italic=italic)
    return p


def add_runs(doc, parts, *, before=0, after=2, line=230):
    p = doc.add_paragraph()
    set_spacing(p, before=before, after=after, line=line)
    for text, kwargs in parts:
        set_run(p.add_run(text), **kwargs)
    return p


def add_bullet(doc, text, *, keep_next=False):
    p = doc.add_paragraph(style="List Bullet")
    set_spacing(p, before=0, after=1, line=226)
    p.paragraph_format.left_indent = Inches(0.22)
    mark_keep(p, next_para=keep_next, lines=True)
    if p.runs:
        p.runs[0].text = text
        set_run(p.runs[0], size=10.5, color=DARK)
    else:
        set_run(p.add_run(text), size=10.5, color=DARK)
    return p


def add_linked_line(doc, parts, *, size=9.5, before=0, after=1, line=216, color=MUTED, italic=True):
    """parts: strings, or (label, url) tuples. Joined with a middle dot."""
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


def add_role(doc, title, dates, meta, bullets):
    p = doc.add_paragraph()
    set_spacing(p, before=7, after=0, line=226)
    mark_keep(p, next_para=True)
    p.paragraph_format.tab_stops.add_tab_stop(Inches(7.15), WD_TAB_ALIGNMENT.RIGHT)
    set_run(p.add_run(title), bold=True, size=11, color=DARK)
    set_run(p.add_run("\t" + dates), size=9.5, color=MUTED, italic=True)
    meta_line = add_linked_line(doc, meta, before=0, after=1)
    mark_keep(meta_line, next_para=True)
    for index, bullet in enumerate(bullets):
        add_bullet(doc, bullet, keep_next=index < len(bullets) - 1)


def add_project(doc, title, meta, summary, functions, stack):
    title_p = add_text(doc, title, bold=True, size=11, before=6, after=0, line=226)
    mark_keep(title_p, next_para=True)
    meta_line = add_linked_line(doc, meta, before=0, after=1)
    mark_keep(meta_line, next_para=True)
    summary_p = add_text(doc, summary, size=10.5, before=0, after=1, line=226)
    mark_keep(summary_p, next_para=True)
    for item in functions:
        add_bullet(doc, item, keep_next=True)
    stack_p = add_runs(
        doc,
        [
            ("Stack: ", {"bold": True, "size": 9.5, "color": NAVY}),
            (stack, {"size": 9.5, "color": MUTED}),
        ],
        before=1,
        after=1,
        line=210,
    )
    mark_keep(stack_p, lines=True)


def main():
    doc = Document()
    for section in doc.sections:
        section.page_width = Inches(8.5)
        section.page_height = Inches(11)
        section.top_margin = Inches(0.55)
        section.bottom_margin = Inches(0.5)
        section.left_margin = Inches(0.68)
        section.right_margin = Inches(0.68)

    normal = doc.styles["Normal"]
    normal.font.name = "Calibri"
    normal.font.size = Pt(10.5)
    normal.font.color.rgb = DARK
    normal.paragraph_format.space_after = Pt(2)

    name = doc.add_paragraph()
    set_spacing(name, before=0, after=0, line=276)
    set_run(name.add_run("SAJAN KOIRALA"), bold=True, size=22, color=DARK)

    add_text(
        doc,
        "Full-Stack Software Engineer",
        bold=True,
        size=12,
        color=NAVY,
        before=1,
        after=1,
        line=230,
    )
    add_text(
        doc,
        "Kathmandu, Nepal   ·   +977 9861816233   ·   sajankoi46@gmail.com",
        size=10,
        color=MUTED,
        before=0,
        after=0,
        line=210,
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
        after=2,
        line=210,
        italic=False,
    )
    add_bottom_border(links, sz="12")

    add_heading(doc, "Professional summary")
    add_text(
        doc,
        "Full-Stack Software Engineer who designs, builds, and deploys production web, mobile, "
        "ecommerce, and SaaS products. Work covers React and Next.js interfaces, Node.js and Django "
        "APIs, realtime and background processing, and AI-assisted document workflows. Delivered the "
        "live Hi-Tech Group Nepal site, where a parametric Three.js studio visualizes uPVC windows "
        "and doors at real scale.",
        size=10.5,
        before=2,
        after=1,
        line=240,
    )

    add_heading(doc, "Technical skills")
    skills = [
        ("Languages", "JavaScript, TypeScript, Python, SQL"),
        ("Frontend", "React, Next.js, Three.js, React Three Fiber, Vite, Tailwind CSS, GSAP, TanStack Query, Zustand"),
        ("Mobile", "React Native, Expo"),
        ("Backend", "Node.js, Express.js, Django, REST APIs, JWT, OAuth"),
        ("Data", "PostgreSQL, MongoDB, Prisma, Redis"),
        ("Realtime & jobs", "Socket.IO, BullMQ, workers, caching, job queues"),
        ("AI", "LangChain, RAG, OCR pipelines, LLM integration, human review workflows"),
        ("Delivery", "Docker, AWS (EC2, S3, IAM), Cloudflare Workers, Vercel, Nginx, SSL, Linux"),
        ("Practice", "RBAC, API design, Git, SEO, performance, production debugging"),
    ]
    for label, value in skills:
        add_runs(
            doc,
            [
                (label, {"bold": True, "size": 10.5, "color": NAVY}),
                ("   " + value, {"size": 10.5, "color": DARK}),
            ],
            before=0,
            after=0,
            line=216,
        )

    add_heading(doc, "Professional experience")

    add_role(
        doc,
        "Full-Stack Engineer — Aecus Tech",
        "Jan 2025 – Present",
        ["Remote", "Australia-facing care SaaS"],
        [
            "Build and maintain a multi-role platform for worker onboarding, participant operations, and admin review.",
            "Ship React workflows with Vite, Tailwind CSS, TanStack Query, and Zustand across onboarding, certifications, availability, and references.",
            "Integrate a Python FastAPI document service with the Node.js API for OCR extraction, LLM-assisted completion, and human review before a profile is updated.",
            "Keep automated extraction separate from verified compliance data, with field-level checks and an audit log.",
            "Operate production services on AWS and VPS, including Nginx, SSL, environment configuration, and media storage.",
        ],
    )

    add_role(
        doc,
        "Full-Stack Engineer — Hi-Tech Group Nepal",
        "Aug 2026 – Present",
        [
            "Contract",
            "Kathmandu",
            ("hitechgroupnepal.com", "https://www.hitechgroupnepal.com"),
        ],
        [
            "Designed and shipped the production site for Hi-Tech uPVC Profile Industries, and deployed it on Cloudflare Workers.",
            "Built a parametric Three.js studio with React Three Fiber that generates real-scale uPVC frames in code and animates casement, sliding, tilt-and-turn, folding, and French openings.",
            "Added a product configurator so finish, hardware, and glazing update the same model, with on-demand rendering, device-tier quality, and WebGL and reduced-motion fallbacks.",
            "Delivered catalog, quote, gallery, guide, and service-area pages from validated JSON, with canonical URLs and structured data.",
        ],
    )

    add_role(
        doc,
        "Full-Stack & Mobile Developer — WholesaleDAI",
        "2024 – Present",
        [
            "Independent product",
            ("wholesaledai.com", "https://wholesaledai.com"),
        ],
        [
            "Built a wholesale marketplace across a customer storefront, a vendor dashboard, and a React Native (Expo) app on Django APIs.",
            "Kept catalog, ordering, and vendor behavior consistent for web and mobile clients.",
            "Added live notifications with Socket.IO and background jobs with Redis and BullMQ.",
            "Maintain the production VPS with Nginx, SSL, and process management.",
        ],
    )

    add_role(
        doc,
        "Software Engineering Intern — Amnil Technologies",
        "Jan 2023 – Mar 2023",
        ["Kathmandu", "React Native and Node.js"],
        [
            "Built Expo and React Native screens and Node/Express APIs with PostgreSQL and Prisma in a shared Git workflow.",
            "Added request validation, Swagger documentation, Cloudinary uploads, logging, and error handling.",
        ],
    )

    add_role(
        doc,
        "Junior Web Developer — Encodes Technologies",
        "Aug 2022 – Jan 2023",
        ["Kathmandu", "HTML and CSS"],
        [
            "Built responsive, SEO-friendly pages from design mockups for school and restaurant clients.",
            "Kept shared layouts consistent across browsers and screen sizes.",
        ],
    )

    add_heading(doc, "Selected projects")

    add_project(
        doc,
        "Hi-Tech uPVC — Parametric Three.js product studio",
        [
            "Hi-Tech Group Nepal",
            ("Live", "https://www.hitechgroupnepal.com"),
            "Aug 2026 – Present",
        ],
        "Product site for a Nepali uPVC manufacturer. Window and door geometry is generated in the browser, not loaded from downloaded 3D files.",
        [
            "Visitors browse windows, doors, and wall panels, filter the catalog, and request a quote from the product page.",
            "The studio plays each opening type in real hardware order, and updates finish, hardware, and glazing on the same model.",
        ],
        "Next.js, TypeScript, Tailwind CSS, Three.js, React Three Fiber, GSAP, Cloudflare Workers",
    )

    add_project(
        doc,
        "AecusCare — Care SaaS and document review",
        ["Aecus Tech", "2025 – Present"],
        "Multi-role care platform. Automated document reading proposes fields. A person approves them before they become compliance data.",
        [
            "Staff review OCR and LLM suggestions field by field, then save only the approved values to the worker profile.",
            "The audit log keeps extracted output separate from verified credentials.",
        ],
        "React, Vite, Tailwind CSS, TanStack Query, Zustand, Node.js, Express, MongoDB, Python FastAPI, Docker, AWS",
    )

    add_project(
        doc,
        "Yatra Himalaya — Tourism site and RAG assistant",
        [
            "Solo",
            ("Live", "https://www.yatrahimalaya.com"),
            "2025",
        ],
        "Bilingual tourism site with an admin CMS and an assistant that answers trek questions from a curated knowledge base.",
        [
            "Public pages publish destinations and packages for search, with content edited in the CMS.",
            "The assistant answers itinerary, difficulty, region, and FAQ questions from retrieved trekking knowledge.",
        ],
        "Next.js, React, TypeScript, Tailwind CSS, LangChain, RAG, Vercel, Cloudinary",
    )

    add_project(
        doc,
        "WholesaleDAI — Wholesale marketplace",
        [
            "Independent product",
            ("Live", "https://wholesaledai.com"),
            "2024 – Present",
        ],
        "Ecommerce product shared by a public storefront, a vendor dashboard, and an Expo mobile app.",
        [
            "Customers and vendors work from one catalog, with the same order flow on web and mobile.",
            "Live notifications use Socket.IO. Background work runs on Redis and BullMQ.",
        ],
        "Django, React, React Native, Expo, PostgreSQL, Redis, BullMQ, Socket.IO, Nginx",
    )

    add_project(
        doc,
        "Pet community — Lost-and-found map",
        ["Final-year project", "Expo, Node.js, MongoDB"],
        "Mobile app for a pet community, centered on location-based lost-and-found.",
        [
            "Owners post and discover nearby pets on a map, using MongoDB geospatial queries.",
        ],
        "Expo, React Native, Node.js, Express, MongoDB 2dsphere",
    )

    add_heading(doc, "Education")
    add_text(
        doc,
        "Bachelor of Information Technology (BIT)",
        bold=True,
        size=11,
        before=6,
        after=0,
        line=220,
    )
    add_text(
        doc,
        "IIMS College — UCSI University pathway, Kathmandu, Nepal  ·  2024",
        size=10,
        color=MUTED,
        italic=True,
        before=0,
        after=3,
        line=210,
    )
    add_text(
        doc,
        "Higher Secondary Education (+2 Science)",
        bold=True,
        size=11,
        before=2,
        after=0,
        line=220,
    )
    add_text(
        doc,
        "Kathmandu World School, Bhaktapur, Nepal",
        size=10,
        color=MUTED,
        italic=True,
        before=0,
        after=0,
        line=210,
    )

    doc.save(OUT)
    doc.save(OUT_SEND)
    print("Wrote", OUT)
    print("Wrote", OUT_SEND)


if __name__ == "__main__":
    main()

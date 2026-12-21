"""Resume parser (version 2). Good enough to pre-fill the editor; the student always
corrects the result in the panel. Reads: name, email, skills, education, projects.

How it works: split the text into sections by headings (Skills, Education, Projects...),
then apply simple rules inside each section."""
import re
from pathlib import Path

import pdfplumber

EMAIL_RE = re.compile(r"[\w.+-]+@[\w-]+\.[\w.-]+")
HEADING_RE = re.compile(
    r"^\s*(skills|technical skills|projects|academic projects|education|experience|work experience|"
    r"internships|achievements|certifications|summary|objective)\s*:?\s*$", re.I)
YEARS_RE = re.compile(r"((?:19|20)\d{2})\s*(?:[-–—to]+\s*((?:19|20)\d{2}|present|ongoing|current))?", re.I)
INSTITUTION_RE = re.compile(r"university|college|institute|school|academy|iit|nit|polytechnic", re.I)
DEGREE_RE = re.compile(r"b\.?\s?tech|m\.?\s?tech|b\.?\s?e\b|b\.?\s?sc|m\.?\s?sc|bca|mca|bba|mba|bachelor|master|diploma|"
                       r"class\s+(x|xi|xii|10|11|12)|higher secondary|senior secondary|cbse|icse", re.I)
BULLET_RE = re.compile(r"^\s*[•·▪●○\-–*]\s*")


def extract_text(pdf_path: Path) -> str:
    with pdfplumber.open(pdf_path) as pdf:
        return "\n".join(page.extract_text() or "" for page in pdf.pages)


def split_sections(lines: list[str]) -> dict[str, list[str]]:
    sections: dict[str, list[str]] = {}
    current = None
    for line in lines:
        if m := HEADING_RE.match(line):
            current = m.group(1).lower()
            sections.setdefault(current, [])
        elif current:
            sections[current].append(line)
    return sections


def find_years(text: str) -> tuple[str, str]:
    """Returns (years like '2023 - 2027', text with the years removed)."""
    m = YEARS_RE.search(text)
    if not m:
        return "", text
    years = m.group(1) + (f" - {m.group(2).capitalize()}" if m.group(2) else "")
    rest = (text[:m.start()] + text[m.end():]).strip(" ,;|-–—()")
    return years, rest


def parse_education(lines: list[str]) -> list[dict]:
    entries: list[dict] = []
    for line in lines:
        years, rest = find_years(line)
        has_inst = bool(INSTITUTION_RE.search(rest))
        has_deg = bool(DEGREE_RE.search(rest))
        # A new entry starts at an institution line, or when we have none yet.
        if has_inst and (not entries or entries[-1]["institution"]):
            entries.append({"institution": "", "degree": "", "years": ""})
        elif not entries:
            entries.append({"institution": "", "degree": "", "years": ""})
        cur = entries[-1]
        if years and not cur["years"]:
            cur["years"] = years
        if has_inst and not cur["institution"]:
            # "IIT Delhi, B.Tech CSE" on one line: split at the comma if a degree is also there
            if has_deg and "," in rest:
                first, second = rest.split(",", 1)
                if INSTITUTION_RE.search(first):
                    cur["institution"], cur["degree"] = first.strip(), second.strip()
                    continue
            cur["institution"] = rest
        elif has_deg and not cur["degree"]:
            cur["degree"] = rest
        elif rest and not cur["degree"]:
            cur["degree"] = rest
    return [e for e in entries if e["institution"] or e["degree"]][:5]


def parse_projects(lines: list[str]) -> list[dict]:
    projects: list[dict] = []
    for line in lines:
        if BULLET_RE.match(line) and projects:
            text = BULLET_RE.sub("", line).strip()
            projects[-1]["description"] = (projects[-1]["description"] + " " + text).strip()
        else:
            title = BULLET_RE.sub("", line).strip()
            # "Title - one line description" on one line
            title, _, desc = title.partition(" - ")
            projects.append({"title": title.strip(), "description": desc.strip(), "link": ""})
    return [p for p in projects if p["title"]][:6]


def parse_resume_text(text: str) -> dict:
    lines = [l.strip() for l in text.splitlines() if l.strip()]
    data: dict = {"name": lines[0] if lines else "", "email": "", "skills": [], "education": [], "projects": []}

    if m := EMAIL_RE.search(text):
        data["email"] = m.group(0)

    sections = split_sections(lines[1:])
    for key, body in sections.items():
        if "skill" in key:
            for line in body:
                data["skills"] += [s.strip() for s in re.split(r"[,|•·;]", BULLET_RE.sub("", line.split(":", 1)[-1])) if s.strip()]
    data["skills"] = data["skills"][:15]
    if "education" in sections:
        data["education"] = parse_education(sections["education"])
    for key in ("projects", "academic projects"):
        if key in sections:
            data["projects"] = parse_projects(sections[key])
            break
    return data


def parse_resume(pdf_path: Path) -> dict:
    return parse_resume_text(extract_text(pdf_path))

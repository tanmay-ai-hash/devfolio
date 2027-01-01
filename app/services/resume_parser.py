"""Resume parser (version 3). Pre-fills the builder; the student checks and corrects the result.

It only copies what the resume says. A field it is not reasonably sure of is left out.

How it works: read the PDF into lines (two columns are read one after the other, link targets are kept),
split the lines into sections by their headings, then apply simple rules inside each section."""
import re
from dataclasses import dataclass, field
from pathlib import Path

import pdfplumber

MAX_PAGES = 8
MAX_LINES = 1200


@dataclass
class Line:
    text: str
    x: float = 0  # left edge (or indent, for plain text)
    size: float = 0  # biggest font on the line
    links: list[str] = field(default_factory=list)
    bullet: bool = False


# ---------- patterns ----------
EMAIL_RE = re.compile(r"[\w.+-]+@[\w-]+(?:\.[\w-]+)+")
BULLET_RE = re.compile(r"^\s*(?:[•·▪▫●○◦■□◆◇►▸‣⁃➢➤✓✔❖\uf000-\uf8ff]+|[-–—*](?=\s))\s*")
PHONE_RE = re.compile(r"(?<![\w/])(\+?\(?\d[\d\s().-]{6,}\d)(?![\w/])")
MONTH = (r"(?:Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|June?|July?|Aug(?:ust)?|Sep(?:t(?:ember)?)?|"
         r"Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?|Spring|Summer|Autumn|Fall|Winter)\b\.?")
DATE = rf"(?:(?:{MONTH}\s*,?\s*['’]?|\b\d{{1,2}}\s*/\s*))?\b(?:19|20)\d{{2}}\b"
NOW = r"(?:present|current(?:ly)?|ongoing|now|till date|date)\b"
SEP = r"\s*(?:[-–—]+|\bto\b)\s*"
YEARS_RE = re.compile(
    rf"(?:\b(?:expected|graduating|class of|batch of)\s+)?"
    rf"(?:{MONTH}{SEP}{DATE}"  # Jan - Mar 2024
    rf"|{DATE}(?:{SEP}(?:{DATE}|{NOW}|\d{{2}}\b))?)", re.I)

TLDS = r"(?:com|org|net|in|io|dev|app|me|co|ai|xyz|tech|site|online|edu|page|link|info|design|studio|uk|us)"
KNOWN_HOSTS = (r"(?:github\.com|linkedin\.com|gitlab\.com|leetcode\.com|behance\.net|dribbble\.com|kaggle\.com|"
               r"codeforces\.com|codechef\.com|hackerrank\.com|medium\.com|devpost\.com|[\w-]+\.github\.io|"
               r"[\w-]+\.vercel\.app|[\w-]+\.netlify\.app)")
# In running text only clear addresses count, so "Node.js" or "socket.io" are never taken for links
URL_RE = re.compile(rf"(?<![\w@./-])(?:https?://[^\s|,<>()]+|www\.[^\s|,<>()]+|(?:[\w-]+\.)*{KNOWN_HOSTS}(?:/[^\s|,<>()]*)?)", re.I)
# In the contact block at the top a bare domain such as "asha.dev" counts too
BARE_URL_RE = re.compile(rf"(?<![\w@./-])(?:[a-z0-9-]+\.)+{TLDS}(?:/[^\s|,<>()]*)?(?![\w@-])", re.I)
SITE_LABELS = {"github.com": "GitHub", "linkedin.com": "LinkedIn", "gitlab.com": "GitLab", "leetcode.com": "LeetCode",
               "behance.net": "Behance", "dribbble.com": "Dribbble", "kaggle.com": "Kaggle", "codeforces.com": "Codeforces",
               "codechef.com": "CodeChef", "hackerrank.com": "HackerRank", "medium.com": "Medium", "devpost.com": "Devpost",
               "twitter.com": "Twitter", "x.com": "X", "instagram.com": "Instagram", "youtube.com": "YouTube"}

HEADINGS = {
    "about": "summary|professional summary|career summary|profile|professional profile|about|about me|objective|career objective",
    "skills": "skills|technical skills|key skills|core skills|core competencies|technologies|tech stack|skills and tools|"
              "skills and technologies|technical proficiencies|programming skills|skill set|skillset|tools and technologies",
    "projects": "projects|academic projects|personal projects|key projects|selected projects|notable projects|side projects|"
                "major projects|technical projects",
    "experience": "experience|work experience|professional experience|internships|internship|internship experience|"
                  "employment|employment history|work history|relevant experience|leadership experience|leadership|"
                  "positions of responsibility|position of responsibility|volunteer experience|volunteering",
    "education": "education|academic background|academics|educational qualifications|educational qualification|"
                 "qualifications|academic details|academic qualifications",
    "achievements": "achievements|awards|honors|honours|awards and honors|awards and honours|honors and awards|"
                    "awards and achievements|accomplishments|certifications|certification|certificates|"
                    "licenses and certifications|courses and certifications|achievements and certifications|"
                    "certifications and achievements|extracurricular activities|extracurriculars|extra curricular activities|"
                    "publications",
    "languages": "languages",
    "skip": "interests|hobbies|hobbies and interests|interests and hobbies|references|declaration|personal details|"
            "personal information|coursework|relevant coursework|strengths|soft skills",
    "contact": "contact|contact details|contact information|links",
}
HEADING_NAMES = {name: key for key, names in HEADINGS.items() for name in names.split("|")}

ROLE_RE = re.compile(r"\b(intern|internship|developer|engineer|lead|manager|member|head|coordinator|volunteer|assistant|"
                     r"president|secretary|treasurer|designer|analyst|trainee|fellow|mentor|tutor|teacher|founder|"
                     r"cofounder|consultant|associate|representative|captain|ambassador|researcher|writer|editor|director|"
                     r"organi[sz]er|freelancer?|officer|specialist|administrator|contributor|student|architect|scientist)s?\b", re.I)
PLACE_ONLY_RE = re.compile(r"^(remote|hybrid|on-?site|work from home)$", re.I)
LOCATION_RE = re.compile(r"^[A-Z][A-Za-z .'-]{1,30},\s*[A-Z][A-Za-z .'-]{1,30}(?:,\s*[A-Z][A-Za-z .'-]{1,30})?(?:[\s-]*\d{5,6})?$")
ORG_RE = re.compile(r"\b(inc|ltd|llc|pvt|limited|labs?|technologies|solutions|systems|university|college|institute|school|"
                    r"club|society|foundation|corp|company|studio|agency|chapter|cell)\b", re.I)
INSTITUTION_RE = re.compile(r"\b(university|college|institute|school|academy|vidyalaya|polytechnic|iit|nit|iiit|bits)\b", re.I)
DEGREE_RE = re.compile(r"\b(b\.?\s?tech|m\.?\s?tech|b\.?\s?sc|m\.?\s?sc|bca|mca|bba|mba|bcom|b\.com|bachelor'?s?|master'?s?|"
                       r"diploma|ph\.?\s?d|class\s+(?:xii|xi|x|10|11|12)(?:th)?|(?:10|12)th|higher secondary|"
                       r"senior secondary|high school diploma|intermediate|matriculation|hsc|ssc|associate degree)\b|"
                       r"\b(?-i:B\.?E\.?|M\.?E\.|B\.?A\.?|M\.?A\.?|B\.?S\.|M\.?S\.?)(?![\w])", re.I)
GRADE_RE = re.compile(r"\b(cgpa|gpa|sgpa|percentage|percentile|marks|grade|score)\b|^\s*\d{1,2}(\.\d+)?\s*(%|/\s*10|/\s*4)", re.I)
TECH_LINE_RE = re.compile(r"^(?:tech(?:nologies|\s*stack)?(?:\s+used)?|tools(?:\s+used)?|built with|stack|skills used)\s*[:\-–]\s*(.+)$", re.I)
LINK_LINE_RE = re.compile(r"^(?:link|github|repo(?:sitory)?|live|demo|website|source(?: code)?)\s*[:\-–]\s*", re.I)
LINK_WORDS_RE = re.compile(r"(?:[\s|()\[\]·,–—-]*\b(?:github|live demo|live|demo|link|website|repo|source code|view project)\b[\s|()\[\]·]*)+$", re.I)
PROGRAMMING = {"python", "java", "c", "c++", "c#", "javascript", "typescript", "go", "rust", "sql", "kotlin", "swift",
               "ruby", "php", "r", "dart", "html", "css", "matlab", "scala", "bash"}


# ---------- reading the PDF ----------
def read_pdf(source) -> list[Line]:
    out: list[Line] = []
    with pdfplumber.open(source) as pdf:
        for number, page in enumerate(pdf.pages[:MAX_PAGES]):
            try:
                links = [h for h in page.hyperlinks if h.get("uri")]
            except Exception:
                links = []
            for region in columns(page):
                for raw in region.extract_text_lines(x_tolerance=1.5, strip=True, return_chars=True):
                    sizes = [c.get("size", 0) for c in raw["chars"]]
                    line = Line(raw["text"], raw["x0"], max(sizes, default=0) if number == 0 else 0)
                    for h in links:
                        middle = (h["top"] + h["bottom"]) / 2
                        if raw["top"] - 2 <= middle <= raw["bottom"] + 2 and h["x0"] < raw["x1"] and h["x1"] > raw["x0"]:
                            uri = str(h["uri"]).strip()
                            if uri not in line.links:
                                line.links.append(uri)
                    out.append(line)
                    if len(out) >= MAX_LINES:
                        return out
    return out


def columns(page) -> list:
    """Splits a two-column page so the columns are not read into each other.
    Only when there is a clear gap and both sides carry their own section heading."""
    words = page.extract_words(x_tolerance=1.5)
    if len(words) < 30:
        return [page]
    width, height = page.width, page.height
    for step in range(25, 69):
        x = width * step / 100
        crossing = [w for w in words if w["x0"] < x < w["x1"]]
        top = max((w["bottom"] for w in crossing), default=0) + 1  # a full-width header may sit above the columns
        if top > height * 0.3:
            continue
        below = [w for w in words if w["top"] >= top]
        left = [w for w in below if w["x1"] <= x]
        right = [w for w in below if w["x0"] >= x]
        if len(left) < 10 or len(right) < 10:
            continue
        if min(w["x0"] for w in right) - max(w["x1"] for w in left) < 8:
            continue
        boxes = [(0, top, x, height), (x, top, width, height)]
        sides = [page.within_bbox(box) for box in boxes]
        if all(any(heading_of(t) for t in (side.extract_text(x_tolerance=1.5) or "").splitlines()) for side in sides):
            return ([page.within_bbox((0, 0, width, top))] if top > 1 else []) + sides
    return [page]


# ---------- small helpers ----------
def tidy(lines: list[Line]) -> list[Line]:
    out = []
    for line in lines:
        text = re.sub(r"^\s*\(cid:\d+\)", "• ", line.text)
        text = re.sub(r"\(cid:\d+\)", " ", text)
        indent = len(text) - len(text.lstrip())
        line.bullet = bool(BULLET_RE.match(text))
        line.text = re.sub(r"\s+", " ", BULLET_RE.sub("", text)).strip()
        line.x = line.x or indent
        if line.text and not re.fullmatch(r"[_\-–—=|\s.]+|(?:page\s*)?\d+(?:\s*(?:of|/)\s*\d+)?", line.text, re.I):
            out.append(line)
    return out


def heading_of(text: str) -> tuple[str, str] | None:
    """(section, rest of line) if this line is a heading. 'Skills: Python' style lines count for a few headings."""
    text = text.strip()
    if re.fullmatch(r"(?:[A-Za-z&] ){3,}[A-Za-z&](?:\s{2,}.*)?", text):  # "S K I L L S"
        text = " ".join(word.replace(" ", "") for word in re.split(r"\s{2,}", text))
    head, colon, rest = text.partition(":")
    key = " ".join(re.sub(r"[^a-z ]", " ", head.lower().replace("&", " and ")).split())
    section = HEADING_NAMES.get(key)
    if not section or len(head) > 45 or re.search(r"\d", head):
        return None
    rest = rest.strip()
    if rest and key not in ("summary", "objective", "career objective", "profile", "technical skills", "skills"):
        return None
    return section, rest


def split_sections(lines: list[Line]) -> tuple[list[Line], dict[str, list[Line]]]:
    header: list[Line] = []
    sections: dict[str, list[Line]] = {}
    current = None
    for line in lines:
        found = None if line.bullet else heading_of(line.text)
        if found:
            current = sections.setdefault(found[0], [])
            if found[1]:
                current.append(Line(found[1], line.x, links=line.links))
        elif current is None:
            header.append(line)
        else:
            current.append(line)
    return header, sections


def take_years(text: str) -> tuple[str, str]:
    """Returns (years like '2023 - 2027' as the resume puts it, the text without them)."""
    found = list(YEARS_RE.finditer(text))
    if not found:
        return "", text
    m = found[-1]  # dates usually close the line
    years = re.sub(r"\s*[-–—]+\s*|\s+to\s+", " - ", " ".join(m.group(0).split()))
    years = re.sub(NOW, lambda w: w.group(0)[0].upper() + w.group(0)[1:], years, flags=re.I)
    rest = text[:m.start()] + text[m.end():]
    rest = re.sub(r"\(\s*\)|\[\s*\]", " ", rest)
    return years, " ".join(rest.split()).strip(" ,;:|-–—·")


def split_parts(text: str) -> list[str]:
    return [p.strip(" ,;:") for p in re.split(r"\s*[|•·◦⋄]\s*|\s+[-–—]\s+|\s{3,}", text) if p.strip(" ,;:")]


def split_list(text: str) -> list[str]:
    """Splits on commas and friends, but not inside brackets."""
    items, depth, word = [], 0, ""
    for ch in text:
        depth += (ch in "([") - (ch in ")]")
        if ch in ",;|•·" and depth <= 0:
            items.append(word)
            word = ""
        else:
            word += ch
    return [w.strip(" .:") for w in [*items, word] if w.strip(" .:")]


def web_link(url: str) -> str:
    url = url.strip().rstrip(".,;:)/")
    if not url or url.lower().startswith(("mailto:", "tel:")) or "@" in url.split("/")[0]:
        return ""
    return url if re.match(r"(?i)https?://", url) else f"https://{url}"


def line_links(line: Line) -> list[str]:
    found = [web_link(u) for u in line.links] + [web_link(u) for u in URL_RE.findall(line.text)]
    return list(dict.fromkeys(u for u in found if u))


def strip_urls(text: str) -> str:
    return " ".join(URL_RE.sub(" ", text).split()).strip(" ,;:|-–—·()")


def continues(line: Line, previous: Line | None) -> bool:
    """Is this the rest of a wrapped line?"""
    if not previous or line.bullet:
        return False
    if line.text[:1].islower() or previous.text.endswith((",", "-", "&", " and", " the", " of", " to", " with", " a")):
        return True
    return previous.bullet and line.x > previous.x + 3


def join(a: str, b: str) -> str:
    return f"{a} {b}".strip()


# ---------- the header: who and how to reach them ----------
def parse_header(header: list[Line], everything: list[Line]) -> dict:
    out: dict = {}
    contact = header[:14]
    links: dict[str, str] = {}
    phone = location = headline = name = ""

    candidates = []
    for i, line in enumerate(contact[:6]):
        part = split_parts(line.text)[0] if split_parts(line.text) else ""
        words = part.split()
        if (1 <= len(words) <= 5 and len(part) <= 60 and re.fullmatch(r"(?:[^\W\d_]|[ .'’-])+", part)
                and not re.search(r"(?i)\b(resume|curriculum|vitae|cv|portfolio)\b", part) and not heading_of(part)):
            candidates.append((line.size, -i, part, i))
    name_at = -1
    if candidates:
        _, _, name, name_at = max(candidates)
        out["name"] = name.title() if name.isupper() and len(name) > 3 else name

    email = next((m.group(0) for line in everything for m in [EMAIL_RE.search(line.text)] if m), "")
    for line in [*contact, *everything]:
        for uri in line.links:
            if uri.lower().startswith("mailto:") and not email:
                email = uri[7:].split("?")[0]
            elif uri.lower().startswith("tel:") and not phone and line in contact:
                phone = uri[4:]
    if email:
        out["email"] = email.rstrip(".")

    for i, line in enumerate(contact):
        for url in line_links(line) + [web_link(u) for u in BARE_URL_RE.findall(EMAIL_RE.sub(" ", line.text))]:
            if url:
                links.setdefault(re.sub(r"(?i)^https?://(www\.)?", "", url).lower(), url)
        rest = BARE_URL_RE.sub(" ", URL_RE.sub(" ", EMAIL_RE.sub(" ", line.text)))
        for part in split_parts(rest) or []:
            labelled = re.match(r"(?i)^(phone|mobile|tel|contact|location|address|email|e-mail)\s*[:\-]\s*(.*)$", part)
            label, value = (labelled.group(1).lower(), labelled.group(2)) if labelled else ("", part)
            number = PHONE_RE.search(value)
            if number and 8 <= sum(c.isdigit() for c in number.group(1)) <= 15 and not YEARS_RE.search(number.group(1)):
                phone = phone or number.group(1).strip()
                value = value.replace(number.group(1), " ").strip(" ,;:")
            if not value or (i == name_at and value == name):
                continue
            if label in ("location", "address"):
                location = location or value
            elif LOCATION_RE.match(value) and not ROLE_RE.search(value) and not ORG_RE.search(value):
                location = location or value
            elif (not headline and i > name_at >= 0 and i <= name_at + 3 and not label and 8 <= len(value) <= 110
                  and len(value.split()) >= 2 and not re.search(r"\d{3}|@|:$", value) and not value.endswith(".")
                  and not re.fullmatch(r"(?i)(resume|curriculum vitae|github|linkedin|portfolio)[ a-z]*", value)):
                # Keep "Student | Developer" whole when the line holds nothing but the headline
                whole = line.text if not re.search(r"[@\d]|https?:|www\.", line.text) else value
                headline = whole if len(whole) <= 110 else value

    if phone:
        out["phone"] = phone
    if location:
        out["location"] = location
    if headline:
        out["headline"] = headline
    if links:
        found = []
        for key, url in links.items():
            host = key.split("/")[0]
            if any(other != key and other.startswith(key) for other in links):
                continue
            found.append({"label": SITE_LABELS.get(host, "Website"), "url": url})
        out["links"] = found[:12]
    return out


# ---------- sections ----------
def parse_about(lines: list[Line]) -> dict:
    text = " ".join(line.text for line in lines).strip()
    if not text:
        return {}
    if len(text) <= 280:
        return {"intro": text}
    first, *rest = re.split(r"(?<=[.!?])\s+(?=[A-Z])", text, maxsplit=1)
    if rest and len(first) <= 300:
        return {"intro": first, "about": rest[0][:4000]}
    return {"about": text[:4000]}


def parse_skills(lines: list[Line]) -> list[str]:
    merged: list[str] = []
    for i, line in enumerate(lines):
        text = line.text
        label = re.match(r"^[^:,()]{1,40}:\s*(.*)$", text)  # "Languages: Python, SQL"
        if label:
            text = label.group(1)
        wrapped = merged and not label and not line.bullet and (merged[-1].endswith((",", "|", "(", "/")) or
                                                                merged[-1].count("(") > merged[-1].count(")"))
        if wrapped:
            merged[-1] = join(merged[-1], text)
        else:
            merged.append(text)
    skills: dict[str, str] = {}
    for text in merged:
        for item in split_list(text):
            if len(item) <= 60 and len(item.split()) <= 5:
                skills.setdefault(item.lower(), item)
    return list(skills.values())[:60]


def parse_education(lines: list[Line]) -> list[dict]:
    entries: list[dict] = []
    for line in lines:
        if re.match(r"(?i)^(relevant )?(coursework|courses|subjects)\b", line.text):
            continue
        years, rest = take_years(line.text)
        parts: list[tuple[str, str]] = []
        for part in split_parts(rest):
            if GRADE_RE.search(part) and not INSTITUTION_RE.search(part):
                continue
            part = re.sub(r"(?i)[\s,(]+(?:c?s?gpa|percentage|marks|score|grade)\b.*$", "", part).strip(" ,;:")
            inst, deg = INSTITUTION_RE.search(part), DEGREE_RE.search(part)
            if inst:
                # "IIT Delhi, B.Tech CSE" or "Class XII, Delhi Public School": split them at the comma
                pieces = [p.strip() for p in part.split(",")]
                names = [i for i, p in enumerate(pieces) if INSTITUTION_RE.search(p)]
                degrees = [i for i, p in enumerate(pieces) if DEGREE_RE.search(p) and i not in names]
                if names and degrees:
                    if degrees[0] < names[0]:
                        parts += [("degree", ", ".join(pieces[:names[0]])), ("institution", ", ".join(pieces[names[0]:]))]
                    else:
                        parts += [("institution", ", ".join(pieces[:degrees[0]])), ("degree", ", ".join(pieces[degrees[0]:]))]
                else:
                    parts.append(("institution", part))
            elif deg:
                parts.append(("degree", part))
            elif part and not PLACE_ONLY_RE.match(part) and not line.bullet:
                parts.append(("other", part))
        for kind, value in parts:
            cur = entries[-1] if entries else None
            if kind == "other":
                # a location or a field of study: only ever fills an empty degree
                if cur and not cur["degree"] and not LOCATION_RE.match(value):
                    cur["degree"] = value
                continue
            if not cur or cur[kind] or (cur["years"] and years and cur["institution"] and cur["degree"]):
                cur = {"institution": "", "degree": "", "years": ""}
                entries.append(cur)
            cur[kind] = value
        if years:
            if not entries or (entries[-1]["years"] and not parts):
                entries.append({"institution": "", "degree": "", "years": ""})
            entries[-1]["years"] = entries[-1]["years"] or years
    return [e for e in entries if e["institution"] or e["degree"]][:20]


def parse_experience(lines: list[Line]) -> list[dict]:
    blocks: list[dict] = []  # {"head": [lines], "body": [str], "years": str}
    previous = None
    for line in lines:
        cur = blocks[-1] if blocks else None
        if cur and (line.bullet or continues(line, previous)):
            if line.bullet or not cur["body"]:
                cur["body"].append(line.text)
            else:
                cur["body"][-1] = join(cur["body"][-1], line.text)
        elif cur and not line.bullet and len(line.text) > 70 and len(line.text.split()) > 10:
            cur["body"].append(line.text)  # a description written as a paragraph
        else:
            years, rest = take_years(line.text)
            if not cur or cur["body"] or (years and cur["years"]) or len(cur["head"]) >= 3:
                cur = {"head": [], "body": [], "years": ""}
                blocks.append(cur)
            cur["years"] = cur["years"] or years
            if rest:
                cur["head"].append(rest)
        previous = line

    out = []
    for block in blocks:
        parts: list[str] = []
        for text in block["head"]:
            for part in split_parts(strip_urls(text)):
                halves = re.split(r"\s+(?:at|@)\s+", part)
                if len(halves) != 2:
                    halves = [h.strip() for h in part.rsplit(",", 1)]
                    if len(halves) != 2 or bool(ROLE_RE.search(halves[0])) == bool(ROLE_RE.search(halves[1])):
                        halves = [part]
                parts += [h for h in halves if h and not PLACE_ONLY_RE.match(h)]
        titled = [p for p in parts if ROLE_RE.search(p)]  # "Core Member" beats "Developer Student Club"
        role = next((p for p in titled if not ORG_RE.search(p)), titled[0] if titled else "")
        others = [p for p in parts if p != role]
        places = [p for p in others if not LOCATION_RE.match(p)] or others
        place = next((p for p in places if ORG_RE.search(p)), places[0] if places else "")
        if not role and parts:
            if ORG_RE.search(parts[0]):
                place = parts[0]
                role = parts[1] if len(parts) > 1 and not LOCATION_RE.match(parts[1]) else ""
            else:
                role = parts[0]
                place = next((p for p in parts[1:] if not LOCATION_RE.match(p)), "")
        entry = {"role": role, "place": place, "years": block["years"], "description": " ".join(block["body"])[:2000]}
        if role or place:
            out.append(entry)
    return out[:30]


def parse_projects(lines: list[Line]) -> list[dict]:
    projects: list[dict] = []
    only_bullets = all(line.bullet for line in lines)  # then each bullet is its own project
    previous = None
    for line in lines:
        cur = projects[-1] if projects else None
        tech = TECH_LINE_RE.match(line.text)
        links = line_links(line)
        bare = strip_urls(LINK_LINE_RE.sub("", line.text))
        if cur and tech:
            cur["tags"] += [t for t in split_list(strip_urls(tech.group(1))) if len(t) <= 40]
        elif cur and links and (not bare or LINK_LINE_RE.match(line.text) or not LINK_WORDS_RE.sub("", bare)):
            cur["link"] = cur["link"] or links[0]
        elif cur and not only_bullets and (line.bullet or continues(line, previous)
                                           or (len(line.text) > 60 and line.text.endswith(".") and len(line.text.split()) > 9)):
            cur["description"] = join(cur["description"], line.text)
            cur["link"] = cur["link"] or (links[0] if links else "")
        else:
            _, text = take_years(line.text)
            text = strip_urls(text)
            head, *tail = re.split(r"\s*\|\s*", text)
            pieces = re.split(r"\s+[-–—]\s+|:\s+", head, maxsplit=1)
            title, description = pieces[0], pieces[1] if len(pieces) > 1 else ""
            tags: list[str] = []
            bracket = re.search(r"\s*\(([^()]*,[^()]*)\)\s*$", title)
            if bracket:
                tags, title = split_list(bracket.group(1)), title[:bracket.start()]
            for extra in tail:
                extra = LINK_WORDS_RE.sub("", extra).strip()
                if "," in extra or (extra and len(extra.split()) <= 3):
                    tags += split_list(extra)
                elif extra:
                    description = join(description, extra)
            title = LINK_WORDS_RE.sub("", title).strip(" ,;:|-–—") or title.strip()
            if title:
                projects.append({"title": title[:200], "description": description.strip(),
                                 "link": links[0] if links else "", "tags": [t for t in tags if len(t) <= 40]})
        previous = line
    for p in projects:
        p["description"] = p["description"][:2000]
        p["tags"] = list(dict.fromkeys(p["tags"]))[:12]
        if not p["tags"]:
            del p["tags"]
    return projects[:40]


def parse_achievements(lines: list[Line]) -> list[dict]:
    merged: list[Line] = []
    previous = None
    for line in lines:
        if merged and continues(line, previous):
            merged[-1].text = join(merged[-1].text, line.text)
            merged[-1].links += line.links
        else:
            merged.append(Line(line.text, line.x, links=list(line.links), bullet=line.bullet))
        previous = line
    out = []
    for line in merged:
        years, text = take_years(line.text)
        links = line_links(line)
        text = LINK_WORDS_RE.sub("", strip_urls(text)).strip(" ,;:|-–—") or strip_urls(text)
        pieces = re.split(r"\s+[-–—|]\s+|:\s+", text, maxsplit=1)
        title, detail = pieces[0].strip(), pieces[1].strip() if len(pieces) > 1 else ""
        if not title and out:
            out[-1]["years"] = out[-1]["years"] or years
        elif title:
            out.append({"title": title[:200], "detail": detail[:2000], "years": years, "link": links[0] if links else ""})
    return out[:40]


# ---------- all together ----------
def parse_lines(lines: list[Line]) -> dict:
    """Returns only the content fields that were actually found."""
    lines = tidy(lines)
    if not lines:
        return {}
    header, sections = split_sections(lines)
    contact = sections.get("contact", [])
    data = parse_header(header + contact, lines)
    data.update(parse_about(sections.get("about", [])))
    skills = parse_skills(sections.get("skills", []))
    spoken = parse_skills(sections.get("languages", []))
    if any(s.lower() in PROGRAMMING for s in spoken):  # "Languages" meaning programming languages
        skills = list({s.lower(): s for s in spoken + skills}.values())[:60]
    found = {
        "skills": skills,
        "projects": parse_projects(sections.get("projects", [])),
        "experience": parse_experience(sections.get("experience", [])),
        "education": parse_education(sections.get("education", [])),
        "achievements": parse_achievements(sections.get("achievements", [])),
    }
    data.update({key: value for key, value in found.items() if value})
    return data


def parse_resume_text(text: str) -> dict:
    return parse_lines([Line(raw.rstrip()) for raw in text.splitlines() if raw.strip()][:MAX_LINES])


def parse_resume(source: Path) -> dict:
    """source is a path or an open binary file."""
    return parse_lines(read_pdf(source))


import re
from collections import Counter

# Skill names and their alternative spellings.
SKILL_ALIASES = {
    # Programming languages
    "python": ["python", "python3"],
    "javascript": ["javascript", "js", "ecmascript"],
    "typescript": ["typescript", "ts"],
    "java": ["java"],
    "c": ["c language"],
    "c++": ["c++", "cpp"],
    "c#": ["c#", "c sharp"],
    "php": ["php"],
    "ruby": ["ruby"],
    "go": ["golang"],
    "rust": ["rust"],
    "swift": ["swift"],
    "kotlin": ["kotlin"],
    "r programming": ["r programming", "r language"],
    "scala": ["scala"],

    # Web development
    "html": ["html", "html5"],
    "css": ["css", "css3"],
    "react": ["react", "react.js", "reactjs"],
    "angular": ["angular", "angular.js"],
    "vue.js": ["vue.js", "vuejs"],
    "node.js": ["node.js", "nodejs"],
    "express": ["express", "express.js"],
    "next.js": ["next.js", "nextjs"],
    "bootstrap": ["bootstrap"],
    "tailwind css": ["tailwind css", "tailwindcss"],
    "jquery": ["jquery"],
    "sass": ["sass", "scss"],

    # Backend and APIs
    "fastapi": ["fastapi"],
    "django": ["django"],
    "flask": ["flask"],
    "spring boot": ["spring boot"],
    "asp.net": ["asp.net", "asp net"],
    "rest api": ["rest api", "restful api", "rest apis"],
    "graphql": ["graphql"],
    "microservices": ["microservices", "microservice"],

    # Databases
    "sql": ["sql"],
    "mysql": ["mysql"],
    "postgresql": ["postgresql", "postgres"],
    "mongodb": ["mongodb", "mongo db"],
    "redis": ["redis"],
    "oracle database": ["oracle database", "oracle db"],
    "sqlite": ["sqlite"],
    "firebase": ["firebase"],
    "microsoft sql server": ["sql server", "microsoft sql server"],

    # Data science and AI
    "machine learning": ["machine learning", "ml"],
    "deep learning": ["deep learning"],
    "artificial intelligence": ["artificial intelligence", "ai"],
    "natural language processing": ["natural language processing", "nlp"],
    "computer vision": ["computer vision"],
    "data analysis": ["data analysis", "data analytics"],
    "data science": ["data science"],
    "data visualization": ["data visualization"],
    "pandas": ["pandas"],
    "numpy": ["numpy"],
    "scikit-learn": ["scikit-learn", "sklearn"],
    "tensorflow": ["tensorflow"],
    "pytorch": ["pytorch"],
    "power bi": ["power bi"],
    "tableau": ["tableau"],
    "excel": ["excel", "microsoft excel"],
    "matplotlib": ["matplotlib"],
    "seaborn": ["seaborn"],

    # Cloud and DevOps
    "aws": ["aws", "amazon web services"],
    "azure": ["azure", "microsoft azure"],
    "gcp": ["gcp", "google cloud"],
    "docker": ["docker"],
    "kubernetes": ["kubernetes", "k8s"],
    "jenkins": ["jenkins"],
    "github actions": ["github actions"],
    "ci/cd": ["ci/cd", "continuous integration", "continuous delivery"],
    "linux": ["linux"],
    "git": ["git", "github", "gitlab"],
    "terraform": ["terraform"],
    "ansible": ["ansible"],

    # Business and professional skills
    "communication": ["communication", "communicate", "communicating"],
    "leadership": ["leadership", "team lead", "team leadership"],
    "teamwork": ["teamwork", "team work", "collaboration"],
    "problem solving": ["problem solving", "problem-solving"],
    "project management": ["project management"],
    "time management": ["time management"],
    "critical thinking": ["critical thinking"],
    "analytical skills": ["analytical skills", "analytical thinking"],
    "adaptability": ["adaptability", "adaptable"],
    "creativity": ["creativity", "creative thinking"],
    "negotiation": ["negotiation", "negotiating"],
    "customer service": ["customer service", "client service"],
    "sales": ["sales", "selling"],
    "digital marketing": ["digital marketing"],
    "seo": ["seo", "search engine optimization"],
    "agile": ["agile", "scrum"],
    "business analysis": ["business analysis", "business analyst"],
    "recruitment": ["recruitment", "talent acquisition"],
    "human resources": ["human resources", "hr"],
    "financial analysis": ["financial analysis"],
}

STOP_WORDS = {
    "the", "and", "for", "with", "you", "your", "are", "our",
    "this", "that", "will", "from", "have", "has", "was", "were",
    "but", "not", "all", "can", "job", "role", "work", "years",
    "year", "experience", "ability", "skills", "skill", "required",
    "preferred", "using", "use", "into", "about", "their", "they",
    "who", "what", "when", "where", "how", "team", "candidate",
    "should", "would", "could", "must", "also", "such", "than",
    "then", "these", "those", "being", "been", "its", "within",
    "across", "including", "responsible", "responsibilities",
    "strong", "good", "excellent", "workplace", "working",
    "knowledge", "ability", "support", "provide", "develop",
    "ensure", "etc", "new", "one", "two", "three"
}


def normalize_text(text: str) -> str:
    """Normalize text before matching."""
    return re.sub(r"\s+", " ", text.lower()).strip()


def _contains(text: str, phrase: str) -> bool:
    """Match a complete word or phrase, not part of another word."""
    pattern = (
        r"(?<![a-z0-9])"
        + re.escape(phrase.lower())
        + r"(?![a-z0-9])"
    )
    return re.search(pattern, text, re.I) is not None


def detect_skills(text: str) -> set[str]:
    """Detect recognized skills and return canonical skill names."""
    text = normalize_text(text)
    found = set()

    for canonical, aliases in SKILL_ALIASES.items():
        for alias in aliases:
            if _contains(text, alias):
                found.add(canonical)
                break

    return found


def extract_keywords(text: str, limit: int = 25) -> list[str]:
    """Extract useful, non-generic words from job descriptions."""
    words = re.findall(r"[a-z][a-z0-9+#.-]*", normalize_text(text))

    cleaned = []

    for word in words:
        word = word.strip(".-")

        if (
            len(word) >= 3
            and word not in STOP_WORDS
            and not word.isdigit()
        ):
            cleaned.append(word)

    counts = Counter(cleaned)

    return [word for word, _ in counts.most_common(limit)]


def analyze_resume(resume_text: str, job_description: str) -> dict:
    """Compare a resume with a job description."""

    resume = normalize_text(resume_text)
    job = normalize_text(job_description)

    # Detect skills
    resume_skills = detect_skills(resume)
    job_skills = detect_skills(job)

    matched = sorted(resume_skills & job_skills)
    missing = sorted(job_skills - resume_skills)

    # Keyword matching
    keywords = extract_keywords(job, 25)

    term_matches = [
        word for word in keywords
        if _contains(resume, word)
    ]

    keyword_coverage = (
        len(term_matches) / len(keywords)
        if keywords else 0
    )

    # Skill coverage
    skill_coverage = (
        len(matched) / len(job_skills)
        if job_skills else 0
    )

    # Resume completeness
    completeness_checks = [
        bool(re.search(
            r"\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b",
            resume,
            re.I
        )),
        bool(re.search(
            r"\b(experience|employment|internship)\b",
            resume,
            re.I
        )),
        bool(re.search(
            r"\b(education|bachelor|master|degree|university|college)\b",
            resume,
            re.I
        )),
        bool(re.search(
            r"\b(project|projects)\b",
            resume,
            re.I
        )),
        len(resume) >= 500,
    ]

    completeness = sum(completeness_checks) / len(completeness_checks)

    # Calculate match score
    if job_skills:
        score = (
            0.65 * skill_coverage
            + 0.25 * keyword_coverage
            + 0.10 * completeness
        )
    else:
        score = (
            0.90 * keyword_coverage
            + 0.10 * completeness
        )

    score = round(max(0, min(100, score * 100)))

    # Generate recommendations
    suggestions = []

    if not job_skills:
        suggestions.append(
            "The job description contains no recognized skills. "
            "Review the job requirements and add relevant skills "
            "to the analyzer's skill dictionary."
        )

    if missing:
        suggestions.append(
            "If you genuinely have these skills, make them visible "
            "in your resume: " + ", ".join(missing[:10]) + "."
        )

    if not completeness_checks[0]:
        suggestions.append(
            "Add a professional email address and reliable contact details."
        )

    if not completeness_checks[1]:
        suggestions.append(
            "Include a work experience, employment, or internship section."
        )

    if not completeness_checks[2]:
        suggestions.append(
            "Include your education, degree, university, or qualifications."
        )

    if not completeness_checks[3]:
        suggestions.append(
            "Add 2-3 relevant projects explaining your contribution "
            "and measurable results."
        )

    if not re.search(
        r"\b(achieved|improved|increased|reduced|built|developed|led)\b",
        resume,
        re.I
    ):
        suggestions.append(
            "Use strong action verbs and measurable achievements "
            "to describe your work."
        )

    if len(resume) < 900:
        suggestions.append(
            "Consider adding relevant experience, projects, "
            "education, and certifications where applicable."
        )

    if not suggestions:
        suggestions.append(
            "Your resume covers many detected job requirements. "
            "Tailor your summary and experience bullets to this role."
        )

    return {
        "matchScore": score,
        "matchedSkills": matched,
        "missingSkills": missing,
        "suggestions": suggestions,
        "resumeSkills": sorted(resume_skills),
        "jobSkills": sorted(job_skills),
        "termMatches": term_matches,
        "note": (
            "Heuristic estimate only. Skill aliases and keywords are "
            "matched using text rules, not semantic AI. Review findings "
            "manually before making career decisions."
        )
    }

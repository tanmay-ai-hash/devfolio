from pydantic import BaseModel, Field


class Project(BaseModel):
    title: str = ""
    description: str = ""
    link: str = ""
    image: str = ""   # file name of an uploaded photo (see /api/upload-image)


class Education(BaseModel):
    institution: str = ""
    degree: str = ""
    years: str = ""


class PortfolioContent(BaseModel):
    """Everything the editor panel can change. Templates read these fields."""
    name: str = "Your Name"
    headline: str = "I build things people remember."
    intro: str = ""
    email: str = ""
    skills: list[str] = Field(default_factory=list)
    projects: list[Project] = Field(default_factory=list)
    education: list[Education] = Field(default_factory=list)
    accent: str = "#ff5a36"
    # Turn whole sections on or off
    show_projects: bool = True
    show_education: bool = True
    show_skills: bool = True


class PreviewRequest(BaseModel):
    template: str = "velocity"
    content: PortfolioContent


class SaveRequest(PreviewRequest):
    pass

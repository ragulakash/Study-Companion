from pydantic import BaseModel, Field
from typing import List, Dict, Any, Optional
from datetime import datetime

# Document Schemas
class DocumentBase(BaseModel):
    filename: str

class DocumentResponse(DocumentBase):
    id: int
    created_at: datetime

    class Config:
        from_attributes = True

class DocumentDetailResponse(DocumentResponse):
    markdown_content: str

    class Config:
        from_attributes = True

# Q&A Schemas
class QARequest(BaseModel):
    document_id: Optional[int] = None  # If None, query across all documents
    question: str
    chat_history: Optional[List[Dict[str, str]]] = []

class Citation(BaseModel):
    text: str
    doc_id: int
    filename: str
    chunk_index: int

class QAResponse(BaseModel):
    answer: str
    citations: List[Citation]
    suggested_questions: List[str]

# Study Tools Schemas
class FlashcardResponse(BaseModel):
    id: int
    question: str
    answer: str

    class Config:
        from_attributes = True

class MCQResponse(BaseModel):
    id: int
    question: str
    options: List[str]
    correct_option: int
    explanation: str

    class Config:
        from_attributes = True

class StudyMaterialResponse(BaseModel):
    id: int
    material_type: str
    title: str
    content: str

    class Config:
        from_attributes = True

# Placement Prep Schemas
class ResumeAnalysisRequest(BaseModel):
    jd_text: str

class ResumeAnalysisResponse(BaseModel):
    score: int
    match_percentage: int
    matching_keywords: List[str]
    missing_keywords: List[str]
    strengths: List[str]
    gaps: List[str]
    recommendations: List[str]

class ProjectExplainerRequest(BaseModel):
    project_text: str
    level: str  # 'eli5', 'mid_level', 'architect'

class ProjectExplainerResponse(BaseModel):
    level: str
    explanation: str

# Knowledge Graph Schemas
class ConceptNodeSchema(BaseModel):
    id: str
    label: str
    description: str
    type: str

class ConceptEdgeSchema(BaseModel):
    source: str
    target: str
    relationship: str

class KnowledgeGraphResponse(BaseModel):
    nodes: List[ConceptNodeSchema]
    edges: List[ConceptEdgeSchema]

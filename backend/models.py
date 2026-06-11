from sqlalchemy import Column, Integer, String, Text, ForeignKey, DateTime, JSON
from sqlalchemy.orm import relationship, relationship as orm_relationship
from datetime import datetime
from backend.database import Base

class Document(Base):
    __tablename__ = "documents"

    id = Column(Integer, primary_key=True, index=True)
    filename = Column(String, nullable=False)
    file_path = Column(String, nullable=False)
    markdown_content = Column(Text, nullable=False)
    created_at = Column(DateTime, default=datetime.utcnow)

    # Relationships
    flashcards = relationship("Flashcard", back_populates="document", cascade="all, delete-orphan")
    mcqs = relationship("MCQ", back_populates="document", cascade="all, delete-orphan")
    study_materials = relationship("StudyMaterial", back_populates="document", cascade="all, delete-orphan")
    concept_nodes = relationship("ConceptNode", back_populates="document", cascade="all, delete-orphan")
    concept_edges = relationship("ConceptEdge", back_populates="document", cascade="all, delete-orphan")

class Flashcard(Base):
    __tablename__ = "flashcards"

    id = Column(Integer, primary_key=True, index=True)
    document_id = Column(Integer, ForeignKey("documents.id", ondelete="CASCADE"), nullable=False)
    question = Column(Text, nullable=False)
    answer = Column(Text, nullable=False)
    created_at = Column(DateTime, default=datetime.utcnow)

    document = relationship("Document", back_populates="flashcards")

class MCQ(Base):
    __tablename__ = "mcqs"

    id = Column(Integer, primary_key=True, index=True)
    document_id = Column(Integer, ForeignKey("documents.id", ondelete="CASCADE"), nullable=False)
    question = Column(Text, nullable=False)
    options = Column(JSON, nullable=False)  # List of strings e.g. ["A", "B", "C", "D"]
    correct_option = Column(Integer, nullable=False)  # Index (0 to 3)
    explanation = Column(Text, nullable=False)
    created_at = Column(DateTime, default=datetime.utcnow)

    document = relationship("Document", back_populates="mcqs")

class StudyMaterial(Base):
    __tablename__ = "study_materials"

    id = Column(Integer, primary_key=True, index=True)
    document_id = Column(Integer, ForeignKey("documents.id", ondelete="CASCADE"), nullable=False)
    material_type = Column(String, nullable=False)  # 'notes', 'study_plan', 'project_explanation'
    title = Column(String, nullable=False)
    content = Column(Text, nullable=False)
    created_at = Column(DateTime, default=datetime.utcnow)

    document = relationship("Document", back_populates="study_materials")

class ResumeAnalysis(Base):
    __tablename__ = "resume_analyses"

    id = Column(Integer, primary_key=True, index=True)
    resume_filename = Column(String, nullable=False)
    jd_text = Column(Text, nullable=False)
    score = Column(Integer, nullable=False)  # 0 to 100
    analysis_result = Column(JSON, nullable=False)  # JSON structure containing matching, gaps, key skills etc
    created_at = Column(DateTime, default=datetime.utcnow)

class ConceptNode(Base):
    __tablename__ = "concept_nodes"

    id = Column(Integer, primary_key=True, index=True)
    document_id = Column(Integer, ForeignKey("documents.id", ondelete="CASCADE"), nullable=False)
    concept_id = Column(String, nullable=False, index=True)  # unique tag for referencing, e.g. 'linear_regression'
    label = Column(String, nullable=False)  # Display name e.g., 'Linear Regression'
    description = Column(Text, nullable=False)  # Definition
    concept_type = Column(String, nullable=False)  # e.g., 'algorithm', 'system', 'language', 'definition'

    document = relationship("Document", back_populates="concept_nodes")

class ConceptEdge(Base):
    __tablename__ = "concept_edges"

    id = Column(Integer, primary_key=True, index=True)
    document_id = Column(Integer, ForeignKey("documents.id", ondelete="CASCADE"), nullable=False)
    source = Column(String, nullable=False)  # source concept_id
    target = Column(String, nullable=False)  # target concept_id
    relationship = Column(String, nullable=False)  # e.g. 'used_for', 'extends', 'defines', 'depends_on'

    document = orm_relationship("Document", back_populates="concept_edges")

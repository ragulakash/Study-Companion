import logging
import os
import shutil
from fastapi import FastAPI, Depends, HTTPException, UploadFile, File, Form
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy.orm import Session
from typing import List, Optional

import backend.config as config
import backend.models as models
import backend.schemas as schemas
from backend.database import Engine, Base, get_db
from backend.document_processor import parse_to_markdown, chunk_markdown
from backend.vector_store import ChromaVectorStore
from backend.gemini_service import GeminiService

# Set up logging
logging.basicConfig(level=logging.INFO)
logger = logging.getLogger("main")

# Auto-create tables in the database (PostgreSQL or fallback SQLite)
try:
    logger.info("Initializing database tables...")
    Base.metadata.create_all(bind=Engine)
    logger.info("Database tables initialized.")
except Exception as e:
    logger.error(f"Failed to initialize database tables: {e}")

# Initialize services
vector_store = ChromaVectorStore()
gemini_service = GeminiService()

app = FastAPI(title="AI Study Companion API", version="1.0.0")

# CORS Setup
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],  # For local development ease, allow all origins
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# --- Endpoints ---

@app.get("/")
def read_root():
    return {"message": "AI Study Companion API is running successfully!"}

@app.get("/api/documents", response_model=List[schemas.DocumentResponse])
def list_documents(db: Session = Depends(get_db)):
    docs = db.query(models.Document).order_by(models.Document.created_at.desc()).all()
    return docs

@app.post("/api/documents/upload", response_model=schemas.DocumentResponse)
def upload_document(file: UploadFile = File(...), db: Session = Depends(get_db)):
    # Save the file temporarily
    temp_path = os.path.join(config.UPLOAD_DIR, file.filename)
    logger.info(f"Uploading file: {file.filename}")
    
    try:
        with open(temp_path, "wb") as buffer:
            shutil.copyfileobj(file.file, buffer)
        
        # 1. Parse using MarkItDown
        markdown_content = parse_to_markdown(temp_path)
        
        # 2. Save Document to Database
        db_doc = models.Document(
            filename=file.filename,
            file_path=temp_path,
            markdown_content=markdown_content
        )
        db.add(db_doc)
        db.commit()
        db.refresh(db_doc)
        
        # 3. Chunk and Embed into ChromaDB
        chunks = chunk_markdown(markdown_content)
        vector_store.add_document_chunks(doc_id=db_doc.id, filename=file.filename, chunks=chunks)
        
        # 4. Extract Concept Graph (Run asynchronously or synchronously)
        logger.info(f"Extracting Knowledge Graph for document {db_doc.id}")
        graph = gemini_service.extract_knowledge_graph(markdown_content)
        
        # Save concept nodes and edges
        for node in graph.get("nodes", []):
            db_node = models.ConceptNode(
                document_id=db_doc.id,
                concept_id=node.get("id"),
                label=node.get("label"),
                description=node.get("description"),
                concept_type=node.get("type", "core_concept")
            )
            db.add(db_node)
            
        for edge in graph.get("edges", []):
            db_edge = models.ConceptEdge(
                document_id=db_doc.id,
                source=edge.get("source"),
                target=edge.get("target"),
                relationship=edge.get("relationship")
            )
            db.add(db_edge)
            
        db.commit()
        logger.info(f"Successfully processed and indexed document {db_doc.id}")
        return db_doc
        
    except Exception as e:
        db.rollback()
        logger.error(f"Error during document processing: {e}")
        # Clean up temp file if exists
        if os.path.exists(temp_path):
            os.remove(temp_path)
        raise HTTPException(status_code=500, detail=f"Failed to process document: {str(e)}")

@app.delete("/api/documents/{doc_id}")
def delete_document(doc_id: int, db: Session = Depends(get_db)):
    doc = db.query(models.Document).filter(models.Document.id == doc_id).first()
    if not doc:
        raise HTTPException(status_code=404, detail="Document not found")
        
    try:
        # Delete from ChromaDB
        vector_store.delete_document_chunks(doc_id)
        
        # Delete original file
        if os.path.exists(doc.file_path):
            os.remove(doc.file_path)
            
        # Delete from DB (cascade deletes flashcards, mcqs, study_materials, nodes, edges)
        db.delete(doc)
        db.commit()
        return {"detail": "Document deleted successfully"}
    except Exception as e:
        db.rollback()
        logger.error(f"Error deleting document {doc_id}: {e}")
        raise HTTPException(status_code=500, detail=f"Failed to delete document: {str(e)}")

@app.get("/api/documents/{doc_id}", response_model=schemas.DocumentDetailResponse)
def get_document_details(doc_id: int, db: Session = Depends(get_db)):
    doc = db.query(models.Document).filter(models.Document.id == doc_id).first()
    if not doc:
        raise HTTPException(status_code=404, detail="Document not found")
    return doc

@app.post("/api/qa", response_model=schemas.QAResponse)
def ask_question(qa_req: schemas.QARequest, db: Session = Depends(get_db)):
    # 1. Retrieve similar chunks from ChromaDB
    # If a document ID is provided, query only in that document
    similar_chunks = vector_store.query_similar_chunks(
        query=qa_req.question,
        limit=5,
        doc_id=qa_req.document_id
    )
    
    # 2. Extract text and build citations list
    citations = []
    chunk_texts = []
    for chunk in similar_chunks:
        chunk_texts.append(chunk["text"])
        citations.append(schemas.Citation(
            text=chunk["text"],
            doc_id=chunk["metadata"]["doc_id"],
            filename=chunk["metadata"]["filename"],
            chunk_index=chunk["metadata"]["chunk_index"]
        ))
        
    # 3. Request answer from Gemini
    gemini_resp = gemini_service.get_qa_answer(
        query=qa_req.question,
        context_chunks=chunk_texts,
        chat_history=qa_req.chat_history
    )
    
    return schemas.QAResponse(
        answer=gemini_resp.get("answer", ""),
        citations=citations,
        suggested_questions=gemini_resp.get("suggested_questions", [])
    )

@app.post("/api/study-material/generate")
def generate_study_material(
    doc_id: int = Form(...),
    material_type: str = Form(...),  # 'notes', 'flashcards', 'mcqs', 'study_plan'
    db: Session = Depends(get_db)
):
    doc = db.query(models.Document).filter(models.Document.id == doc_id).first()
    if not doc:
        raise HTTPException(status_code=404, detail="Document not found")
        
    # Check if already generated and saved
    if material_type == "notes":
        existing = db.query(models.StudyMaterial).filter(
            models.StudyMaterial.document_id == doc_id,
            models.StudyMaterial.material_type == "notes"
        ).first()
        if existing:
            return {"type": "notes", "data": existing.content}
            
        # Generate new
        content = gemini_service.generate_revision_notes(doc.markdown_content)
        new_material = models.StudyMaterial(
            document_id=doc_id,
            material_type="notes",
            title=f"Revision Notes - {doc.filename}",
            content=content
        )
        db.add(new_material)
        db.commit()
        return {"type": "notes", "data": content}
        
    elif material_type == "flashcards":
        existing = db.query(models.Flashcard).filter(models.Flashcard.document_id == doc_id).all()
        if existing:
            return {"type": "flashcards", "data": existing}
            
        # Generate new
        cards = gemini_service.generate_flashcards(doc.markdown_content)
        db_cards = []
        for card in cards:
            db_card = models.Flashcard(
                document_id=doc_id,
                question=card.get("question"),
                answer=card.get("answer")
            )
            db.add(db_card)
            db_cards.append(db_card)
        db.commit()
        # Refresh to get IDs
        for card in db_cards:
            db.refresh(card)
        return {"type": "flashcards", "data": db_cards}
        
    elif material_type == "mcqs":
        existing = db.query(models.MCQ).filter(models.MCQ.document_id == doc_id).all()
        if existing:
            return {"type": "mcqs", "data": existing}
            
        # Generate new
        mcqs = gemini_service.generate_mcqs(doc.markdown_content)
        db_mcqs = []
        for mcq in mcqs:
            db_mcq = models.MCQ(
                document_id=doc_id,
                question=mcq.get("question"),
                options=mcq.get("options"),
                correct_option=mcq.get("correct_option"),
                explanation=mcq.get("explanation")
            )
            db.add(db_mcq)
            db_mcqs.append(db_mcq)
        db.commit()
        for mcq in db_mcqs:
            db.refresh(mcq)
        return {"type": "mcqs", "data": db_mcqs}
        
    elif material_type == "study_plan":
        existing = db.query(models.StudyMaterial).filter(
            models.StudyMaterial.document_id == doc_id,
            models.StudyMaterial.material_type == "study_plan"
        ).first()
        if existing:
            import json
            return {"type": "study_plan", "data": json.loads(existing.content)}
            
        # Generate new
        plan = gemini_service.generate_study_plan(doc.markdown_content)
        import json
        new_material = models.StudyMaterial(
            document_id=doc_id,
            material_type="study_plan",
            title=f"Study Plan - {doc.filename}",
            content=json.dumps(plan)
        )
        db.add(new_material)
        db.commit()
        return {"type": "study_plan", "data": plan}
        
    else:
        raise HTTPException(status_code=400, detail="Invalid study material type requested")

@app.get("/api/study-material/{material_type}/{doc_id}")
def get_study_material(material_type: str, doc_id: int, db: Session = Depends(get_db)):
    if material_type == "notes":
        notes = db.query(models.StudyMaterial).filter(
            models.StudyMaterial.document_id == doc_id,
            models.StudyMaterial.material_type == "notes"
        ).first()
        if not notes:
            return {"type": "notes", "data": None}
        return {"type": "notes", "data": notes.content}
        
    elif material_type == "flashcards":
        cards = db.query(models.Flashcard).filter(models.Flashcard.document_id == doc_id).all()
        return {"type": "flashcards", "data": cards if cards else None}
        
    elif material_type == "mcqs":
        mcqs = db.query(models.MCQ).filter(models.MCQ.document_id == doc_id).all()
        return {"type": "mcqs", "data": mcqs if mcqs else None}
        
    elif material_type == "study_plan":
        plan = db.query(models.StudyMaterial).filter(
            models.StudyMaterial.document_id == doc_id,
            models.StudyMaterial.material_type == "study_plan"
        ).first()
        if not plan:
            return {"type": "study_plan", "data": None}
        import json
        return {"type": "study_plan", "data": json.loads(plan.content)}
        
    else:
        raise HTTPException(status_code=400, detail="Invalid material type")

@app.get("/api/knowledge-graph/{doc_id}", response_model=schemas.KnowledgeGraphResponse)
def get_knowledge_graph(doc_id: int, db: Session = Depends(get_db)):
    nodes = db.query(models.ConceptNode).filter(models.ConceptNode.document_id == doc_id).all()
    edges = db.query(models.ConceptEdge).filter(models.ConceptEdge.document_id == doc_id).all()
    
    # Form response format
    node_schemas = [schemas.ConceptNodeSchema(
        id=n.concept_id, label=n.label, description=n.description, type=n.concept_type
    ) for n in nodes]
    
    edge_schemas = [schemas.ConceptEdgeSchema(
        source=e.source, target=e.target, relationship=e.relationship
    ) for e in edges]
    
    return schemas.KnowledgeGraphResponse(nodes=node_schemas, edges=edge_schemas)

@app.post("/api/placement/analyze-resume", response_model=schemas.ResumeAnalysisResponse)
def analyze_resume(
    resume_file: UploadFile = File(...),
    jd_text: str = Form(...),
    db: Session = Depends(get_db)
):
    temp_path = os.path.join(config.UPLOAD_DIR, f"resume_{resume_file.filename}")
    try:
        with open(temp_path, "wb") as buffer:
            shutil.copyfileobj(resume_file.file, buffer)
            
        # 1. Parse resume text using MarkItDown
        resume_text = parse_to_markdown(temp_path)
        
        # 2. Analyze using Gemini
        analysis = gemini_service.analyze_resume_vs_jd(resume_text, jd_text)
        
        # 3. Store analysis in Database (optional tracking)
        db_analysis = models.ResumeAnalysis(
            resume_filename=resume_file.filename,
            jd_text=jd_text,
            score=analysis.get("score", 0),
            analysis_result=analysis
        )
        db.add(db_analysis)
        db.commit()
        
        # Delete temporary file
        os.remove(temp_path)
        
        return schemas.ResumeAnalysisResponse(
            score=analysis.get("score", 0),
            match_percentage=analysis.get("match_percentage", 0),
            matching_keywords=analysis.get("matching_keywords", []),
            missing_keywords=analysis.get("missing_keywords", []),
            strengths=analysis.get("strengths", []),
            gaps=analysis.get("gaps", []),
            recommendations=analysis.get("recommendations", [])
        )
    except Exception as e:
        logger.error(f"Resume analysis failed: {e}")
        if os.path.exists(temp_path):
            os.remove(temp_path)
        raise HTTPException(status_code=500, detail=f"Failed to analyze resume: {str(e)}")

@app.post("/api/placement/project-explainer", response_model=schemas.ProjectExplainerResponse)
def explain_project(req: schemas.ProjectExplainerRequest):
    explanation = gemini_service.explain_project(req.project_text, req.level)
    return schemas.ProjectExplainerResponse(
        level=req.level,
        explanation=explanation
    )

@app.post("/api/placement/interview-prep")
def interview_prep(
    doc_id: Optional[int] = Form(None),
    chat_history_json: str = Form(...),  # JSON string representation of List[Dict[str, str]]
    db: Session = Depends(get_db)
):
    import json
    try:
        chat_history = json.loads(chat_history_json)
    except Exception:
        raise HTTPException(status_code=400, detail="Invalid chat history format")

    # Fetch context: either from document_id or default resume
    context = ""
    if doc_id:
        doc = db.query(models.Document).filter(models.Document.id == doc_id).first()
        if doc:
            context = doc.markdown_content[:8000]  # Capping context size
            
    # Generate interviewer response
    interviewer_reply = gemini_service.generate_interview_question(context, chat_history)
    return {"reply": interviewer_reply}

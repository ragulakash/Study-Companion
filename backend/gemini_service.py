import logging
from google import genai
from google.genai import types
from pydantic import BaseModel, Field
from typing import List, Dict, Any, Optional
import backend.config as config

logger = logging.getLogger("gemini_service")

# --- Structured Output Pydantic Schemas for Gemini ---

class GeminiFlashcard(BaseModel):
    question: str
    answer: str

class GeminiFlashcardList(BaseModel):
    flashcards: List[GeminiFlashcard]

class GeminiMCQ(BaseModel):
    question: str
    options: List[str] = Field(description="Must contain exactly 4 choices")
    correct_option: int = Field(description="0-based index of the correct option (0 to 3)")
    explanation: str

class GeminiMCQList(BaseModel):
    mcqs: List[GeminiMCQ]

class GeminiConceptNode(BaseModel):
    id: str = Field(description="Lowercase alphanumeric ID with underscores, e.g. 'database_index'")
    label: str = Field(description="Human readable display name, e.g. 'Database Index'")
    description: str = Field(description="Brief clear definition/explanation of the concept")
    type: str = Field(description="Category of concept: 'algorithm', 'system', 'language', 'definition', 'core_concept'")

class GeminiConceptEdge(BaseModel):
    source: str = Field(description="ID of the source concept node")
    target: str = Field(description="ID of the target concept node")
    relationship: str = Field(description="Type of connection, e.g. 'extends', 'depends_on', 'part_of', 'solves'")

class GeminiConceptGraph(BaseModel):
    nodes: List[GeminiConceptNode]
    edges: List[GeminiConceptEdge]

class GeminiResumeAnalysis(BaseModel):
    score: int = Field(description="Overall alignment score from 0 to 100")
    match_percentage: int = Field(description="Match percentage")
    matching_keywords: List[str] = Field(description="Keywords found in both resume and Job Description")
    missing_keywords: List[str] = Field(description="Essential keywords/skills present in JD but missing in resume")
    strengths: List[str] = Field(description="Key strengths highlighting why candidate is a match")
    gaps: List[str] = Field(description="Areas where the candidate lacks skills or experience")
    recommendations: List[str] = Field(description="Actionable recommendations to improve the resume for this JD")

class StudyTimelineBlock(BaseModel):
    title: str = Field(description="Topic/Timeline heading, e.g. 'Day 1: Fundamentals'")
    content: str = Field(description="Description of study targets, key concepts to cover, and self-test recommendations")

class GeminiStudyPlan(BaseModel):
    title: str
    timeline: List[StudyTimelineBlock]

class GeminiQAResponse(BaseModel):
    answer: str = Field(description="Detailed, structured answer to the query in Markdown format.")
    suggested_questions: List[str] = Field(description="3 suggested follow-up questions related to the response.")


# --- Gemini Service Implementation ---

class GeminiService:
    def __init__(self):
        self.api_key = config.GEMINI_API_KEY
        if self.api_key and self.api_key != "your_gemini_api_key_here":
            self.client = genai.Client(api_key=self.api_key)
        else:
            self.client = None
            logger.warning("Gemini API Key is not set or placeholder. Gemini features will run in mock mode.")

    def get_qa_answer(self, query: str, context_chunks: List[str], chat_history: List[Dict[str, str]]) -> Dict[str, Any]:
        """
        Performs Retrieval-Augmented Generation (RAG) to answer questions based on document context.
        """
        if not self.client:
            return {
                "answer": "⚠️ **Gemini API Key is missing.** Please add your key to the `.env` file to enable live Q&A.",
                "suggested_questions": ["How do I set my Gemini API Key?", "What is ChromaDB?"]
            }

        # Combine chunks into context string
        context_str = "\n\n---\n\n".join(context_chunks)
        
        # Build prompt
        prompt = f"""You are a helpful study companion assistant. Answer the user's question using the document context provided below. 
If the answer cannot be found in the context, say: "I couldn't find details on that topic in your documents, but here is what I know generally:" and then provide a general answer based on your knowledge base.

---
DOCUMENT CONTEXT:
{context_str}
---

USER QUESTION:
{query}
"""

        # Setup messages with history
        contents = []
        for msg in chat_history:
            role = "user" if msg["role"] == "user" else "model"
            contents.append(types.Content(role=role, parts=[types.Part.from_text(text=msg["content"])]))
        
        contents.append(types.Content(role="user", parts=[types.Part.from_text(text=prompt)]))

        try:
            logger.info("Calling Gemini for Q&A...")
            response = self.client.models.generate_content(
                model="gemini-2.5-flash",
                contents=contents,
                config=types.GenerateContentConfig(
                    response_mime_type="application/json",
                    response_schema=GeminiQAResponse,
                ),
            )
            import json
            return json.loads(response.text)
        except Exception as e:
            logger.error(f"Gemini Q&A call failed: {e}")
            return {
                "answer": f"An error occurred while calling the Gemini API: {str(e)}",
                "suggested_questions": ["Please try resubmitting your query."]
            }

    def generate_flashcards(self, text: str) -> List[Dict[str, str]]:
        """
        Generates flippable flashcards summarizing key points in the text.
        """
        if not self.client:
            return [
                {"question": "What is AI Study Companion?", "answer": "A document analyzer platform."},
                {"question": "How do I start?", "answer": "Upload a PDF or Word file in the dashboard."}
            ]

        prompt = f"""Analyze the following text and generate a list of 5-8 flashcard study questions and answers. Focus on core concepts, terminology, formulas, or key take-aways.

TEXT:
{text[:15000]}  # Capping to avoid token limits
"""

        try:
            logger.info("Generating flashcards using Gemini...")
            response = self.client.models.generate_content(
                model="gemini-2.5-flash",
                contents=prompt,
                config=types.GenerateContentConfig(
                    response_mime_type="application/json",
                    response_schema=GeminiFlashcardList,
                ),
            )
            import json
            data = json.loads(response.text)
            return data.get("flashcards", [])
        except Exception as e:
            logger.error(f"Flashcard generation failed: {e}")
            return [{"question": "Error", "answer": f"Failed to generate flashcards: {str(e)}"}]

    def generate_mcqs(self, text: str) -> List[Dict[str, Any]]:
        """
        Generates 4-option multiple choice questions for study self-evaluation.
        """
        if not self.client:
            return [
                {
                    "question": "Which tool converts documents to Markdown in this project?",
                    "options": ["Pandoc", "MarkItDown", "BeautifulSoup", "Tesseract"],
                    "correct_option": 1,
                    "explanation": "MarkItDown is used to parse documents into Markdown."
                }
            ]

        prompt = f"""Create a set of 5 multiple-choice questions (MCQs) to test user comprehension on the following text. 
Each question must have exactly 4 options, a correct option index (0 to 3), and a short explanation of the answer.

TEXT:
{text[:15000]}
"""

        try:
            logger.info("Generating MCQs using Gemini...")
            response = self.client.models.generate_content(
                model="gemini-2.5-flash",
                contents=prompt,
                config=types.GenerateContentConfig(
                    response_mime_type="application/json",
                    response_schema=GeminiMCQList,
                ),
            )
            import json
            data = json.loads(response.text)
            return data.get("mcqs", [])
        except Exception as e:
            logger.error(f"MCQ generation failed: {e}")
            return []

    def generate_study_plan(self, text: str) -> Dict[str, Any]:
        """
        Creates a custom study timeline layout mapping concepts to blocks.
        """
        if not self.client:
            return {
                "title": "Basic Study Plan",
                "timeline": [
                    {"title": "Day 1", "content": "Review the uploaded material overview."},
                    {"title": "Day 2", "content": "Practice Q&A and take MCQs."}
                ]
            }

        prompt = f"""Generate a personalized study timeline/plan based on the content of the text below. 
Organize the material logically (e.g., Day 1 to Day 5 or Week 1 to Week 3) mapping the core topics to specific study sessions.

TEXT:
{text[:12000]}
"""

        try:
            logger.info("Generating study plan using Gemini...")
            response = self.client.models.generate_content(
                model="gemini-2.5-flash",
                contents=prompt,
                config=types.GenerateContentConfig(
                    response_mime_type="application/json",
                    response_schema=GeminiStudyPlan,
                ),
            )
            import json
            return json.loads(response.text)
        except Exception as e:
            logger.error(f"Study plan generation failed: {e}")
            return {
                "title": "Error generating plan",
                "timeline": [{"title": "Retry", "content": str(e)}]
            }

    def generate_revision_notes(self, text: str) -> str:
        """
        Generates structured revision notes in markdown.
        """
        if not self.client:
            return "# Revision Notes\n\nNotes are unavailable in mock mode. Add a Gemini API key."

        prompt = f"""You are an expert tutor. Summarize the following document text into highly structured, beautiful, easy-to-read Revision Notes in Markdown format. 
Use clear headers, bullet points, bold key terms, and summaries. Do not summarize this prompt itself.

TEXT:
{text[:20000]}
"""

        try:
            logger.info("Generating revision notes using Gemini...")
            response = self.client.models.generate_content(
                model="gemini-2.5-flash",
                contents=prompt,
            )
            return response.text
        except Exception as e:
            logger.error(f"Revision notes generation failed: {e}")
            return f"# Error\n\nFailed to generate revision notes: {str(e)}"

    def extract_knowledge_graph(self, text: str) -> Dict[str, List[Dict[str, Any]]]:
        """
        Extracts key concepts and their relationships from the text to form a knowledge graph.
        """
        if not self.client:
            return {
                "nodes": [
                    {"id": "doc", "label": "Document", "description": "The uploaded text content", "type": "core_concept"},
                    {"id": "gemini", "label": "Gemini API", "description": "Google generative AI model", "type": "system"}
                ],
                "edges": [
                    {"source": "gemini", "target": "doc", "relationship": "explains"}
                ]
            }

        prompt = f"""Identify the most important concept nouns, definitions, and inter-dependencies in the text below. 
Generate a list of unique Concept Nodes (id, label, description, type) and Connection Edges (source, target, relationship) between them.
Make sure the source and target values match node IDs exactly! Keep the nodes count between 6 to 12.

TEXT:
{text[:12000]}
"""

        try:
            logger.info("Extracting knowledge graph using Gemini...")
            response = self.client.models.generate_content(
                model="gemini-2.5-flash",
                contents=prompt,
                config=types.GenerateContentConfig(
                    response_mime_type="application/json",
                    response_schema=GeminiConceptGraph,
                ),
            )
            import json
            return json.loads(response.text)
        except Exception as e:
            logger.error(f"Knowledge graph extraction failed: {e}")
            return {"nodes": [], "edges": []}

    def analyze_resume_vs_jd(self, resume_text: str, jd_text: str) -> Dict[str, Any]:
        """
        Compares resume text against a job description, scoring match and detailing gaps.
        """
        if not self.client:
            return {
                "score": 50,
                "match_percentage": 50,
                "matching_keywords": ["Python", "FastAPI"],
                "missing_keywords": ["ChromaDB", "Gemini API"],
                "strengths": ["Strong backend experience with Python"],
                "gaps": ["No production experience with vector databases listed"],
                "recommendations": ["Highlight side projects involving ChromaDB or embedding retrieval"]
            }

        prompt = f"""Analyze the candidate's resume relative to the provided Job Description (JD). 
Perform keyword analysis, calculate alignment score (0-100), identify gaps, list matching and missing skills, and provide recommendations.

RESUME CONTENT:
{resume_text[:15000]}

JOB DESCRIPTION:
{jd_text[:10000]}
"""

        try:
            logger.info("Analyzing resume vs JD using Gemini...")
            response = self.client.models.generate_content(
                model="gemini-2.5-flash",
                contents=prompt,
                config=types.GenerateContentConfig(
                    response_mime_type="application/json",
                    response_schema=GeminiResumeAnalysis,
                ),
            )
            import json
            return json.loads(response.text)
        except Exception as e:
            logger.error(f"Resume analysis failed: {e}")
            return {
                "score": 0,
                "match_percentage": 0,
                "matching_keywords": [],
                "missing_keywords": [],
                "strengths": [],
                "gaps": [f"Analysis failed: {str(e)}"],
                "recommendations": []
            }

    def explain_project(self, project_text: str, level: str) -> str:
        """
        Explains a project descriptions at three specified conceptual levels.
        """
        if not self.client:
            return f"Project explanation for level: {level} (Mock Mode)"

        prompt_levels = {
            "eli5": "Explain this project like I'm 5 years old. Use simple analogies and zero jargon.",
            "mid_level": "Explain this project like I'm a mid-level software engineer. Focus on tech stacks, implementation design, API structures, and data flows.",
            "architect": "Provide a high-level System Architect deep-dive explanation. Outline structural diagrams (textual/mermaid), scalability considerations, bottlenecks, trade-offs, and server designs."
        }

        level_prompt = prompt_levels.get(level.lower(), prompt_levels["mid_level"])
        prompt = f"""{level_prompt}
        
PROJECT DESCRIPTION/TEXT:
{project_text}
"""

        try:
            logger.info(f"Explaining project at level {level} using Gemini...")
            response = self.client.models.generate_content(
                model="gemini-2.5-flash",
                contents=prompt,
            )
            return response.text
        except Exception as e:
            logger.error(f"Project explainer failed: {e}")
            return f"Error explaining project: {str(e)}"

    def generate_interview_question(self, context_or_resume: str, chat_history: List[Dict[str, str]]) -> str:
        """
        Acts as a technical mock interviewer, posing relevant questions or providing feedback.
        """
        if not self.client:
            return "Mock interview: Tell me about your experience with FastAPI? (Mock Mode)"

        history_str = ""
        for msg in chat_history:
            history_str += f"{'Interviewer' if msg['role'] == 'assistant' else 'Candidate'}: {msg['content']}\n"

        prompt = f"""You are a technical mock interviewer. You are conducting an interview based on the candidate's document profile or topics below.
Analyze the history of the conversation, assess the candidate's last answer (provide brief feedback if applicable), and ask the next logical technical question.
Keep the conversation engaging and professional. Do not ask multiple questions at once.

CONTEXT/PROFILE INFO:
{context_or_resume[:10000]}

CONVERSATION HISTORY:
{history_str}
"""

        try:
            logger.info("Generating mock interview question using Gemini...")
            response = self.client.models.generate_content(
                model="gemini-2.5-flash",
                contents=prompt,
            )
            return response.text
        except Exception as e:
            logger.error(f"Mock interviewer call failed: {e}")
            return f"Interviewer: Sorry, I encountered a connection glitch. Can you summarize your last point? (Error: {str(e)})"

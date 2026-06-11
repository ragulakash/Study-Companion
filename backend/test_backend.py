import os
import sys
import logging

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger("test_backend")

def run_checks():
    logger.info("Starting AI Study Companion Backend Checks...")

    # 1. Check Python environment imports
    logger.info("Step 1: Checking library imports...")
    try:
        import fastapi
        import uvicorn
        import sqlalchemy
        import psycopg2
        logger.info("  - core HTTP & DB libraries: OK")
    except ImportError as e:
        logger.warning(f"  - psycopg2/postgres import: {e} (Expected warning if fallback is SQLite)")

    try:
        from markitdown import MarkItDown
        logger.info("  - MarkItDown parser: OK")
    except ImportError as e:
        logger.error(f"  - MarkItDown parser: NOT AVAILABLE ({e})")
        sys.exit(1)

    try:
        import chromadb
        logger.info("  - ChromaDB vector store: OK")
    except ImportError as e:
        logger.error(f"  - ChromaDB: NOT AVAILABLE ({e})")
        sys.exit(1)

    try:
        from google import genai
        logger.info("  - Google GenAI SDK: OK")
    except ImportError as e:
        logger.error(f"  - google-genai: NOT AVAILABLE ({e})")
        sys.exit(1)

    # 2. Check Database initialization
    logger.info("Step 2: Testing database session fallback...")
    try:
        from backend.database import Engine, init_db, SessionLocal, Base
        from backend.models import Document
        
        # Ensure tables are created
        Base.metadata.create_all(bind=Engine)
        
        db = SessionLocal()
        # Test query
        db.query(Document).first()
        logger.info("  - DB Schema connectivity: OK")
        db.close()
    except Exception as e:
        import traceback
        logger.error(f"  - Database Check: FAILED ({e})")
        traceback.print_exc()
        sys.exit(1)

    # 3. Check ChromaDB collection
    logger.info("Step 3: Checking ChromaDB persistence...")
    try:
        from backend.vector_store import ChromaVectorStore
        store = ChromaVectorStore()
        logger.info(f"  - ChromaDB persistence: OK (collection count: {store.collection.count()})")
    except Exception as e:
        logger.error(f"  - ChromaDB Check: FAILED ({e})")
        sys.exit(1)

    # 4. Check Gemini Key
    logger.info("Step 4: Checking Gemini API Key...")
    from backend.config import GEMINI_API_KEY
    if not GEMINI_API_KEY or GEMINI_API_KEY == "your_gemini_api_key_here":
        logger.warning("  - Gemini API Key: MISSING/PLACEHOLDER (LLM functions will run in Mock mode)")
    else:
        logger.info("  - Gemini API Key: CONFIGURED (Will connect to Google AI Studio)")

    logger.info("All checks complete! Backend is ready to launch.")

if __name__ == "__main__":
    run_checks()

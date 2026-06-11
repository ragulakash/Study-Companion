import logging
import os
from markitdown import MarkItDown

logger = logging.getLogger("document_processor")

def parse_to_markdown(file_path: str) -> str:
    """
    Converts a file (PDF, DOCX, PPTX, XLSX, HTML, etc.) to Markdown using MarkItDown.
    """
    if not os.path.exists(file_path):
        raise FileNotFoundError(f"File not found: {file_path}")

    try:
        logger.info(f"Parsing file to markdown using MarkItDown: {file_path}")
        md = MarkItDown()
        result = md.convert(file_path)
        logger.info(f"Successfully converted {file_path} to markdown. Length: {len(result.text_content)} chars")
        return result.text_content
    except Exception as e:
        logger.error(f"Error parsing file {file_path}: {e}")
        # Fallback for plain text files just in case
        if file_path.endswith((".txt", ".md")):
            try:
                with open(file_path, "r", encoding="utf-8", errors="ignore") as f:
                    return f.read()
            except Exception as read_err:
                raise RuntimeError(f"Failed to read text file fallback: {read_err}") from e
        raise RuntimeError(f"MarkItDown conversion failed: {e}") from e

def chunk_markdown(content: str, chunk_size: int = 1000, overlap: int = 200) -> list[str]:
    """
    Chunks markdown text into smaller pieces for embedding and storage in ChromaDB.
    Attempts to break chunks on paragraph (newline) or word (space) boundaries.
    """
    if not content:
        return []

    chunks = []
    text_len = len(content)
    start = 0

    while start < text_len:
        # Define target end
        end = start + chunk_size
        
        # If we are near the end, take the rest
        if end >= text_len:
            chunks.append(content[start:text_len].strip())
            break

        # Try to find a clean breakpoint (newline first, space second)
        # We search within the last 30% of the chunk size to avoid very small chunks
        min_search = start + int(chunk_size * 0.7)
        
        # Try newline
        break_idx = content.rfind("\n", min_search, end)
        
        # Try space if no newline found
        if break_idx == -1:
            break_idx = content.rfind(" ", min_search, end)
            
        # If a breakpoint was found, split there
        if break_idx != -1 and break_idx > start:
            end = break_idx + 1  # include the newline/space
            
        chunk_text = content[start:end].strip()
        if chunk_text:
            chunks.append(chunk_text)
            
        # Shift start window back by overlap
        start = end - overlap
        if start < 0:
            start = 0
            
        # Prevent infinite loops if end doesn't advance
        if end <= start:
            start = end + 1

    return chunks

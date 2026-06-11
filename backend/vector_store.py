import logging
import chromadb
from chromadb.api.types import EmbeddingFunction, Documents, Embeddings
import backend.config as config
from google import genai
from typing import List, Dict, Any, Optional

logger = logging.getLogger("vector_store")

class GeminiEmbeddingFunction(EmbeddingFunction):
    """
    Custom embedding function that utilizes the Gemini API to compute text embeddings.
    Falls back to a random vector in case of configuration or connection issues to prevent app crashes.
    """
    def __init__(self, api_key: str):
        self.api_key = api_key
        if api_key and api_key != "your_gemini_api_key_here":
            self.client = genai.Client(api_key=api_key)
        else:
            self.client = None
            logger.warning("Gemini API Key is not set or placeholder. Using dummy/fallback embeddings.")

    def __call__(self, input: Documents) -> Embeddings:
        if not self.client:
            # Return dummy embeddings for offline/testing mode (768 dimensions)
            import random
            return [[random.random() for _ in range(768)] for _ in input]
        try:
            # Batch call for embeddings using text-embedding-004
            response = self.client.models.embed_content(
                model="text-embedding-004",
                contents=input
            )
            # Response contains a list of embeddings under values
            return [emb.values for emb in response.embeddings]
        except Exception as e:
            logger.error(f"Error generating embeddings from Gemini API: {e}. Using fallback.")
            import random
            return [[random.random() for _ in range(768)] for _ in input]

class ChromaVectorStore:
    def __init__(self):
        logger.info(f"Initializing ChromaDB at {config.CHROMA_PATH}")
        self.client = chromadb.PersistentClient(path=config.CHROMA_PATH)
        self.embedding_fn = GeminiEmbeddingFunction(config.GEMINI_API_KEY)
        # Create or fetch the collection
        self.collection = self.client.get_or_create_collection(
            name="study_companion_chunks",
            embedding_function=self.embedding_fn
        )

    def add_document_chunks(self, doc_id: int, filename: str, chunks: List[str]):
        """
        Adds text chunks to the ChromaDB collection with metadata links to the document.
        """
        if not chunks:
            return

        ids = [f"doc_{doc_id}_chunk_{i}" for i in range(len(chunks))]
        metadatas = [{"doc_id": doc_id, "filename": filename, "chunk_index": i} for i in range(len(chunks))]
        
        logger.info(f"Adding {len(chunks)} chunks to ChromaDB for document {doc_id} ({filename})")
        self.collection.add(
            ids=ids,
            documents=chunks,
            metadatas=metadatas
        )

    def query_similar_chunks(self, query: str, limit: int = 5, doc_id: Optional[int] = None) -> List[Dict[str, Any]]:
        """
        Queries ChromaDB for chunks similar to the query. 
        Optionally filters results to a specific document ID.
        """
        if not query:
            return []

        where_filter = {}
        if doc_id is not None:
            where_filter = {"doc_id": doc_id}

        logger.info(f"Querying ChromaDB for: '{query}' (limit={limit}, filter={where_filter})")
        
        results = self.collection.query(
            query_texts=[query],
            n_results=limit,
            where=where_filter if where_filter else None
        )

        formatted_results = []
        if results and results["documents"]:
            # ChromaDB query returns arrays of results
            docs = results["documents"][0]
            metas = results["metadatas"][0]
            distances = results["distances"][0] if "distances" in results else [0.0] * len(docs)
            ids = results["ids"][0]

            for i in range(len(docs)):
                formatted_results.append({
                    "id": ids[i],
                    "text": docs[i],
                    "metadata": metas[i],
                    "distance": distances[i]
                })

        return formatted_results

    def delete_document_chunks(self, doc_id: int):
        """
        Deletes all chunks associated with a specific document ID from ChromaDB.
        """
        logger.info(f"Deleting chunks for document {doc_id} from ChromaDB")
        self.collection.delete(
            where={"doc_id": doc_id}
        )

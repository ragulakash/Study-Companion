# AI Study Companion (NotebookLM + MarkItDown + Gemini)

The **AI Study Companion** is a document analysis and learning platform that parses unstructured binaries (PDFs, DOCX, PPTX, XLSX) into Markdown using Microsoft **MarkItDown**, stores and semantic-indexes text chunks in **ChromaDB**, and harnesses the **Gemini API** for context-aware Q&A, active study widgets, and career placement simulation.

---

## 🏗️ System Architecture & Data Flows

![System Architecture Diagram](system_architecture.png)

```mermaid
graph TD
    User([User File Upload]) -->|Multipart Form| FastAPI[FastAPI Backend]
    FastAPI -->|1. Parse File| MarkItDown[MarkItDown Parser]
    MarkItDown -->|Markdown Text| DB[(SQL Database: Postgres/SQLite)]
    MarkItDown -->|2. Sliding Chunking| Chunker[Text Chunker]
    Chunker -->|3. Embed Chunks| GeminiEmbed[Gemini API: text-embedding-004]
    GeminiEmbed -->|4. Index Vectors| ChromaDB[(ChromaDB Vector DB)]
    FastAPI -->|5. Extract Concepts| GeminiLLM[Gemini API: gemini-2.5-flash]
    GeminiLLM -->|Concept Nodes/Edges| DB
    
    UI[React Frontend] -->|Query RAG| FastAPI
    ChromaDB -->|Retrieve Chunks| FastAPI
    FastAPI -->|Context + Query| GeminiLLM
    GeminiLLM -->|Answer + Citations| UI
```

---

## 🛠️ The Tech Stack: Architectural Decisions

| Layer | Technology | Engineering Rationale |
| :--- | :--- | :--- |
| **Frontend** | React.js, Tailwind CSS | Fast rendering with virtual DOM; Tailwind utility-first styling allows custom glassmorphic aesthetics with minimal CSS bundle sizes. |
| **Backend** | FastAPI, Uvicorn | Asynchronous Python framework with native Pydantic schema validation. Extremely fast response times and auto-generated OpenAPI documentation. |
| **Vector DB** | ChromaDB | Open-source, local-first vector store. Eliminates cloud database latency during local development and requires zero external server setup. |
| **Relational DB**| PostgreSQL / SQLite | PostgreSQL handles metadata/user content relational mappings. Implemented an automatic database fallback to SQLite (`study_companion.db`) to guarantee out-of-the-box local operation. |
| **Parsing** | Microsoft MarkItDown | Specifically designed to convert complex file formats (slides, spreadsheets, pdfs) into clean Markdown, preserving structures like headings, bullet lists, and tables. |
| **AI LLM/Embed** | Gemini API (`gemini-2.5-flash` & `text-embedding-004`) | Leveraged for its fast inference speeds, high context window, and native support for strict JSON Structured Outputs (Pydantic schema definitions). |

---

## 🔄 Core Technical Pipelines

### 1. Ingestion & Indexing Pipeline
1.  **File Upload**: The user uploads a file via a multipart POST request (`/api/documents/upload`).
2.  **Markdown Extraction**: Microsoft **MarkItDown** reads the file and extracts structural Markdown content.
3.  **Metadata Storage**: The markdown string and metadata are stored in the SQL Database.
4.  **Text Chunking**: A character-based sliding window algorithm splits the markdown into chunks of `1000` characters with a `200`-character overlap, adjusting breakpoints dynamically at line breaks or spacing.
5.  **Vector Storage**: Chunks are embedded using Gemini's `text-embedding-004` model and indexed inside ChromaDB linked with metadata (`doc_id`, `filename`, `chunk_index`).
6.  **Concept Extraction**: The full document is sent to Gemini to extract 6–12 key concept nodes (definitions) and edges (inter-connectivity relations), which are stored in the SQL database for graph visualization.

### 2. Retrieval-Augmented Generation (RAG) Pipeline
1.  **User Question**: User inputs a question in the chat panel.
2.  **Vector Query**: The question is embedded and queried against the ChromaDB collection (optionally filtered by `doc_id`).
3.  **Context Assembly**: The top 5 matching text snippets are retrieved and compiled into a structured prompt context.
4.  **Inference**: Gemini reviews the prompt and generates a response containing the answer in Markdown format, alongside 3 suggested follow-up questions.
5.  **Citation Mapping**: The frontend maps the retrieved chunk sources to hoverable citations inside the message bubble, allowing users to hover over indices to inspect the original text match.

---

## 🎓 Master Your Interview: Key Technical Questions

### Q1: Why did you choose ChromaDB over cloud-native vector databases like Pinecone?
> **Answer**: Pinecone is a cloud-only service that introduces network latency and requires API credentials, which can block offline development. **ChromaDB** is a lightweight, local-first database that runs in-process. It allows us to persist embeddings directly to the local directory (`./chroma_db`), ensuring high speed, offline compatibility, and zero subscription costs for deployment audits.

### Q2: How does Microsoft's MarkItDown library differ from standard PDF parsers like PyPDF2?
> **Answer**: PyPDF2 merely extracts raw streams of text, stripping away formatting, lists, headings, and table alignments. **MarkItDown** handles multiple file types (`.docx`, `.xlsx`, `.pptx`, `.pdf`, `.html`) and converts them into **Structured Markdown**. By keeping lists and tables in markdown, Gemini can better comprehend tabular data alignments and header associations during Q&A.

### Q3: How did you implement the Knowledge Graph without introducing heavy canvas libraries that cause rendering bugs?
> **Answer**: Instead of using heavy, opinionated libraries like D3.js or react-force-graph (which often cause canvas sizing and container resizing bugs in modern flexbox layouts), I built a custom **interactive SVG force-directed visualizer** in native React. 
> Using `requestAnimationFrame`, I run a spring physics loop calculating node repulsion ($F = k/d^2$), spring edge attraction, and central gravity forces dynamically. The coordinate state maps directly to SVG `<circle>` and `<line>` elements, enabling clean Tailwind color controls, drag-and-drop support, CSS glows, and zero external rendering overhead.

### Q4: Explain the database fallback strategy you built in `database.py`.
> **Answer**: Production stacks expect PostgreSQL, but forcing recruiters to install, configure, and maintain PostgreSQL locally breaks onboarding. I wrote a database wrapper that first attempts to connect to PostgreSQL. If the authentication fails or port `5432` is closed, the system catches the exception and **automatically initializes a local SQLite database** (`study_companion.db`). This guarantees that the project functions immediately on any system.

### Q5: What was the most interesting bug you hit during development and how did you debug it?
> **Answer**: The database models initially threw a `TypeError: 'Column' object is not callable` in `models.py`. 
> Under the hood, I had defined a table column inside `ConceptEdge` named `relationship = Column(String, ...)`. Because Python evaluates the class block scope dynamically, defining a column variable named `relationship` shadowed the `relationship` function imported from `sqlalchemy.orm`. I resolved this by importing `relationship` as `orm_relationship` at the top of the file, keeping the database column name unchanged while bypassing Python's namespace collision.

---

## 🚀 Installation & Running Locally

### Prerequisites
*   Python 3.10+
*   Node.js v18+

### Setup
1.  **Configure environment variables**:
    Create a `.env` file in the root directory:
    ```env
    DATABASE_URL=postgresql://postgres:postgres@localhost:5432/study_companion
    GEMINI_API_KEY=your_gemini_api_key_here
    ```
2.  **Launch Backend**:
    ```bash
    cd backend
    python -m venv .venv
    .venv\Scripts\activate
    pip install -r requirements.txt
    pip install "markitdown[pdf]"
    python -m uvicorn backend.main:app --host 127.0.0.1 --port 8000
    ```
3.  **Launch Frontend**:
    ```bash
    cd frontend
    npm install
    npm run dev
    ```
    Access the UI at [http://localhost:5173/](http://localhost:5173/).

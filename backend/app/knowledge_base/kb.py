"""Emergency Knowledge Base with PDF/TXT/Markdown ingestion and page-level citations.

Uses sanitized filenames, size limits, section splitting, and TF-IDF cosine retrieval.
Never treats generic internet content as approved aviation procedures.
"""

import re
import uuid
from dataclasses import dataclass
from pathlib import Path
from typing import Dict, List, Optional
import numpy as np
from pypdf import PdfReader
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.metrics.pairwise import cosine_similarity

from app.core.config import settings
from app.core.models import Citation


ALLOWED_EXTENSIONS = {".pdf", ".txt", ".md"}


@dataclass
class DocumentChunk:
    chunk_id: str
    document_name: str
    aircraft_model: str
    page_number: int
    section: str
    text: str


@dataclass
class DocumentMetadata:
    document_name: str
    aircraft_model: str
    file_type: str
    page_count: int
    chunk_count: int
    source_label: str


def sanitize_filename(filename: str) -> str:
    """Strip directory traversal and unsafe characters from uploaded filenames."""
    base = Path(filename).name
    cleaned = re.sub(r"[^A-Za-z0-9._-]", "_", base)
    return cleaned or "uploaded_document.txt"


class EmergencyKnowledgeBase:
    """Local document retrieval system with page-level citations."""

    def __init__(self, seed_dir: Optional[Path] = None) -> None:
        self._chunks: List[DocumentChunk] = []
        self._documents: Dict[str, DocumentMetadata] = {}
        self._vectorizer: Optional[TfidfVectorizer] = None
        self._matrix = None

        if seed_dir is not None and seed_dir.exists():
            self.load_directory(seed_dir)

    def load_directory(self, directory: Path) -> None:
        for path in sorted(directory.iterdir()):
            if path.is_file() and path.suffix.lower() in ALLOWED_EXTENSIONS:
                try:
                    self.ingest_file(
                        path,
                        aircraft_model="Research Twin-Turboprop (Synthetic)",
                        source_label="Bundled Synthetic Research Reference",
                    )
                except Exception:
                    continue

    def ingest_bytes(
        self,
        filename: str,
        content: bytes,
        aircraft_model: str = "Research Twin-Turboprop (Synthetic)",
        source_label: str = "User Uploaded Reference",
    ) -> DocumentMetadata:
        max_bytes = settings.max_upload_mb * 1024 * 1024
        if len(content) > max_bytes:
            raise ValueError(f"File exceeds maximum allowed size of {settings.max_upload_mb} MB.")

        safe_name = sanitize_filename(filename)
        ext = Path(safe_name).suffix.lower()
        if ext not in ALLOWED_EXTENSIONS:
            raise ValueError(f"Unsupported file type '{ext}'. Allowed: PDF, TXT, MD.")

        # Content / magic-byte verification
        if ext == ".pdf":
            if not content.startswith(b"%PDF-"):
                raise ValueError("Invalid PDF file signature.")
        else:
            if b"\x00" in content[:4096]:
                raise ValueError("Binary content is not allowed in TXT/MD documents.")

        upload_dir = Path(settings.upload_dir).resolve()
        upload_dir.mkdir(parents=True, exist_ok=True)
        stored_name = f"{uuid.uuid4().hex}{ext}"
        target_path = (upload_dir / stored_name).resolve()
        if not str(target_path).startswith(str(upload_dir)):
            raise ValueError("Invalid upload path.")

        target_path.write_bytes(content)
        return self.ingest_file(
            target_path,
            aircraft_model=aircraft_model,
            source_label=source_label,
            display_name=safe_name,
        )

    def ingest_file(
        self,
        file_path: Path,
        aircraft_model: str = "Research Twin-Turboprop (Synthetic)",
        source_label: str = "Synthetic Research Reference",
        display_name: Optional[str] = None,
    ) -> DocumentMetadata:
        ext = file_path.suffix.lower()
        doc_name = display_name or file_path.name

        # Remove previous chunks for this document if re-uploaded
        self._chunks = [c for c in self._chunks if c.document_name != doc_name]

        pages: List[tuple[int, str]] = []
        if ext == ".pdf":
            reader = PdfReader(str(file_path))
            if len(reader.pages) > settings.max_pdf_pages:
                file_path.unlink(missing_ok=True)
                raise ValueError(
                    f"PDF exceeds maximum allowed page count ({settings.max_pdf_pages} pages)."
                )
            for idx, page in enumerate(reader.pages, start=1):
                extracted = page.extract_text() or ""
                if extracted.strip():
                    pages.append((idx, extracted))
        else:
            text = file_path.read_text(encoding="utf-8", errors="replace")
            # Split long text/markdown by explicit page markers or ~2000-char pages
            if "<!-- PAGE" in text:
                raw_pages = re.split(r"<!--\s*PAGE\s*\d+\s*-->", text)
                for idx, p in enumerate(raw_pages, start=1):
                    if p.strip():
                        pages.append((idx, p))
            else:
                pages.append((1, text))

        new_chunks: List[DocumentChunk] = []
        for page_num, page_text in pages:
            sections = self._split_into_sections(page_text)
            for sec_idx, (section_title, body) in enumerate(sections):
                if len(body.strip()) < 20:
                    continue
                new_chunks.append(
                    DocumentChunk(
                        chunk_id=f"{doc_name}_p{page_num}_s{sec_idx}",
                        document_name=doc_name,
                        aircraft_model=aircraft_model,
                        page_number=page_num,
                        section=section_title,
                        text=body.strip(),
                    )
                )

        self._chunks.extend(new_chunks)
        meta = DocumentMetadata(
            document_name=doc_name,
            aircraft_model=aircraft_model,
            file_type=ext.lstrip("."),
            page_count=len(pages),
            chunk_count=len(new_chunks),
            source_label=source_label,
        )
        self._documents[doc_name] = meta
        self._rebuild_index()
        return meta

    @staticmethod
    def _split_into_sections(text: str) -> List[tuple[str, str]]:
        lines = text.splitlines()
        sections: List[tuple[str, str]] = []
        current_title = "General"
        current_lines: List[str] = []

        for line in lines:
            stripped = line.strip()
            is_heading = (
                stripped.startswith("#")
                or (stripped.isupper() and 4 <= len(stripped) <= 70 and not stripped.endswith("."))
            )
            if is_heading:
                if current_lines:
                    sections.append((current_title, "\n".join(current_lines)))
                    current_lines = []
                current_title = stripped.lstrip("#").strip()
            else:
                current_lines.append(line)

        if current_lines:
            sections.append((current_title, "\n".join(current_lines)))

        return sections or [("General", text)]

    def _rebuild_index(self) -> None:
        if not self._chunks:
            self._vectorizer = None
            self._matrix = None
            return
        corpus = [f"{c.section}\n{c.text}" for c in self._chunks]
        self._vectorizer = TfidfVectorizer(stop_words="english", ngram_range=(1, 2))
        self._matrix = self._vectorizer.fit_transform(corpus)

    def search(
        self,
        query: str,
        top_k: int = 3,
        aircraft_model: Optional[str] = None,
    ) -> List[Citation]:
        if not self._chunks or self._vectorizer is None or self._matrix is None or not query.strip():
            return []

        q_vec = self._vectorizer.transform([query])
        sims = cosine_similarity(q_vec, self._matrix).flatten()

        ranked_indices = np.argsort(sims)[::-1]
        results: List[Citation] = []
        for idx in ranked_indices:
            score = float(sims[idx])
            if score <= 0.03:
                break
            chunk = self._chunks[int(idx)]
            if aircraft_model and aircraft_model != "all" and chunk.aircraft_model != aircraft_model:
                continue
            excerpt = chunk.text[:360] + ("..." if len(chunk.text) > 360 else "")
            results.append(
                Citation(
                    document_name=chunk.document_name,
                    aircraft_model=chunk.aircraft_model,
                    page_number=chunk.page_number,
                    section=chunk.section,
                    excerpt=excerpt,
                    score=round(score, 3),
                )
            )
            if len(results) >= top_k:
                break
        return results

    def list_documents(self) -> List[DocumentMetadata]:
        return list(self._documents.values())

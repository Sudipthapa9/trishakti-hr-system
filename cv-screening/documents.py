"""Extract resume text locally. No document content is saved or logged."""
import re
from io import BytesIO
from zipfile import ZipFile

from defusedxml import ElementTree
from pypdf import PdfReader


def extract_text(content: bytes) -> str:
    source = BytesIO(content)
    if content.startswith(b"%PDF-"):
        pdf = PdfReader(source)
        if pdf.is_encrypted or len(pdf.pages) > 50:
            raise ValueError("Unsupported PDF")
        parts = (page.extract_text() or "" for page in pdf.pages)
    else:
        with ZipFile(source) as doc:
            entry = doc.getinfo("word/document.xml")
            if entry.file_size > 10 * 1024 * 1024:
                raise ValueError("Document too large")
            root = ElementTree.fromstring(doc.read(entry), forbid_dtd=True)
        parts = ("".join(node.text or "" for node in para.iter() if node.tag.endswith("}t"))
                 for para in root.iter() if para.tag.endswith("}p"))
    lines = []
    size = 0
    for part in parts:
        size += len(part) + 1
        if size > 100_000:
            raise ValueError("Text exceeds screening limit")
        lines.append(part)
    text = " ".join(lines).strip()
    if not re.search(r"\w\w", text):
        raise ValueError("No readable text")
    return text

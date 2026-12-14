import unittest
from io import BytesIO
from zipfile import ZipFile
from xml.sax.saxutils import escape

from pypdf import PdfWriter
from pypdf.generic import DictionaryObject, NameObject, DecodedStreamObject

from documents import extract_text


def docx(text):
    output = BytesIO()
    with ZipFile(output, "w") as archive:
        archive.writestr("word/document.xml",
            '<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">'
            '<w:body><w:p><w:r><w:t>' + escape(text) + '</w:t></w:r></w:p></w:body></w:document>')
    return output.getvalue()


def pdf(text):
    writer = PdfWriter()
    page = writer.add_blank_page(width=600, height=800)
    font = DictionaryObject({
        NameObject("/Type"): NameObject("/Font"),
        NameObject("/Subtype"): NameObject("/Type1"),
        NameObject("/BaseFont"): NameObject("/Helvetica"),
    })
    page["/Resources"][NameObject("/Font")] = DictionaryObject({NameObject("/F1"): font})
    stream = DecodedStreamObject()
    stream.set_data(("BT /F1 12 Tf 10 750 Td (" + text + ") Tj ET").encode())
    page[NameObject("/Contents")] = stream
    output = BytesIO()
    writer.write(output)
    return output.getvalue()


class DocumentTests(unittest.TestCase):
    def test_formats(self):
        for make in (docx, pdf):
            self.assertEqual(extract_text(make("Python and SQL")), "Python and SQL")

    def test_no_readable_text(self):
        for make in (docx, pdf):
            with self.assertRaises(ValueError):
                extract_text(make(""))

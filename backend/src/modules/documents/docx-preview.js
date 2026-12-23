const yauzl = require("yauzl");

function decodeEntities(value) {
  return value.replace(/&(?:amp|lt|gt|quot|apos|#\d+|#x[\da-f]+);/gi, (entity) => {
    const named = { "&amp;": "&", "&lt;": "<", "&gt;": ">", "&quot;": '"', "&apos;": "'" };
    if (named[entity]) return named[entity];
    const hex = /^&#x([\da-f]+);$/i.exec(entity);
    const decimal = /^&#(\d+);$/.exec(entity);
    const number = hex ? Number.parseInt(hex[1], 16) : decimal ? Number(decimal[1]) : 0;
    return number > 0 && number <= 0x10ffff ? String.fromCodePoint(number) : "";
  });
}

function readDocxText(buffer) {
  return new Promise((resolve, reject) => {
    yauzl.fromBuffer(buffer, { lazyEntries: true, validateEntrySizes: true }, (error, zip) => {
      if (error) return reject(new Error("Document preview unavailable."));
      let done = false;
      function fail() {
        if (done) return;
        done = true;
        zip.close();
        reject(new Error("Document preview unavailable."));
      }
      zip.on("error", fail);
      zip.on("entry", (entry) => {
        if (entry.fileName !== "word/document.xml") return zip.readEntry();
        if (entry.uncompressedSize > 10 * 1024 * 1024) return fail();
        zip.openReadStream(entry, (streamError, stream) => {
          if (streamError) return fail();
          const chunks = [];
          stream.on("error", fail);
          stream.on("data", (chunk) => chunks.push(chunk));
          stream.on("end", () => {
            if (done) return;
            done = true;
            zip.close();
            const xml = Buffer.concat(chunks).toString("utf8");
            if (/<!DOCTYPE|<!ENTITY/i.test(xml)) return reject(new Error("Document preview unavailable."));
            const paragraphs = [...xml.matchAll(/<(?:\w+:)?p(?:\s[^>]*)?>([\s\S]*?)<\/(?:\w+:)?p>/g)]
              .map((match) => [...match[1].matchAll(/<(?:\w+:)?t(?:\s[^>]*)?>([\s\S]*?)<\/(?:\w+:)?t>/g)]
                .map((text) => decodeEntities(text[1])).join(""));
            resolve(paragraphs.join("\n").trim());
          });
        });
      });
      zip.on("end", fail);
      zip.readEntry();
    });
  });
}

module.exports = { readDocxText };

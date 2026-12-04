import JSZip from 'jszip';

const WORD_NS = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main';
const REL_NS = 'http://schemas.openxmlformats.org/package/2006/relationships';
const CT_NS = 'http://schemas.openxmlformats.org/package/2006/content-types';
const OFFICE_REL_NS = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
const WP_NS = 'http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing';

const EXT_MIME: Record<string, string> = {
  png: 'image/png',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  gif: 'image/gif',
  bmp: 'image/bmp',
  svg: 'image/svg+xml',
  emf: 'image/x-emf',
  wmf: 'image/x-wmf',
  tif: 'image/tiff',
  tiff: 'image/tiff',
  webp: 'image/webp',
};

export interface WordCompileSummary {
  fileCount: number;
  paragraphCount: number;
  tableCount: number;
  mediaCount: number;
}

function getNextRelNumber(relsDoc: Document): number {
  let maxId = 0;
  const rels = relsDoc.getElementsByTagName('Relationship');
  for (let i = 0; i < rels.length; i += 1) {
    const idAttr = rels[i].getAttribute('Id') || '';
    const m = idAttr.match(/^rId(\d+)$/i);
    if (m) {
      maxId = Math.max(maxId, parseInt(m[1], 10));
    }
  }
  return maxId + 1;
}

function getMaxDocPrId(doc: Document): number {
  let maxId = 100;
  const docPrs = doc.getElementsByTagNameNS(WP_NS, 'docPr');
  for (let i = 0; i < docPrs.length; i += 1) {
    const val = parseInt(docPrs[i].getAttribute('id') || '0', 10);
    if (!Number.isNaN(val)) maxId = Math.max(maxId, val);
  }
  return maxId;
}

function ensureContentTypeDefault(ctDoc: Document, ext: string): void {
  const cleanExt = ext.replace(/^\./, '').toLowerCase();
  const mime = EXT_MIME[cleanExt];
  if (!cleanExt || !mime) return;
  const typesRoot = ctDoc.documentElement;
  const defaults = typesRoot.getElementsByTagName('Default');
  for (let i = 0; i < defaults.length; i += 1) {
    if ((defaults[i].getAttribute('Extension') || '').toLowerCase() === cleanExt) {
      return;
    }
  }
  const el = ctDoc.createElementNS(CT_NS, 'Default');
  el.setAttribute('Extension', cleanExt);
  el.setAttribute('ContentType', mime);
  typesRoot.appendChild(el);
}

function remapNodeRelationshipsAndIds(
  rootNode: Node,
  ridMap: Map<string, string>,
  nextDocPrId: () => number
): void {
  if (rootNode.nodeType !== 1) return;
  const el = rootNode as Element;

  // Remap r:embed, r:link, r:id, and unprefixed matching relationship attrs
  for (let i = 0; i < el.attributes.length; i += 1) {
    const attr = el.attributes[i];
    if (
      attr.namespaceURI === OFFICE_REL_NS ||
      attr.name === 'r:embed' ||
      attr.name === 'r:link' ||
      attr.name === 'r:id' ||
      attr.name === 'r:pict'
    ) {
      const mapped = ridMap.get(attr.value);
      if (mapped) {
        attr.value = mapped;
      }
    }
  }

  if (el.localName === 'docPr' && el.hasAttribute('id')) {
    el.setAttribute('id', String(nextDocPrId()));
  }

  for (let i = 0; i < el.childNodes.length; i += 1) {
    remapNodeRelationshipsAndIds(el.childNodes[i], ridMap, nextDocPrId);
  }
}

function findDirectBody(doc: Document): Element | null {
  const bodies = doc.getElementsByTagNameNS(WORD_NS, 'body');
  if (bodies.length > 0) return bodies[0];
  const fallback = doc.getElementsByTagName('w:body');
  return fallback.length > 0 ? fallback[0] : null;
}

function createPageBreakParagraph(doc: Document): Element {
  const p = doc.createElementNS(WORD_NS, 'w:p');
  const r = doc.createElementNS(WORD_NS, 'w:r');
  const br = doc.createElementNS(WORD_NS, 'w:br');
  br.setAttributeNS(WORD_NS, 'w:type', 'page');
  r.appendChild(br);
  p.appendChild(r);
  return p;
}

export async function compileWordDocuments(
  files: File[],
  options: { insertPageBreak: boolean } = { insertPageBreak: true }
): Promise<{ blob: Blob; summary: WordCompileSummary }> {
  if (files.length === 0) {
    throw new Error('Select at least one .docx Word file to compile.');
  }

  const parser = new DOMParser();
  const serializer = new XMLSerializer();

  const firstBuf = await files[0].arrayBuffer();
  const baseZip = await JSZip.loadAsync(firstBuf);
  const baseDocXmlStr = await baseZip.file('word/document.xml')?.async('string');
  if (!baseDocXmlStr) {
    throw new Error(`"${files[0].name}" is not a valid Word (.docx) document.`);
  }

  const baseDoc = parser.parseFromString(baseDocXmlStr, 'application/xml');
  const baseBody = findDirectBody(baseDoc);
  if (!baseBody) {
    throw new Error(`Could not locate document body in "${files[0].name}".`);
  }

  // Locate trailing sectPr in baseBody so appended content is inserted before it
  let baseSectPr: Element | null = null;
  for (let i = baseBody.childNodes.length - 1; i >= 0; i -= 1) {
    const child = baseBody.childNodes[i];
    if (child.nodeType === 1 && (child as Element).localName === 'sectPr') {
      baseSectPr = child as Element;
      break;
    }
  }

  const baseRelsXmlStr =
    (await baseZip.file('word/_rels/document.xml.rels')?.async('string')) ||
    `<Relationships xmlns="${REL_NS}"></Relationships>`;
  const baseRelsDoc = parser.parseFromString(baseRelsXmlStr, 'application/xml');
  let nextRidNum = getNextRelNumber(baseRelsDoc);

  const baseCtXmlStr = await baseZip.file('[Content_Types].xml')?.async('string');
  const baseCtDoc = baseCtXmlStr ? parser.parseFromString(baseCtXmlStr, 'application/xml') : null;

  const baseStylesStr = await baseZip.file('word/styles.xml')?.async('string');
  const baseStylesDoc = baseStylesStr ? parser.parseFromString(baseStylesStr, 'application/xml') : null;
  const existingStyleIds = new Set<string>();
  if (baseStylesDoc) {
    const styles = baseStylesDoc.getElementsByTagNameNS(WORD_NS, 'style');
    for (let i = 0; i < styles.length; i += 1) {
      const sid = styles[i].getAttributeNS(WORD_NS, 'styleId') || styles[i].getAttribute('w:styleId');
      if (sid) existingStyleIds.add(sid);
    }
  }

  let docPrCounter = getMaxDocPrId(baseDoc) + 1;
  const allocDocPrId = () => docPrCounter++;

  let mediaAdded = 0;

  for (let fileIdx = 1; fileIdx < files.length; fileIdx += 1) {
    const srcFile = files[fileIdx];
    const srcBuf = await srcFile.arrayBuffer();
    const srcZip = await JSZip.loadAsync(srcBuf);
    const srcDocXmlStr = await srcZip.file('word/document.xml')?.async('string');
    if (!srcDocXmlStr) {
      throw new Error(`"${srcFile.name}" is not a valid Word (.docx) document.`);
    }

    const srcDoc = parser.parseFromString(srcDocXmlStr, 'application/xml');
    const srcBody = findDirectBody(srcDoc);
    if (!srcBody) {
      throw new Error(`Could not locate document body in "${srcFile.name}".`);
    }

    // Build relationship remap for images and external links
    const ridMap = new Map<string, string>();
    const srcRelsStr = await srcZip.file('word/_rels/document.xml.rels')?.async('string');
    if (srcRelsStr) {
      const srcRelsDoc = parser.parseFromString(srcRelsStr, 'application/xml');
      const srcRels = srcRelsDoc.getElementsByTagName('Relationship');
      for (let i = 0; i < srcRels.length; i += 1) {
        const rel = srcRels[i];
        const oldId = rel.getAttribute('Id') || '';
        const type = rel.getAttribute('Type') || '';
        const target = rel.getAttribute('Target') || '';
        const targetMode = rel.getAttribute('TargetMode') || '';

        if (!oldId) continue;

        if (targetMode.toLowerCase() === 'external') {
          const newId = `rId${nextRidNum++}`;
          ridMap.set(oldId, newId);
          const newRel = baseRelsDoc.createElementNS(REL_NS, 'Relationship');
          newRel.setAttribute('Id', newId);
          newRel.setAttribute('Type', type);
          newRel.setAttribute('Target', target);
          newRel.setAttribute('TargetMode', 'External');
          baseRelsDoc.documentElement.appendChild(newRel);
        } else if (type.endsWith('/image') || target.startsWith('media/') || target.startsWith('/word/media/')) {
          const normTarget = target.replace(/^\/?word\//, '').replace(/^\//, '');
          const srcMediaFile = srcZip.file(`word/${normTarget}`);
          if (srcMediaFile) {
            const mediaBytes = await srcMediaFile.async('uint8array');
            const origName = normTarget.split('/').pop() || `img_${i}.png`;
            const newMediaRelPath = `media/compiled_${fileIdx}_${i}_${origName}`;
            baseZip.file(`word/${newMediaRelPath}`, mediaBytes);
            mediaAdded += 1;

            if (baseCtDoc) {
              const ext = origName.split('.').pop() || '';
              ensureContentTypeDefault(baseCtDoc, ext);
            }

            const newId = `rId${nextRidNum++}`;
            ridMap.set(oldId, newId);
            const newRel = baseRelsDoc.createElementNS(REL_NS, 'Relationship');
            newRel.setAttribute('Id', newId);
            newRel.setAttribute('Type', type);
            newRel.setAttribute('Target', newMediaRelPath);
            baseRelsDoc.documentElement.appendChild(newRel);
          }
        }
      }
    }

    // Merge missing styles from subsequent doc
    if (baseStylesDoc) {
      const srcStylesStr = await srcZip.file('word/styles.xml')?.async('string');
      if (srcStylesStr) {
        const srcStylesDoc = parser.parseFromString(srcStylesStr, 'application/xml');
        const srcStyles = srcStylesDoc.getElementsByTagNameNS(WORD_NS, 'style');
        for (let i = 0; i < srcStyles.length; i += 1) {
          const st = srcStyles[i];
          const sid = st.getAttributeNS(WORD_NS, 'styleId') || st.getAttribute('w:styleId');
          if (sid && !existingStyleIds.has(sid)) {
            existingStyleIds.add(sid);
            baseStylesDoc.documentElement.appendChild(baseStylesDoc.importNode(st, true));
          }
        }
      }
    }

    // Optional page break before next file
    if (options.insertPageBreak) {
      const brP = createPageBreakParagraph(baseDoc);
      if (baseSectPr) {
        baseBody.insertBefore(brP, baseSectPr);
      } else {
        baseBody.appendChild(brP);
      }
    }

    // Import all body children except sectPr
    for (let i = 0; i < srcBody.childNodes.length; i += 1) {
      const child = srcBody.childNodes[i];
      if (child.nodeType === 1 && (child as Element).localName === 'sectPr') {
        continue;
      }
      const imported = baseDoc.importNode(child, true);
      remapNodeRelationshipsAndIds(imported, ridMap, allocDocPrId);
      if (baseSectPr) {
        baseBody.insertBefore(imported, baseSectPr);
      } else {
        baseBody.appendChild(imported);
      }
    }
  }

  baseZip.file('word/document.xml', serializer.serializeToString(baseDoc));
  baseZip.file('word/_rels/document.xml.rels', serializer.serializeToString(baseRelsDoc));
  if (baseCtDoc) {
    baseZip.file('[Content_Types].xml', serializer.serializeToString(baseCtDoc));
  }
  if (baseStylesDoc) {
    baseZip.file('word/styles.xml', serializer.serializeToString(baseStylesDoc));
  }

  const blob = await baseZip.generateAsync({
    type: 'blob',
    mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  });

  const paragraphCount = baseDoc.getElementsByTagNameNS(WORD_NS, 'p').length;
  const tableCount = baseDoc.getElementsByTagNameNS(WORD_NS, 'tbl').length;
  const baseMediaCount = Object.keys(baseZip.files).filter((k) =>
    k.startsWith('word/media/')
  ).length;

  return {
    blob,
    summary: {
      fileCount: files.length,
      paragraphCount,
      tableCount,
      mediaCount: Math.max(baseMediaCount, mediaAdded),
    },
  };
}

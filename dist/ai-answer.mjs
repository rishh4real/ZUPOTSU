const citation = /[【〖][^【】〖〗\r\n]{1,120}†[^【】〖〗\r\n]{0,120}[】〗]/gu;
const sourceHeading = /^[ \t]*(?:#{1,6}[ \t]*)?(?:\*{1,2}|_{1,2})?(?:sources?(?:[ \t]+(?:used|and references))?|references|citations)(?:\*{1,2}|_{1,2})?[ \t]*:?[ \t]*(?:\*{1,2}|_{1,2})?[ \t]*(?=\r?$|\[|https?:)/im;

export function cleanAnswer(value) {
  const answer = String(value ?? '');
  const sourceStart = answer.search(sourceHeading);
  return (sourceStart < 0 ? answer : answer.slice(0, sourceStart))
    .replace(citation, '')
    .replace(/[ \t]+(?=[.,;:!?]|$)/gm, '')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

export function parseCompletion(value) {
  const content = String(value ?? '');
  const handoff = content.match(/<followups>\s*([\s\S]*?)\s*<\/followups>/i);
  const followUps = (handoff?.[1] || '').split(/\r?\n/)
    .map(item => cleanAnswer(item.replace(/^\s*[-•\d.)]+\s*/, '')))
    .filter(Boolean)
    .slice(0, 3);
  return { answer: cleanAnswer(content.replace(/<followups>[\s\S]*?<\/followups>/i, '')), followUps };
}

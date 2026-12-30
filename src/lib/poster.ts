// Titles break after the first word on a phone's poster, sized so the longer line fills it (--len).
export const titleLines = (title: string) => {
  const cut = title.search(/ |\.(?=me$)/);
  if (cut < 0) return [title];
  const at = title[cut] === ' ' ? cut + 1 : cut; // the space stays behind, so a wrapped line isn't indented
  return [title.slice(0, at), title.slice(at)];
};
export const longest = (title: string) => Math.max(...titleLines(title).map((l) => l.trim().length));

// This model only accepts the ordered, distinct literals of Lark #190.
// The two Python parsers provide independent readings of each selection.
const letters = "ABCDEFGHIJKL";
export const widths = Array.from(letters, (_, i) => String(i + 1));

export function optionalFields(width: number) {
  if (!Number.isInteger(width) || width < 1 || width > letters.length) {
    throw new RangeError("Choose between one and twelve fields");
  }
  const alphabet = letters.slice(0, width);
  const inputs = 2 ** width;
  const before = inputs + width;

  // Include one named rule per letter. Every join has three nonempty
  // choices, and only the outermost join has the empty choice.
  const after = width < 9 ? before : width + 3 * (width - 1) + 1;

  function word(mask: number) {
    if (!Number.isInteger(mask) || mask < 0 || mask >= inputs) {
      throw new RangeError("Selection exceeds the grammar");
    }
    return [...alphabet].filter((_, i) => mask & (1 << i)).join("");
  }

  // Offsets refer to the input. Skipping a field never consumes a character.
  function read(text: string) {
    let offset = 0;
    const positions = Array.from(alphabet, (letter) => {
      if (text[offset] !== letter) return null;
      const start = offset++;
      return { name: letter.toLowerCase(), start, end: offset };
    });
    return offset === text.length ? positions : null;
  }

  return { alphabet, inputs, before, after, word, read };
}

// Two markdownlint rules for skills, agents and rules, where a slip changes what Claude does.

const isTableRow = (line) => /^\s*\|.*\|\s*$/.test(line);

// A step number that repeats or skips one. A list may go on with the number after the list before it
// (steps split by headings), start again at 0 or 1, or number every item 1.
const stepNumbers = {
  names: ["step-numbers"],
  description: "Step numbers go up by one",
  tags: ["ol"],
  parser: "markdownit",
  function: (params, onError) => {
    const lists = []; // the open lists, outermost first: { ordered, last }
    let lastTop; // the last number of the ordered list before this one at the top level
    for (const token of params.parsers.markdownit.tokens) {
      if (token.type === "ordered_list_open" || token.type === "bullet_list_open") {
        lists.push({ ordered: token.type === "ordered_list_open", last: undefined, top: lists.length === 0 });
      } else if (token.type === "ordered_list_close" || token.type === "bullet_list_close") {
        const list = lists.pop();
        if (list.ordered && list.top) lastTop = list.last;
      } else if (token.type === "list_item_open" && lists.at(-1).ordered) {
        const list = lists.at(-1);
        const number = Number(token.info);
        const before = list.last ?? (list.top ? lastTop : undefined);
        const starts = list.last === undefined && (number <= 1 || before === undefined);
        const allOnes = number === 1 && list.last === 1;
        if (!starts && !allOnes && number !== before + 1) {
          onError({ lineNumber: token.map[0] + 1, detail: `${number} comes after ${before}` });
        }
        list.last = number;
      }
    }
  },
};

// A table row that a blank line or a missing header cut off from its table: it is read as plain text.
const strayTableRow = {
  names: ["stray-table-row"],
  description: "A table row belongs to a table",
  tags: ["table"],
  parser: "markdownit",
  function: (params, onError) => {
    for (const [i, token] of params.parsers.markdownit.tokens.entries()) {
      if (token.type !== "inline" || params.parsers.markdownit.tokens[i - 1].type !== "paragraph_open") continue;
      const [first] = token.content.split("\n");
      if (isTableRow(first)) {
        onError({ lineNumber: token.map[0] + 1, detail: "no header above it; remove the blank line or add the header" });
      }
    }
  },
};

export default [stepNumbers, strayTableRow];

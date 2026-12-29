# Prints the instructions of a skill or agent file that the edit touched and that are over $limit
# characters, one per line, and the file itself when it is over $fileLimit and the edit made it longer.
# Input: the hook's JSON. $text: the file.
# An instruction is one list item, paragraph or table cell, with its wrapped lines.

def item_start: test("^\\s*([-*+]|[0-9]+[.)])\\s");
def visible: gsub("\\]\\([^)]*\\)"; "]");

[.tool_response | objects | .structuredPatch[]?.lines[]?] as $patch
| ($patch | map(select(startswith("+")) | .[1:])) as $added
| ($patch | map(select(startswith("-")) | .[1:])) as $removed
# A new file comes without a patch: all of it is new.
| ($patch | length == 0) as $new
| (reduce $added[] as $line ({}; .[$line] = true)) as $isAdded

| (reduce ($text | split("\n") | to_entries[]) as {key: $i, value: $line} (
    {items: [], open: false, fence: false, front: false};
    if $i == 0 and $line == "---" then .front = true
    elif .front then .front = ($line != "---")
    elif ($line | test("^\\s*(```|~~~)")) then .fence = (.fence | not) | .open = false
    elif .fence then .
    elif ($line | test("^\\s*$|^#")) then .open = false
    elif ($line | test("^\\s*\\|")) then
      .open = false
      | .items += [$line | split("|")[] | {n: ($i + 1), text: ., touched: ($new or $isAdded[$line] == true)}]
    elif .open and ($line | item_start | not) then
      .items[-1].text += " " + ($line | ltrimstr(" "))
      | .items[-1].touched = (.items[-1].touched or $isAdded[$line] == true)
    else
      .open = true
      | .items += [{n: ($i + 1), text: $line, touched: ($new or $isAdded[$line] == true)}]
    end
  ) | .items[] | select(.touched) | . + {length: (.text | visible | length)} | select(.length > $limit)
    | "- line \(.n): \(.length) characters; the limit for one instruction is \($limit)."),

  (select(($text | length) > $fileLimit and ($new or ($added | join("\n") | length) > ($removed | join("\n") | length)))
    | "- the file: \($text | length) characters; the limit is \($fileLimit).")

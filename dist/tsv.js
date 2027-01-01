/** Prefer CSV if the first line contains both separators outside quotes. */
export function detectTabFields(line) {
    if (!line.includes("\t"))
        return;
    const { fields, hasComma } = parseTabs(line.replace(/^\uFEFF/, ""));
    if (fields.length > 1 && !hasComma)
        return fields;
}
export function splitTabLine(line) {
    return line.includes('"') ? parseTabs(line).fields : line.split("\t");
}
function parseTabs(line) {
    const fields = [];
    let value = "";
    let quoted = false;
    let hasComma = false;
    for (let i = 0; i < line.length; i++) {
        const char = line[i];
        if (char === '"' && quoted && line[i + 1] === '"') {
            value += '"';
            i++;
        }
        else if (char === '"' && (quoted || i === 0 || line[i - 1] === "\t")) {
            quoted = !quoted;
        }
        else if (char === "\t" && !quoted) {
            fields.push(value);
            value = "";
        }
        else {
            if (char === "," && !quoted)
                hasComma = true;
            value += char;
        }
    }
    fields.push(value);
    return { fields, hasComma };
}
//# sourceMappingURL=tsv.js.map
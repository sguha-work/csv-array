import { deepStrictEqual } from "node:assert";
import { mkdtemp, rm, truncate, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { parseCSV } from "./dist/csv-array.js";

async function fixture(t, text, large = false) {
  const dir = await mkdtemp(join(tmpdir(), "csv-array-"));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const file = join(dir, "data.csv");
  await writeFile(file, text);
  // A sparse file exercises the worker without generating 10 MB of data.
  if (large) await truncate(file, 10 * 1024 * 1024 + 1);
  return file;
}

test("reads tab-separated headings and CRLF rows", async (t) => {
  const file = await fixture(t, "Time\tPosX\tPosY\tPosZ\r\n2017/Oct/11/13:39:55\tany\tany\tany\r\n");
  deepStrictEqual(await parseCSV(file), [
    { Time: "2017/Oct/11/13:39:55", PosX: "any", PosY: "any", PosZ: "any" },
  ]);
});

test("skips a UTF-8 BOM before the first quoted TSV heading", async (t) => {
  const file = await fixture(t, '\uFEFF"Time, UTC"\tPosX\n12\t1');
  deepStrictEqual(await parseCSV(file), [{ "Time, UTC": "12", PosX: "1" }]);
});

test("skips a UTF-8 BOM only on the first TSV line without headings", async (t) => {
  const file = await fixture(t, "\uFEFFTime\tPosX\n\uFEFF12\t1");
  deepStrictEqual(await parseCSV(file, undefined, false), [["Time", "PosX"], ["\uFEFF12", "1"]]);
});

test("keeps empty cells, commas and quoted tabs without headings", async (t) => {
  const file = await fixture(t, '"a,b"\t\t"c\td"\n\t1,2\t\n');
  const rows = await new Promise((resolve) => parseCSV(file, resolve, false));
  deepStrictEqual(rows, [["a,b", "", "c\td"], ["", "1,2", ""]]);
});

test("uses the same separator for the whole file", async (t) => {
  const file = await fixture(t, 'id\tname\n1\t"Sam ""SJ"" Jones"\n2\tLee, Pat\n');
  deepStrictEqual(await parseCSV(file), [
    { id: "1", name: 'Sam "SJ" Jones' },
    { id: "2", name: "Lee, Pat" },
  ]);
});

test("leaves literal tabs in comma-separated files alone", async (t) => {
  const file = await fixture(t, "first\tname,id\nAlex\tJones,5\n");
  deepStrictEqual(await parseCSV(file), [{ "first\tname": "Alex\tJones", id: "5" }]);
});

test("keeps a literal quote in the middle of an unquoted field", async (t) => {
  const file = await fixture(t, 'size (")\titem\n12"\truler\n');
  deepStrictEqual(await parseCSV(file), [{ 'size (")': '12"', item: "ruler" }]);
});

test("ignores a quoted tab when detecting a single column", async (t) => {
  const file = await fixture(t, '"one\tcolumn"\nvalue\n');
  deepStrictEqual(await parseCSV(file), [{ '"one\tcolumn"': "value" }]);
});

test("paginates tab-separated files in the worker with and without headings", async (t) => {
  const file = await fixture(t, "id\tname\n1\tJo\n2\tLee, Pat\n", true);
  const page = { start: 1, count: 1 };
  deepStrictEqual(await parseCSV(file, undefined, true, page), [{ id: "2", name: "Lee, Pat" }]);
  deepStrictEqual(await parseCSV(file, undefined, false, page), [["1", "Jo"]]);
});

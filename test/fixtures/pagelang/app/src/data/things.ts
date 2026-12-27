// The fixture app's data: rows that try what data may try.
export const ROWS = [
  { id: "a", name: "Plain", url: "/things/a", mag: 5.25, when: "2026-11-07T20:40:00Z", n: 1536, status: "live" },
  { id: "b", name: "<img src=x onerror=\"window.__ran = 'html'\">", url: "javascript:window.__ran='link'", mag: 7, when: "2026-11-08", n: 12, status: "down" },
  { id: "c", name: "[a link](javascript:window.__ran='md') and **bold**", url: "https://example.org/c", mag: 3.5, when: "not a date", n: 2500000, status: "unknown" },
];
export const NOTE = { text: "<script>window.__ran = 'script'</script><b onclick=\"window.__ran = 'click'\">raw HTML</b> in *data*", nested: { deep: [1, 2, 3] } };
// ten places, for a table with no page state under a filter
export const PLACES = ["Alder Creek", "Bear Creek", "Cedar Falls", "Dry Gulch", "Elk River", "Fox Hollow", "Gray Rock", "Hat Creek", "Iron Hill", "Juniper Flat"].map((name, i) => ({ id: `p${i}`, name }));
// a list whose rows are not all rows: nothing, a word, a number, a row with no fields, and one good row
export const ODD = [null, "a word", 7, {}, { id: "ok", label: "A good row", n: 3, value: 3 }, undefined, { id: "half" }];
// a URL for prose, and addresses that only look as if they were in this site (a browser reads "/\\host" as "//host")
export const ABOUT = {
  url: "https://example.org/data/a_b-c?x=1&y=*2*#frag", name: "Alder Creek",
  pictures: "![one](/\\\\outside.example.invalid/one.png) ![two](/\\outside.example.invalid/two.png) ![three](/\t/outside.example.invalid/three.png) [a link](/\\outside.example.invalid/page) ![here](/logo.svg)",
  mark: "/\\outside.example.invalid/mark.png",
};

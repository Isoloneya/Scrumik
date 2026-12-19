export type Estimate = {
  id: string;
  title: string;
  ticket_url: string | null;
  final_estimate: string;
  finalized_at: string;
};

function cell(text: string) {
  // Keep spreadsheet applications from interpreting user input as formulas.
  const safe = /^[\s\u0000-\u001f]*[=+@\-＝＋＠－]|^[\r\n\t]/u.test(text)
    ? "'" + text
    : text;
  return '"' + safe.replaceAll('"', '""') + '"';
}
export function historyCsv(entries: Estimate[]) {
  const rows = [
    ["Задача", "Тікет", "Оцінка", "Дата (UTC)"],
    ...entries.map((e) => [
      e.title,
      e.ticket_url ?? "",
      e.final_estimate,
      new Date(e.finalized_at).toISOString(),
    ]),
  ];
  return (
    "\uFEFF" + rows.map((row) => row.map(cell).join(",")).join("\r\n") + "\r\n"
  );
}

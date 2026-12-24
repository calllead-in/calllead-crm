// Excel 2003 XML workbook (.xls), used by the browser download and the emailed report.
function escapeXml(val) {
  const str = val === null || val === undefined ? "" : String(val);
  return str
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

function sanitizeSheetName(name, fallback = "Sheet") {
  const cleaned = String(name || fallback)
    .replace(/[\\/?*[\]:]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 31);
  return cleaned || fallback;
}

export function buildWorkbookXml(sheets = []) {
  const worksheetXml = sheets
    .map((sheet) => {
      const safeName = escapeXml(sanitizeSheetName(sheet.name, "Report"));
      const allRows = [sheet.headers || [], ...(sheet.rows || [])];
      const rowsXml = allRows
        .map((row, rIdx) => {
          const isHeader = rIdx === 0;
          const cellsXml = (row || [])
            .map((cell) => {
              const raw = cell === null || cell === undefined ? "" : String(cell);
              const isNum =
                !isHeader &&
                raw.trim() !== "" &&
                !/^[0-9]{1,2}\/[0-9]{1,2}\/[0-9]{2,4}/.test(raw.trim()) &&
                !/^[+-]?0[0-9]+/.test(raw.trim()) &&
                Number.isFinite(Number(raw)) &&
                String(Number(raw)) === raw.trim();
              const cellType = isNum ? "Number" : "String";
              const styleAttr = isHeader ? ' ss:StyleID="HeaderStyle"' : "";
              return `<Cell${styleAttr}><Data ss:Type="${cellType}">${escapeXml(raw)}</Data></Cell>`;
            })
            .join("");
          return `<Row>${cellsXml}</Row>`;
        })
        .join("");

      return `<Worksheet ss:Name="${safeName}"><Table>${rowsXml}</Table></Worksheet>`;
    })
    .join("");

  const workbookXml = `<?xml version="1.0"?>
<?mso-application progid="Excel.Sheet"?>
<Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet"
 xmlns:o="urn:schemas-microsoft-com:office:office"
 xmlns:x="urn:schemas-microsoft-com:office:excel"
 xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet"
 xmlns:html="http://www.w3.org/TR/REC-html40">
  <Styles>
    <Style ss:ID="Default" ss:Name="Normal">
      <Alignment ss:Vertical="Center"/>
      <Font ss:FontName="Calibri" ss:Size="11"/>
    </Style>
    <Style ss:ID="HeaderStyle">
      <Alignment ss:Vertical="Center"/>
      <Font ss:FontName="Calibri" ss:Size="11" ss:Bold="1" ss:Color="#0F172A"/>
      <Interior ss:Color="#E2E8F0" ss:Pattern="Solid"/>
    </Style>
  </Styles>
  ${worksheetXml}
</Workbook>`;

  return workbookXml;
}

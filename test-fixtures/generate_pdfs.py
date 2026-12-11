from pathlib import Path
from reportlab.lib import colors
from reportlab.lib.pagesizes import letter
from reportlab.platypus import SimpleDocTemplate, Paragraph, Spacer, Table, TableStyle, PageBreak
from reportlab.lib.styles import getSampleStyleSheet

out = Path(__file__).parent
styles = getSampleStyleSheet()

long_doc = SimpleDocTemplate(str(out / "long-40-pages.pdf"), pagesize=letter)
story = []
for i in range(1, 41):
    story.append(Paragraph(f"Section {i}: This is page {i}. The release code is ALPHA-{i:03d}.", styles["Normal"]))
    if i < 40:
        story.append(PageBreak())
long_doc.build(story)

table_doc = SimpleDocTemplate(str(out / "table-heavy.pdf"), pagesize=letter)
story = [Paragraph("Quarterly access review", styles["Title"])]
data = [["User", "Role", "Region", "Status"]]
for r in range(1, 101):
    role = "Admin" if r % 3 == 0 else "Viewer"
    region = "North" if r % 2 == 0 else "South"
    status = "Approved" if r % 4 else "Revoked"
    data.append([f"User {r}", role, region, status])
table = Table(data, repeatRows=1)
table.setStyle(TableStyle([
    ("GRID", (0, 0), (-1, -1), 0.25, colors.grey),
    ("BACKGROUND", (0, 0), (-1, 0), colors.lightblue),
]))
story.append(table)
table_doc.build(story)
print(out / "long-40-pages.pdf")
print(out / "table-heavy.pdf")

from pathlib import Path
import csv, re, html
from reportlab.platypus import SimpleDocTemplate, Paragraph, Spacer, PageBreak, Table, TableStyle
from reportlab.lib.styles import getSampleStyleSheet
from reportlab.lib import colors
from reportlab.lib.pagesizes import letter
from openpyxl import Workbook, load_workbook
from openpyxl.styles import Font, PatternFill, Alignment
from openpyxl.utils import get_column_letter
from xml.sax.saxutils import escape
root=Path(__file__).resolve().parent.parent
rows=list(csv.reader((root/'2027-training-calendar.csv').open(encoding='utf-8',newline='')))
assert len(rows)==53 and [int(r[0]) for r in rows[1:]]==list(range(1,53))
wb=Workbook(); ws=wb.active; ws.title='2027 Calendar'
for row in rows: ws.append(row)
for cell in ws[1]: cell.font=Font(bold=True,color='FFFFFF'); cell.fill=PatternFill('solid',fgColor='203B54')
for i,width in enumerate([8,15,36,70,65,17,25,16,16,18,45],1): ws.column_dimensions[get_column_letter(i)].width=width
for row in ws.iter_rows(min_row=2):
    row[0].value=int(row[0].value); row[7].value=float(row[7].value)
    row[4].hyperlink=row[4].value; row[4].style='Hyperlink'
    for cell in row: cell.alignment=Alignment(vertical='top',wrap_text=True)
    ws.row_dimensions[row[0].row].height=48
ws.freeze_panes='C2'; ws.auto_filter.ref=ws.dimensions
ws.print_title_rows='1:1'; ws.sheet_properties.pageSetUpPr.fitToPage=True
ws.page_setup.orientation='landscape'; ws.page_setup.paperSize=ws.PAPERSIZE_A3
ws.page_setup.fitToWidth=1; ws.page_setup.fitToHeight=0
ws.print_options.horizontalCentered=True
notes=wb.create_sheet('Read me'); notes.append(['Free planning aid; qualified local review required. Not accredited CE or proof of compliance.']); notes.append(['Optional department trial','https://responderroadmap.com/register?source=starter-kit-2027&utm_source=fireopssim&utm_medium=referral&utm_campaign=starter_kit_2027']); notes.column_dimensions['A'].width=100; notes.column_dimensions['B'].width=65
wb.save(root/'2027-training-calendar.xlsx')
assert load_workbook(root/'2027-training-calendar.xlsx').worksheets[0].max_row==53
styles=getSampleStyleSheet()
def p(s,style='BodyText'): return Paragraph(escape(s),styles[style])
def clean(s): return html.unescape(re.sub('<[^>]+>','',s)).replace('□','[ ]').replace('—','-').replace('·','-')
def footer(c,d):
    c.setFont('Helvetica',8); c.drawString(36,24,'FireOpsSim | 2027 training planning aid'); c.drawRightString(576,24,str(d.page))
def pdf(name,story):
    SimpleDocTemplate(str(root/name),pagesize=letter,rightMargin=36,leftMargin=36,topMargin=36,bottomMargin=40).build(story,onFirstPage=footer,onLaterPages=footer)
    assert (root/name).read_bytes().startswith(b'%PDF')
notice='Free planning aid. Qualified instructor and medical direction review required where applicable. Not accredited CE, certification or proof of compliance.'
cta='Optional department trial: https://responderroadmap.com/register?source=starter-kit-2027&utm_source=fireopssim&utm_medium=referral&utm_campaign=starter_kit_2027'
story=[p('2027 Fire & EMS Training Calendar','Title'),p(notice),p(cta)]
for i in range(0,52,13):
    if i: story.append(PageBreak())
    story.append(p('Weeks %d–%d'%(i+1,i+13),'Heading2'))
    data=[[p('Week / date'),p('Topic'),p('Evaluation objective')]]
    for r in rows[i+1:i+14]: data.append([p(r[0]+' / '+r[1]),p(r[2]),p(r[3])])
    t=Table(data,colWidths=[85,155,300],repeatRows=1); t.setStyle(TableStyle([('BACKGROUND',(0,0),(-1,0),colors.HexColor('#dce6ef')),('GRID',(0,0),(-1,-1),.35,colors.grey),('VALIGN',(0,0),(-1,-1),'TOP')])); story.append(t)
pdf('2027-training-calendar.pdf',story)
source=(root/'2027-instructor-workbook.html').read_text()
articles=re.findall(r'<article(?:\s[^>]*)?>(.*?)</article>',source,re.S); assert len(articles)==52
story=[p('2027 Fire & EMS Instructor Workbook','Title'),p(notice),p(cta)]
intro=source.split('<h2>Implementation guide</h2>',1)[1].split('<h2>Blank session documentation</h2>',1)[0]
story.append(p('Implementation guide','Heading2'))
for s in re.findall(r'<li>(.*?)</li>',intro,re.S): story.append(p(clean(s)))
story.append(PageBreak())
story.append(p('Blank session documentation','Heading2'))
blank=source.split('<h2>Blank session documentation</h2>',1)[1].split('<h2>Completed example (fictional)</h2>',1)[0]
paragraphs=re.findall(r'<p>(.*?)</p>',blank,re.S)
for s in paragraphs[:-1]: story.append(p(clean(s)))
roster=Table([[p(x) for x in ['Member','Attendance','Observed result','Remediation / due date']]]+[['','','',''] for _ in range(8)],colWidths=[135,90,135,168],rowHeights=[30]+[32]*8)
roster.setStyle(TableStyle([('GRID',(0,0),(-1,-1),.5,colors.grey),('VALIGN',(0,0),(-1,-1),'TOP')]))
story.extend([roster,Spacer(1,12),p(clean(paragraphs[-1]))])
story.append(PageBreak())
story.append(p('Completed example (fictional)','Heading2'))
example=source.split('<h2>Completed example (fictional)</h2>',1)[1].split('<h2>Individual skills evaluation checklist</h2>',1)[0]
for s in re.findall(r'<p>(.*?)</p>',example,re.S): story.append(p(clean(s)))
story.append(p('Individual skills evaluation checklist','Heading2'))
check=source.split('<h2>Individual skills evaluation checklist</h2>',1)[1].split('<h2>52 weekly session planning sheets</h2>',1)[0]
checkparas=re.findall(r'<p>(.*?)</p>',check,re.S)
story.append(p(clean(checkparas[0])))
criteria=[clean(x) for x in re.findall(r'<tr><td>(.*?)</td>',check,re.S)]
assert len(criteria)==5
ct=Table([[p('Observable item'),p('Result'),p('Evidence or notes')]]+[[p(x),'',''] for x in criteria],colWidths=[240,110,178],rowHeights=[28]+[48]*5)
ct.setStyle(TableStyle([('GRID',(0,0),(-1,-1),.5,colors.grey),('VALIGN',(0,0),(-1,-1),'TOP')]))
story.extend([ct,Spacer(1,12),p(clean(checkparas[-1]))])
for a in articles:
    story.append(PageBreak())
    story.append(p(clean(re.search(r'<h3>(.*?)</h3>',a,re.S).group(1)),'Heading2'))
    for s in re.findall(r'<p>(.*?)</p>',a,re.S):
        story.append(p(clean(s)))
        for url in re.findall(r'href="(https?://[^"]+)"',s): story.append(Paragraph('<link href="'+escape(url)+'" color="blue">'+escape(url)+'</link>',styles['BodyText']))
pdf('2027-instructor-workbook.pdf',story)
story=[p('2027 Skills Evaluation & Session Record','Title'),p(notice),p('Department: __________________ Date: __________ Week: ______'),p('Member: __________________ Evaluator: __________________'),p('Topic / local SOP: __________________________________________'),p('Start / end: __________________ Actual hours: __________')]
data=[[p('Observable criterion'),p('Meets / Needs practice / N/A'),p('Evidence / notes')]]+[[p(x),'',''] for x in ['Safety and stop criteria','Equipment readiness','Weekly objective','Communication / accountability','Reassessment / correction']]+[['','',''] for _ in range(3)]
t=Table(data,colWidths=[180,140,220],rowHeights=[36]+[48]*8); t.setStyle(TableStyle([('GRID',(0,0),(-1,-1),.5,colors.grey),('VALIGN',(0,0),(-1,-1),'TOP')]));story.extend([t,Spacer(1,12),p('Remediation / due date: __________________________________'),p('Evaluator signature: __________________ Date: __________'),p('Official record reference: __________________'),p(cta)])
pdf('2027-skills-evaluation.pdf',story)
print('Generated and validated four Starter Kit downloads')

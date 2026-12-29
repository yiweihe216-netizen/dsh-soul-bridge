"""Local companion for an explicitly selected DSH project. No AgentVerse."""
import argparse,datetime,hashlib,io,json,os,re,sys,time,zipfile,urllib.request,subprocess
from pathlib import Path

def digest(data): return hashlib.sha256(data).hexdigest()
def safe(b):
    return not re.search(rb'(?i)private key|(?:password|secret|api[_ -]?key|token)["\x27]?\s*[:=]|bearer\s+|sk-[\w-]{12,}|!\[|<(?:script|img|iframe)',b) and '密码'.encode() not in b
def folder(p):
    if p.resolve()!=p.absolute(): raise ValueError('linked folder')
    p.mkdir(exist_ok=True)
    if not p.is_dir() or p.is_symlink():raise ValueError('directory')
    return p
def load(p,limit=262144):
    if not p.is_file() or p.is_symlink() or p.resolve()!=p.absolute() or p.stat().st_nlink!=1 or p.stat().st_size>limit:raise ValueError('file limit/link')
    return p.read_bytes()
def put(p,data):
    if not safe(data) or len(data)>262144:raise ValueError('sensitive/embedded media/too large')
    try:
        with p.open('xb') as w:w.write(data)
        return 'created'
    except FileExistsError:return 'same' if load(p)==data else 'conflict'
def extract(kind,b):
    if kind=='.pdf':
        from pypdf import PdfReader
        pdf=PdfReader(io.BytesIO(b))
        if pdf.is_encrypted or len(pdf.pages)>150:raise ValueError('PDF limits')
        for i,page in enumerate(pdf.pages):
            text=page.extract_text() or ''
            if text.strip():yield '## Page '+str(i+1)+'\n'+text
        return
    with zipfile.ZipFile(io.BytesIO(b)) as z:
        if len(z.infolist())>1500 or sum(i.file_size for i in z.infolist())>40000000:raise ValueError('archive limits')
        for f in z.namelist():
            if f.endswith('.xml') and b'<!DOCTYPE' in z.read(f).upper():raise ValueError('DTD')
    if kind=='.docx':
        import docx
        d=docx.Document(io.BytesIO(b))
        for part in d.iter_inner_content():
            if hasattr(part,'text'):yield part.text
            else:
                for row in part.rows:yield ' | '.join(c.text for c in row.cells)
    elif kind=='.xlsx':
        import openpyxl
        d=openpyxl.load_workbook(io.BytesIO(b),read_only=True,data_only=True,keep_links=False)
        try:
            for sheet in d:
                if (sheet.max_column or 0)>100 or (sheet.max_row or 0)>5000:raise ValueError('worksheet limits')
                yield '## '+sheet.title
                for row in sheet.iter_rows(values_only=True):yield ' | '.join('' if v is None else str(v) for v in row)
        finally:d.close()
    else:raise ValueError('unsupported')
def worker(kind):
    out=io.StringIO()
    for line in extract(kind,sys.stdin.buffer.read(12000001)):
        if line.strip():out.write(line+'\n\n')
        if out.tell()>200000:raise ValueError('output limit')
    if not out.tell():raise ValueError('no text')
    sys.stdout.buffer.write(out.getvalue().encode())

class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self,*args):return None
def fetch(url):
    with urllib.request.build_opener(NoRedirect).open(url,timeout=12) as r:
        return json.loads(r.read(3000000))
def clean(s):return re.sub(r'[<>\[\]\r\n]',' ',str(s))[:140]
def intel(inbox):
    events=[]
    for pkg in ['ollama','modelscope']:
        try:
            j=fetch('https://pypi.org/pypi/'+pkg+'/json')
            ver=clean(j['info']['version'])
            date=clean(j['urls'][0]['upload_time_iso_8601'])
            events.append('## '+pkg+' '+ver+'\n发布记录 '+date+' · https://pypi.org/project/'+pkg+'/'+ver+'/\n假设：现有使用者可能需要升级验证。先复现一条兼容性变化，再询问是否有付费迁移需求。')
        except Exception as e:events.append(pkg+' unavailable '+type(e).__name__)
    try:
        jobs=fetch('https://boards-api.greenhouse.io/v1/boards/anthropic/jobs')['jobs']
        for j in sorted(jobs,key=lambda j:j["updated_at"],reverse=True)[:5]:
            url=j['absolute_url']
            if not url.startswith(('https://job-boards.greenhouse.io/','https://boards.greenhouse.io/','https://www.anthropic.com/')):continue
            events.append('## Greenhouse · '+clean(j['title'])+'\n'+clean(j['company_name'])+' · 更新 '+clean(j['updated_at'])+' · '+clean(url)+'\n招聘信号，不代表可外包。核对地区与岗位原文，再制作一个同类样例验证需求。')
    except Exception as e:events.append('Greenhouse unavailable '+type(e).__name__)
    if not any(x.startswith('##') for x in events):raise ValueError('no sources')
    data=('# 公开信号 · 来源快照，未验证市场规模\n\n'+'\n\n'.join(events)).encode()
    return dict(state=put(inbox/('情报-'+digest(data)[:16]+'.md'),data),items=sum(x.startswith('##') for x in events),errors=[x for x in events if not x.startswith('##')])

def cycle(root,mirror=None,news=False):
    if not re.fullmatch(r'P-[a-f0-9]{16}',root.name) or not root.is_dir():raise ValueError('use /vault status dir')
    folder(root)
    inbox=folder(root/'01 收件箱')
    docs=folder(root/'02 交付')
    src=folder(root/'04 附件')
    report={'created':0,'same':0,'conflict':0,'errors':[]}
    def add(p,b): report[put(p,b)]+=1
    if news:
        try:report['intel']=intel(inbox)
        except Exception as e:report['errors'].append('news '+type(e).__name__)
    for f in sorted(src.iterdir()):
        if f.name.startswith('.') or f.suffix.lower() not in ('.pdf','.xlsx','.docx'):continue
        try:
            b=load(f,12000000)
            marker=('来源 '+clean(f.name)+' · SHA256 '+digest(b)+'\n\n').encode()
            dest=inbox/('解析-'+digest(marker)[:16]+'.md')
            if dest.exists():
                if not load(dest).startswith(marker):report['conflict']+=1
                else:report['same']+=1
                continue
            r=subprocess.run([sys.executable,'-I',str(Path(__file__).resolve()),'--worker',f.suffix.lower()],input=b,capture_output=True,timeout=25,check=True)
            add(dest,marker+r.stdout)
        except Exception as e:report['errors'].append(f.name+' '+type(e).__name__)
    if mirror:
        if root==mirror or root in mirror.parents or mirror in root.parents:raise ValueError('overlapping directories')
        folder(mirror)
        for vault in (inbox,docs):
            other=folder(mirror/vault.name)
            for a,z in [(vault,other),(other,vault)]:
                for f in sorted(a.glob('*.md')):
                    if f.name.startswith('.'):continue
                    try:
                        b=load(f)
                        b.decode('utf8')
                        target=z/f.name
                        if target.exists() and load(target)!=b:
                            report['conflict']+=1
                            versions=folder(z/'冲突副本')
                            add(versions/(digest(f.name.encode())[:10]+'-'+digest(b)[:12]+'.md'),b)
                        else:add(target,b)
                    except Exception as e:report['errors'].append(f.name+' '+type(e).__name__)
    return report

if __name__=='__main__':
    if sys.argv[1:2]==['--worker']:worker(sys.argv[2]);sys.exit()
    p=argparse.ArgumentParser()
    p.add_argument('project',type=Path)
    p.add_argument('--mirror',type=Path)
    p.add_argument('--watch',action='store_true')
    p.add_argument('--news',action='store_true')
    a=p.parse_args()
    nextnews=0
    while True:
        now=time.monotonic()
        news=a.news and now>=nextnews
        result=cycle(a.project.absolute(),a.mirror.absolute() if a.mirror else None,news)
        print(json.dumps(result,ensure_ascii=False),flush=True)
        if news:nextnews=now+86400
        if not a.watch:break
        time.sleep(30)

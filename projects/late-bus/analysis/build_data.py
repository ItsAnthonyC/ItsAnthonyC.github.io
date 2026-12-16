"""Builds page.json and septa.sqlite for "The bus that was late on schedule".

Inputs (download first, then set the paths below):
  DATA  clone of github.com/transit-forward-philly/data (CC BY 4.0)
  GTFS  folder of SEPTA releases saved as <tag>.zip, from github.com/septadev/GTFS/releases
Only summary tables are used, so delays are averaged with stop visits as weights.
"""
DATA = 'data-repo/'
GTFS = 'gtfs/'
OUT = 'out/'

# ---- 1. Scheduled trip times from each timetable ----
import zipfile,io,pandas as pd,numpy as np
G=GTFS; D={'v202510260':'20251029','v202602221':'20260225','v202603296':'20260415','v202605241':'20260603','v202606141':'20260617','v202608233':'20260909'}
def load(t):
    z=zipfile.ZipFile(io.BytesIO(zipfile.ZipFile(G+t+'.zip').read('google_bus.zip'))); rd=lambda n,**k:pd.read_csv(z.open(n),dtype=str,skipinitialspace=True,**k)
    d=D[t]; cal=rd('calendar.txt'); s=set(cal[(cal.wednesday=='1')&(cal.start_date<=d)&(cal.end_date>=d)].service_id); ex=rd('calendar_dates.txt'); ex=ex[ex.date==d]; s=(s|set(ex[ex.exception_type=='1'].service_id))-set(ex[ex.exception_type=='2'].service_id)
    r=rd('routes.txt'); tr=rd('trips.txt'); tr=tr[tr.service_id.isin(s)].merge(r[['route_id','route_short_name','route_type']],on='route_id')
    st=rd('stop_times.txt',usecols=['trip_id','arrival_time','departure_time','stop_id','stop_sequence']); st=st[st.trip_id.isin(set(tr.trip_id))]; st['q']=st.stop_sequence.astype(int); m=lambda x:x.str.split(':',expand=True).astype(int).dot([60,1,1/60]); st['a']=m(st.arrival_time); st=st.sort_values(['trip_id','q'])
    g=st.groupby('trip_id').agg(start=('a','first'),end=('a','last'),o=('stop_id','first'),dst=('stop_id','last'),n=('a','size')); g['run']=g.end-g.start
    x=tr[['trip_id','route_short_name','route_type','direction_id','trip_headsign','block_id']].merge(g,left_on='trip_id',right_index=True); x['hour']=(x.start//60).astype(int); x['tag']=t; return x
A=pd.concat([load(t) for t in D]); A['route']=A.route_short_name.str.upper(); RUNS=A.copy(); print(A.groupby('tag').size())

# ---- 2. Delay summaries, page data and database ----
import pandas as pd,numpy as np,json,sqlite3,os,math
os.makedirs(OUT,exist_ok=True)
B=DATA+'datasets/septa-region/septa-bus-delay/'; h=pd.read_csv(B+'route_month_hour.csv',dtype={'route':str,'direction_id':str}); h=h[(h['mode']=='bus')&~h.route.str.match(r'^4\d\d$')].copy()
A=RUNS; A=A[(A.route_type=='3')&~A.route.str.match(r'^4\d\d$')]
names=pd.read_csv(DATA+'datasets/septa-region/septa-bus-routes/septa-bus-routes.csv',dtype=str).set_index('route').name.to_dict(); 
hs=A.groupby(['route','direction_id']).trip_headsign.agg(lambda s:s.str.strip().mode().iloc[0]).to_dict()
def agg(d,k):
    w=d.stop_visits; g=d[k].copy(); g['w']=w; g['trips']=d.trips_observed
    C=dict(avg='mean',typ='median',p10='p10',p90='p90')
    for a,b in C.items(): g[a]=d[b+'_delay_min']*w
    g=g.groupby(k).sum().reset_index()
    for a in C: g[a]=(g[a]/g.w).round(2)
    return g
P={'before':['2025-11','2026-04','2026-05'],'after':['2026-09','2026-10']}
wk=h[h.day_type=='weekday']; hour=agg(wk,['scheduled_start_hour']).set_index('scheduled_start_hour'); print(hour.loc[4:25,['avg','typ','p90']].T)
rh=agg(wk,['route','scheduled_start_hour']); tot=agg(wk,['route']).set_index('route')
K=['route','direction_id','day_type','scheduled_start_hour']; s=pd.concat([agg(h[h.month.isin(m)],K).assign(period=p) for p,m in P.items()])
b=s[s.period=='before'].set_index(K); a=s[s.period=='after'].set_index(K); j=b.join(a,lsuffix='0',rsuffix='1',how='inner'); j=j[(j.trips0>=20)&(j.trips1>=15)]; L=j.typ0>=3
stats=dict(bus_trips=int(h.trips_observed.sum()),routes=int(h.route.nunique()),slots=len(j),late_slots=int(L.sum()),late_again=round(100*(j.typ1[L]>=3).mean(),1),other_late=round(100*(j.typ1[~L]>=3).mean(),1),late_trip_share=round(100*j.trips0[L].sum()/j.trips0.sum(),1),h5=float(hour.avg[5]),h16=float(hour.avg[16])); print(stats)
for thr in (2,4,5): l=j.typ0>=thr; print('robust thr',thr,round((j.typ1[l]>=thr).mean(),3),round((j.typ1[~l]>=thr).mean(),3))
f65=agg(wk[wk.route=='65'],['month']); print(f65[['month','avg','p10','p90']].T); rest=agg(wk[wk.route!='65'],['month'])
rank=[(r['month'],) for _,r in f65.iterrows()]; rr=agg(wk,['route','month']); rr=rr[rr.trips>100]; rr['rk']=rr.groupby('month').avg.rank(ascending=False); print('65 rank by month',rr[rr.route=='65'][['month','rk']].values.tolist(),rr.groupby('month').size().to_dict())
# geometry simplify
def rdp(p,e):
    if len(p)<3: return p
    (x0,y0),(x1,y1)=p[0],p[-1]; dx,dy=x1-x0,y1-y0; n=math.hypot(dx,dy) or 1e-12
    d=[abs(dy*(x-x0)-dx*(y-y0))/n if n>1e-11 else math.hypot(x-x0,y-y0) for x,y in p[1:-1]]; i=max(range(len(d)),key=d.__getitem__)
    return rdp(p[:i+2],e)[:-1]+rdp(p[i+1:],e) if d[i]>e else [p[0],p[-1]]
gj=json.load(open(DATA+'datasets/septa-region/septa-bus-routes/septa-bus-routes.geojson')); geo={}
for f in gj['features']:
    r=f['properties']['route'].upper(); g=f['geometry']
    if not g or r not in tot.index: continue
    ls=g['coordinates'] if g['type']=='MultiLineString' else [g['coordinates']]; o=[]
    for l in ls:
        q=rdp([(x*math.cos(math.radians(40)),y) for x,y in l],0.00025); o.append([c for x,y in q for c in (round((x/math.cos(math.radians(40))+75.6)*1e4),round((y-39.8)*1e4))])
    geo[r]=o
print('geo',len(geo),'of',len(tot),'missing',[r for r in tot.index if r not in geo])
routes={}
for r in tot.index:
    if tot.trips[r]<1000: continue
    q=rh[rh.route==r].set_index('scheduled_start_hour'); routes[r]=dict(n=names.get(r,''),a=float(tot.avg[r]),h=[(float(q.avg[i]) if i in q.index and q.trips[i]>=20 else None) for i in range(4,26)],g=geo.get(r,[]))
find={}
for (r,d,dt,hr),x in a.iterrows():
    if r in routes and x.trips>=8:
        y=b.loc[(r,d,dt,hr)] if (r,d,dt,hr) in b.index else None
        find.setdefault(r,{}).setdefault(dt[:3],{}).setdefault(d,{})[hr]=[x.typ,x.p10,x.p90,int(x.trips),None if y is None else y.typ]
run=A[A.tag=='v202608233'].groupby(['route','direction_id']).agg(n=('run','size'),m=('run','mean'))
page=dict(stats=stats,hours=[float(hour.avg[i]) for i in range(4,26)],routes=routes,find=find,dirs={f'{r}|{d}':v for (r,d),v in hs.items() if r in routes},sched={r:[int(g.n.sum()),round(float((g.n*g.m).sum()/g.n.sum()),1)] for r,g in run.groupby(level=0) if r in routes},
 r65=[[m,float(x),float(y)] for m,x,y in zip(f65.month,f65.avg,rest.avg)],r65run={d:[[int(i),round(float(v),1)] for i,v in A[(A.route=='65')&(A.tag==t)].groupby('hour').run.mean().items() if 5<=i<=23] for d,t in (('old','v202605241'),('new','v202606141'))})
json.dump(page,open(OUT+'page.json','w'),separators=(',',':')); print('page.json',os.path.getsize(OUT+'page.json'))
fx=agg(wk[wk.month.isin(P['after'])],['route']).set_index('route'); fb=agg(wk[wk.month.isin(['2026-04','2026-05'])],['route']).set_index('route'); page['fix']={r:[float(v) for v in fx.loc[r,['avg','typ','p10','p90']]] for r in routes if r in fx.index and r in page['sched']}; page['fix65']=[float(v) for v in fb.loc['65',['avg','typ','p10','p90']]]; json.dump(page,open(OUT+'page.json','w'),separators=(',',':'))
# fit inputs
m=h[h.route=='65']; r=A[A.route=='65'].groupby('tag').run.agg(['size','sum']); print('daily scheduled hours',(r['sum']/60).round(1).to_dict())
db=OUT+'septa.sqlite'; os.path.exists(db) and os.remove(db); c=sqlite3.connect(db)
ren=dict(scheduled_start_hour='hour',avg='avg_delay',typ='typical_delay',p10='early_end',p90='late_end',direction_id='direction')
pd.DataFrame([(r,names.get(r,'')) for r in tot.index],columns=['route','name']).to_sql('routes',c,index=False)
agg(h,['route','month','day_type']).drop(columns='w').rename(columns=ren).to_sql('route_month',c,index=False)
x=s.drop(columns='w').copy(); x['toward']=[hs.get((r,d),'') for r,d in zip(x.route,x.direction_id)]; x=x.rename(columns=ren)[['route','toward','day_type','period','hour','trips','avg_delay','typical_delay','early_end','late_end']]; x['trips']=x.trips.astype(int); x.to_sql('route_hour',c,index=False)
tt=A.copy(); ed={'v202510260':'2025-10-26','v202602221':'2026-02-22','v202603296':'2026-03-29','v202605241':'2026-05-24','v202606141':'2026-06-14','v202608233':'2026-08-23'}; tt['effective_date']=tt.tag.map(ed); t2=tt.groupby(['route','effective_date']).run.agg(['size','mean']).round(1).reset_index(); t2.columns=['route','effective_date','weekday_trips','minutes_per_trip']; t2.to_sql('timetable',c,index=False); c.commit(); c.execute('vacuum'); c.close(); print('db',os.path.getsize(db)); print(t2[t2.route=='65'])

import {chromium} from 'playwright'; import {spawn} from 'child_process';
import * as D from './demo-data.mjs';
const APP=process.argv[2], PORT=3100, B=`http://localhost:${PORT}`;
const srv=spawn('npx',['next','start','-p',String(PORT)],{cwd:APP,stdio:'ignore',detached:true});
for(let i=0;i<60;i++){try{await fetch(B+'/portal');break}catch{await new Promise(r=>setTimeout(r,500))}}
const br=await chromium.launch(); const miss=new Set();
async function session(user,vp={width:1440,height:810}){
  const ctx=await br.newContext({viewport:vp,deviceScaleFactor:4/3,timezoneId:'Asia/Kolkata',serviceWorkers:'block',bypassCSP:true});
  const au={id:user.id,email:user.email,aud:'authenticated',role:'authenticated'};
  const s={access_token:'demo',refresh_token:'demo',token_type:'bearer',expires_in:36000,expires_at:Math.floor(Date.now()/1000)+36000,user:au};
  await ctx.addInitScript(v=>{localStorage.setItem('sb-demo-auth-token',v);localStorage.setItem('cl_policy_accepted','1')},JSON.stringify(s));
  await ctx.route('**/*',async route=>{
    const u=new URL(route.request().url()); if(process.env.LOG&&!u.pathname.startsWith('/_next'))console.log('REQ',u.host,u.pathname); const j=o=>route.fulfill({status:200,contentType:'application/json',headers:{'access-control-allow-origin':'*','access-control-allow-headers':'*'},body:JSON.stringify(o)});
    if(u.host==='demo.supabase.test') return u.pathname.includes('/profiles')?j(user):u.pathname.includes('/auth/')?j(au):j([]);
    if(!u.pathname.startsWith('/api/')) return u.hostname==='localhost'?route.continue():route.abort();
    const p=u.pathname.slice(5);
    const map={
      'auth/session':{ok:true,valid:true,active:true,session_token:'x'},'auth/check-seat':{ok:true,allowed:true},
      profile:{ok:true,profile:user},'tenant/users':{ok:true,users:D.users,tenant:D.tenant,active_seats:10,used_licenses:5,license_periods:[]},
      projects:{ok:true,projects:D.projects},leads:{ok:true,leads:D.leads,total:D.leads.length},calls:{ok:true,calls:D.calls},
      'call-config':{ok:true,call_fields:[{id:'f1',label:'Loan amount',name:'loan_amount',field_type:'text',project_id:'p1'}],dispositions:D.dispositions,forms:[],sms_templates:D.templates,email_templates:D.templates,whatsapp_templates:D.templates},
      'campaign-statuses':{ok:true,statuses:D.statuses},'sms-templates':{ok:true,templates:D.templates,sms_templates:D.templates},
      'email-templates':{ok:true,templates:D.templates,email_templates:D.templates},'whatsapp-templates':{ok:true,templates:D.templates,whatsapp_templates:D.templates},
      'campaigns/members':{ok:true,members:D.members},'chat/public/config':{ok:true,enabled:true,bot_name:'Demo Finserv',greeting:'Hi! How can I help you today?',theme_color:'#1f5fbf',ask_email:true,starter_questions:['What documents do I need?','What is the loan process?','Can someone call me?']},'chat/settings':{ok:true,settings:{enabled:true,bot_name:'Demo Finserv',greeting:'Hi! How can I help you today?',public_key:'cl_demo',max_open_chats:3,eligible_roles:['agent','team_leader','supervisor'],allowed_origins:[]},candidates:[],agents:[],max_open_chats:3},'chat/faqs':{ok:true,faqs:[{id:'q1',question:'What documents do I need?',answer:'ID, address and income proof.',is_active:true},{id:'q2',question:'What is the loan process?',answer:'Apply, verify, approve.',is_active:true}]},'leads/restore':{ok:true,total:2,items:[0,1].map(i=>({...D.leads[i+8],lead_name:D.leads[i+8].name,deleted_by:"Nisha Rao",deleted_at:new Date().toISOString(),deleted_by_name:'Nisha Rao'})),rows:[0,1].map(i=>({...D.leads[i+8],lead_name:D.leads[i+8].name,deleted_by:"Nisha Rao",deleted_at:new Date().toISOString(),deleted_by_name:'Nisha Rao'}))},'reports/agents':{ok:true,rows:D.agentRows,follow_ups_ready:true},'channel-sends':{ok:true,rows:D.sends,by_user:D.sends,totals:{sms:87,whatsapp:138,email:48,total:273}},
      reports:{ok:true,summary:{total_calls:486,connected_calls:301,total_leads:1240,talk_time_seconds:51600},dispositions:{Interested:120,'Call Back':90,Converted:45},lead_statuses:{Fresh:400,Interested:310},source_breakdown:[],session_logs:[],recent_calls:D.calls},
      coupons:{ok:true,coupons:[{id:'k1',code:'DEMO10',discount_type:'percent',discount_value:10,is_active:true,active:true}]},
      'reports/schedules':{ok:true,schedules:[]},
    };
    if(!(p in map)) miss.add(p);
    j(map[p]||{ok:true,rows:[],data:[]});
  });
  const page=await ctx.newPage(); page.on('console',m=>process.env.LOG&&console.log('CON',m.text().slice(0,150))); page.on('pageerror',e=>console.log('ERR',e.message.slice(0,120)));
  await page.goto(B+(globalThis.path||'/portal')); await page.waitForTimeout(3500); return page;
}
const shot=async(pg,n)=>{await pg.waitForTimeout(1200);await pg.screenshot({path:new URL(`./shots/${n}.png`,import.meta.url).pathname});console.log('shot',n)};
const click=async(pg,t)=>{try{await pg.getByRole('button',{name:t}).or(pg.getByRole('tab',{name:t})).or(pg.getByText(t)).filter({visible:true}).first().click({timeout:3000});await pg.waitForTimeout(900);return true}catch{console.log('noclick',String(t));return false}};
const {default:flow}=await import('./flow.mjs'); await flow({session,shot,click,D});
console.log('unmocked',[...miss].join());
await br.close(); process.kill(-srv.pid);

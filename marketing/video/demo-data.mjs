const day=864e5, now=Date.now(), iso=t=>new Date(t).toISOString();
export const tenant={id:'t1',name:'Demo Finserv',company_name:'Demo Finserv',max_licenses:10,status:'active',license_status:'active',plan_end_date:iso(now+90*day),inactivity_timeout_minutes:15,chat_enabled:true};
const mk=(id,n,role)=>({id,full_name:n,name:n,email:id+'@example.com',role,tenant_id:'t1',status:'active',is_active:true,reports_to:role==='agent'?'u2':role==='supervisor'?'u1':null,phone:'0000000000',tenant,tenants:tenant,created_at:iso(now-40*day)});
export const users=[mk('u1','Nisha Rao','tenant_admin'),mk('u2','Vikram D','supervisor'),mk('u3','Meera K','agent'),mk('u4','Sameer P','agent'),mk('u5','Divya S','agent')];
export const projects=['Home Loan Enquiry','Health Insurance Renewal','Admissions 2027'].map((n,i)=>({id:'p'+(i+1),name:n,tenant_id:'t1',status:'active',is_active:true,created_at:iso(now-20*day),lead_count:[14,8,5][i],leads_count:[14,8,5][i]}));
const names=['Asha Verma','Rohan Mehta','Priya Nair','Imran Shaikh','Neha Joshi','Kiran Rao','Arjun Patil','Sneha Kulkarni','Farhan Ali','Pooja Shah','Manish Gupta','Ritu Sen'];
const st=['Interested','Follow Up','Fresh','Fresh','Converted','Follow Up'];
export const leads=names.map((n,i)=>({id:'l'+i,serial_number:1001+i,name:n,phone:'90000000'+String(10+i),email:`lead${i}@example.com`,status:st[i%6],disposition:i%3?'Interested':null,project_id:'p'+(i%3+1),campaign_id:'p'+(i%3+1),assigned_to:'u'+(3+i%3),source:['Website','CSV','Ads'][i%3],custom_fields:{},tenant_id:'t1',follow_up_at:i%2?iso(now+(i-3)*36e5):null,created_at:iso(now-i*day/2),updated_at:iso(now-i*36e5),notes:'Asked for EMI details'}));
export const calls=Array.from({length:60},(_,i)=>({id:'c'+i,lead_id:'l'+i%12,project_id:'p'+(i%3+1),user_id:'u'+(3+i%3),agent_id:'u'+(3+i%3),phone:leads[i%12].phone,customer_name:leads[i%12].name,direction:i%5?'outbound':'inbound',status:i%4?'connected':'not_connected',disposition:['Interested','Call Back','Not Reachable','Converted'][i%4],duration:i%4?40+i*7%300:0,call_duration:i%4?40+i*7%300:0,duration_seconds:i%4?40+i*7%300:0,call_status:i%4?'connected':'not_connected',created_at:iso(new Date().setHours(4,30,0,0)+(i*7%37)*11*6e4),tenant_id:'t1'}));
export const dispositions=['Interested','Call Back','Not Reachable','Converted'].map((n,i)=>({id:'d'+i,name:n,label:n,project_id:'p1',result:i===2?'not_connected':'connected',is_active:true,sort_order:i}));
export const statuses=['Fresh','Interested','Follow Up','Converted'].map((n,i)=>({id:'s'+i,name:n,label:n,project_id:'p1',sort_order:i,is_active:true}));
const body='Hi {{name}}, thank you for your enquiry about our home loan. Reply to book a call.';
export const templates=['Welcome','Callback reminder','Document checklist'].map((n,i)=>({id:'m'+i,name:n,title:n,body,message:body,content:body,subject:n,project_id:'p1',is_active:true}));

export const members=projects.flatMap(p=>users.slice(1).map(u=>({id:p.id+u.id,project_id:p.id,campaign_id:p.id,user_id:u.id,role:u.role})));
const A=['Meera K','Sameer P','Divya S'];
export const agentRows=A.map((name,i)=>({rank:i+1,id:'u'+(3+i),name,role:'agent',login:27000-i*900,calls:132-i*9,inbound:21-i,outbound:111-i*8,answered:88-i*7,missed:4+i,no_answer:40-i,aht:161-i*11,talk:14000-i*800,voicemail:3+i,non_call:8200+i*300,wrap_avg:38+i*4,talk_to_wrap:[3.4,3.2,3.0][i],utilisation:78-i*4,fu_met:24-i,fu_late:2+i,fu_missed:1,fu_sla:89-i*3}));
export const sends=A.map((n,i)=>({user_id:'u'+(3+i),name:n,user_name:n,role:'agent',sms:34-i*5,whatsapp:52-i*6,email:18-i*2,total:104-i*13}));

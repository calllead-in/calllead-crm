export default async ({session,shot,click,D})=>{
 const nav=async(p,t)=>{await p.locator('button:visible',{hasText:new RegExp('^\\s*\\W*'+t+'\\s*(\\d+)?$','i')}).first().click({timeout:4000}).catch(()=>console.log('nonav',t));await p.waitForTimeout(2500)};
 const sub=async(p,t,n)=>{if(await click(p,t)) await shot(p,n)};
 globalThis.path='/portal';
 let p=await session(D.users[1]);
 await sub(p,/12-Hr Hourly/,'r_hourly'); await sub(p,/^Agent Reports/,'r_agent'); await sub(p,/SMS \/ WhatsApp/,'r_sends');
 await nav(p,'Follow-Ups'); await shot(p,'follow-ups');
 await nav(p,'Campaigns'); await click(p,/Open →/); await p.waitForTimeout(1500); await shot(p,'campaign_open');
 for(const t of ['WhatsApp','SMS','Email']){ await p.locator('button',{hasText:new RegExp('^'+t+' Templates')}).first().click(); await p.evaluate(()=>scrollTo(0,0)); await shot(p,'tpl_'+t.toLowerCase()); }
 await nav(p,'Prospects'); await p.locator('input[type=checkbox]').first().check(); await shot(p,'bulk');
 await p.getByText('9000000010').first().click(); await shot(p,'call');
 p=await session(D.users[0]);
 await nav(p,'Account Setup'); await sub(p,/^User Configuration$/,'users'); await sub(p,/^Chat$/,'chat'); await sub(p,/^Payment$/,'payment');
 await nav(p,'Reports'); await sub(p,/Scheduled Exports/,'schedule');
 await nav(p,'Prospects'); await sub(p,/Recycle Bin/,'bin');
 globalThis.path='/embed/chat?key=cl_demo'; const w=await session(D.users[0],{width:420,height:720}); await shot(w,'widget');
};

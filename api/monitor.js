import {randomUUID} from 'node:crypto';
import {githubMaintenanceToken} from '../server/maintenance-auth.js';
import {rpc} from '../server/platform.js';
import {sendNotificationEmail,emailReady} from '../server/notification-email.js';
import {monitorMessage} from '../server/monitoring.js';
export default async function handler(req,res){
 res.setHeader('Cache-Control','no-store');
 if(!await githubMaintenanceToken((req.headers.authorization||'').replace(/^Bearer /,'')))return res.status(401).end();
 if(req.method==='GET'){
  try{return res.json({ok:true,metrics:await rpc('hb_monitor_snapshot',{}),emailReady:emailReady()});}
  catch{return res.status(503).json({ok:false,error:'database_probe_failed',emailReady:emailReady()});}
 }
 if(req.method!=='POST')return res.status(405).end();
 try{monitorMessage(req.body);}catch{return res.status(400).json({error:'invalid_monitor_report'});}
 try{
  await sendNotificationEmail({id:randomUUID(),data:{kind:'monitor',report:req.body}});
  return res.json({sent:true});
 }catch{return res.status(503).json({error:'monitor_email_failed'});}
}

import React,{useEffect,useState} from 'react';
import './telegram.css';
import IdentityCard,{telegramRequest} from './IdentityCard';
import DestinationCard from './DestinationCard';

type TelegramStatus={connected:boolean;senderEnabled:boolean;destinations:any[]};

export default function TelegramSettings({owner}:{owner:string}){
 return <OwnerTelegramSettings key={owner} owner={owner}/>;
}

// Remount all authority-bearing state and async closures on account change.
function OwnerTelegramSettings({owner}:{owner:string}){
 const [status,setStatus]=useState<TelegramStatus|null>(null);
 const [books,setBooks]=useState<any[]>([]);
 const [error,setError]=useState('');
 const [revision,setRevision]=useState(0);
 const [command,setCommand]=useState('');
 const [commandUntil,setCommandUntil]=useState(0);
 const [channel,setChannel]=useState('');
 const [candidate,setCandidate]=useState<any>(null);
 const [consent,setConsent]=useState(false);
 const [notice,setNotice]=useState('');
 const [busy,setBusy]=useState(false);
 const refresh=()=>setRevision(x=>x+1);

 useEffect(()=>{
  let alive=true;
  setStatus(null);setError('');setNotice('');
  telegramRequest('/status').then(s=>{if(alive)setStatus(s);}).catch(e=>{if(alive)setError(e.message);});
  fetch('/api/books').then(r=>r.json()).then(b=>{if(alive)setBooks(Array.isArray(b)?b:b.books||[]);}).catch(()=>{});
  return()=>{alive=false;};
 },[owner,revision]);

 const act=async(fn:()=>Promise<void>)=>{
  setBusy(true);setError('');setNotice('');
  try{await fn();}catch(e:any){setError(e.message||'Telegram action unavailable.');}finally{setBusy(false);}
 };
 const copyCommand=async()=>{
  if(!command)return;
  try{
   if(!navigator.clipboard?.writeText)throw new Error('Clipboard unavailable');
   await navigator.clipboard.writeText(command);
   setNotice('Group/topic command copied. Paste it in the intended Telegram group or topic.');
  }catch{setError('Couldn’t copy the group/topic command. Select it and copy it manually.');}
 };
 const createGroupLink=()=>act(async()=>{
  const link=await telegramRequest('/destination-link','POST');
  setCommand(link.command);setCommandUntil(Date.now()+link.expires_in_seconds*1000);
  setNotice('Group/topic command ready. Paste it in the intended Telegram group or topic within 15 minutes.');
 });
 const verifyChannel=()=>act(async()=>{
  const next=await telegramRequest('/channels/verify','POST',{channel});
  setCandidate(next);setConsent(false);
  setNotice('Channel permissions checked. Review the channel and confirm your consent.');
 });
 const confirmChannel=()=>act(async()=>{
  await telegramRequest('/channels/confirm','POST',{candidate:candidate.candidate,consent});
  setCandidate(null);setChannel('');setNotice('Channel added. Next: choose books and a delivery schedule.');refresh();
 });

 const destinations=status?.destinations||[];
 const destinationReady=destinations.length>0;
 return <div className="space-y-5 text-sm" data-telegram-settings>
  <section className="space-y-3">
   <div className="space-y-1"><h2 className="text-xl font-bold">Telegram delivery</h2><p className="text-natural-muted">Set up where reading summaries may be delivered. You stay in control of every destination and book.</p></div>
   {status&&<div className="telegram-status" role="status"><span className="telegram-status-badge" data-state={status.senderEnabled?'on':'off'}>{status.senderEnabled?'Sending enabled':'Sending is off'}</span><span>{status.senderEnabled?'Delivery may send only after destination and book consent are configured.':'Safe to configure now—messages are not being sent.'}</span></div>}
  </section>
  {error&&<p role="alert">{error}</p>}
  {!status&&!error&&<p role="status">Loading Telegram delivery status…</p>}
  {status&&<>
   <section className="telegram-guide space-y-3" aria-labelledby="telegram-guide-title">
    <div><h3 id="telegram-guide-title" className="text-base font-bold">Set up delivery</h3><p className="text-natural-muted">Follow these steps in order. Linking your account never grants access to books.</p></div>
    <ol>
     <li><span className="telegram-step-number" data-complete={status.connected}>1</span><span><strong>Connect Telegram</strong><br/><span className="text-natural-muted">{status.connected?'Telegram account verified.':'Verify your private Telegram account.'}</span></span></li>
     <li><span className="telegram-step-number" data-complete={destinationReady}>2</span><span><strong>Add a destination</strong><br/><span className="text-natural-muted">{destinationReady?`${destinations.length} destination${destinations.length===1?'':'s'} ready to configure.`:'Choose a private chat, group/topic, or verified channel.'}</span></span></li>
     <li><span className="telegram-step-number" data-complete={false}>3</span><span><strong>Choose books and schedule</strong><br/><span className="text-natural-muted">Give explicit consent for each destination.</span></span></li>
     <li><span className="telegram-step-number" data-complete={status.senderEnabled}>4</span><span><strong>Turn on delivery</strong><br/><span className="text-natural-muted">Server sending is controlled separately and is currently {status.senderEnabled?'enabled.':'off.'}</span></span></li>
    </ol>
   </section>
   <IdentityCard key={owner} connected={status.connected} onChange={refresh}/>
   {status.connected&&<section className="telegram-destinations space-y-5" aria-labelledby="telegram-destinations-title">
    <div className="space-y-1"><h3 id="telegram-destinations-title" className="text-lg font-bold">Delivery destinations</h3><p className="text-natural-muted">A destination is where messages can go. Books remain private until you explicitly choose and consent to sharing them.</p></div>
    {!destinationReady&&<p className="telegram-notice" role="status">No destinations yet. Add one below to continue; connecting Telegram alone does not share books.</p>}
    <div className="telegram-destination-path space-y-3">
     <div><h4 className="font-bold">Add a group or topic</h4><p className="text-natural-muted">Create a one-time command, then paste it in the intended Telegram group or forum topic.</p></div>
     <button className="telegram-secondary" disabled={busy} onClick={createGroupLink}>{busy?'Preparing…':'Create group or topic command'}</button>
     {command&&<div className="space-y-2"><code className="telegram-code">{command}</code><p className="text-natural-muted">Expires in {Math.max(0,Math.ceil((commandUntil-Date.now())/60000))} minute(s). The bot confirms when the destination is verified.</p><button className="telegram-secondary" onClick={copyCommand}>Copy group or topic command</button></div>}
    </div>
    <div className="telegram-destination-path space-y-3">
     <div><h4 className="font-bold">Add a channel</h4><p className="text-natural-muted">Check that you manage the channel and the bot can post before confirming it.</p></div>
     <label className="block">Channel @username or ID<input aria-label="Channel @username or ID" className="max-w-full" value={channel} onChange={e=>setChannel(e.target.value)} placeholder="@your_channel"/></label>
     <button className="telegram-secondary" disabled={busy||!channel.trim()} onClick={verifyChannel}>{busy?'Checking permissions…':'Check channel permissions'}</button>
     {candidate&&<div className="space-y-3"><p className="telegram-notice" role="status"><strong>Review channel:</strong> {candidate.label}. It is not active yet.</p><label className="flex gap-2"><input type="checkbox" checked={consent} onChange={e=>setConsent(e.target.checked)}/><span>I consent to configure sharing to this verified channel. I will choose the books separately.</span></label><button className="telegram-primary" disabled={busy||!consent} onClick={confirmChannel}>{busy?'Confirming…':'Confirm channel'}</button></div>}
    </div>
   </section>}
   {notice&&<p className="telegram-notice" role="status">{notice}</p>}
   {destinations.map((d:any)=><DestinationCard key={d.id} destination={d} books={books} onChange={refresh} senderEnabled={status.senderEnabled}/>)}</>}
 </div>;
}

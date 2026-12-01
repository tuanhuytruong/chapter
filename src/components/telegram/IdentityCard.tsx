import React,{useEffect,useState} from 'react';

export async function telegramRequest(path:string,method='GET',body?:any){
 const r=await fetch('/api/telegram'+path,{method,headers:{'Content-Type':'application/json'},body:body===undefined?undefined:JSON.stringify(body)});
 const data=await r.json();
 if(!r.ok)throw new Error(data.error||'Unavailable');
 return data;
}

type Link={url:string;until:number};
const expiryLabel=(seconds:number)=>{
 const minutes=Math.floor(seconds/60),rest=seconds%60;
 return minutes?`${minutes} min ${rest} sec`:`${rest} sec`;
};

export default function IdentityCard({connected,onChange}:{connected:boolean;onChange:()=>void}){
 const [link,setLink]=useState<Link|null>(null);
 const [remaining,setRemaining]=useState(0);
 const [error,setError]=useState('');
 const [notice,setNotice]=useState('');
 const [busy,setBusy]=useState(false);
 const [confirmed,setConfirmed]=useState(false);
 const isConnected=connected||confirmed;

 useEffect(()=>{
  if(!link)return;
  let alive=true,timer:ReturnType<typeof setTimeout>|undefined;
  const tick=async()=>{
   const seconds=Math.max(0,Math.ceil((link.until-Date.now())/1000));
   if(!alive)return;
   setRemaining(seconds);
   if(!seconds){setError('This connection link expired. Generate a new link to continue.');return;}
   try{
    const status=await telegramRequest('/status');
    if(!alive)return;
    if(status.connected){
     setLink(null);
     setConfirmed(true);
     setError('');
     setNotice('Telegram connected. Next: add a delivery destination.');
     onChange();
     return;
    }
   }catch{
    // The parent status area reports any persistent availability error.
   }
   if(alive)timer=setTimeout(tick,2500);
  };
  void tick();
  return()=>{alive=false;if(timer)clearTimeout(timer);};
 },[link?.until]);

 useEffect(()=>{if(connected)setConfirmed(true);},[connected]);

 const connect=async()=>{
  setBusy(true);setError('');setNotice('');setConfirmed(false);
  try{
   const response=await telegramRequest('/link','POST');
   setLink({url:response.url,until:Date.now()+response.expires_in_seconds*1000});
   setNotice('Connection link ready. Open Telegram and press Start to verify this account.');
  }catch(e:any){setError(e.message||'Could not create a connection link.');}
  finally{setBusy(false);}
 };
 const disconnect=async()=>{
  setBusy(true);setError('');setNotice('');
  try{
   await telegramRequest('/identity','DELETE');
   setLink(null);setConfirmed(false);
   setNotice('Telegram disconnected. No books or delivery settings were shared.');
   onChange();
  }catch(e:any){setError(e.message||'Could not disconnect Telegram.');}
  finally{setBusy(false);}
 };
 const copyLink=async()=>{
  if(!link)return;
  setError('');
  try{
   if(!navigator.clipboard?.writeText)throw new Error('Clipboard unavailable');
   await navigator.clipboard.writeText(link.url);
   setNotice('Connection link copied. Open Telegram and press Start to verify.');
  }catch{setError('Couldn’t copy the connection link. Open Telegram instead.');}
 };
 const openLink=()=>setNotice('Telegram opened. Return here after pressing Start—we’ll update this page automatically.');

 return <section className="telegram-card space-y-4" aria-labelledby="telegram-identity-title">
  <div className="space-y-1"><h2 id="telegram-identity-title" className="text-lg font-bold">Connect Telegram</h2><p className="text-natural-muted">{isConnected?'Your Telegram account is verified. Linking alone does not share any books.':'Verify this Chapter account in a private Telegram chat. Linking does not share any books.'}</p></div>
  {!isConnected&&!link&&<button className="telegram-primary" disabled={busy} onClick={connect}>{busy?'Creating connection link…':'Connect Telegram'}</button>}
  {!isConnected&&link&&remaining>0&&<div className="telegram-link-panel space-y-3">
   <div><p className="font-semibold">Verify in Telegram</p><p className="text-natural-muted">Open the bot, press Start, then return here. This link expires in {expiryLabel(remaining)}.</p></div>
   <div className="telegram-actions"><a className="telegram-primary telegram-action-link" href={link.url} target="_blank" rel="noreferrer" onClick={openLink}>Open Telegram</a><button className="telegram-secondary" onClick={copyLink}>Copy connection link</button></div>
  </div>}
  {!isConnected&&link&&remaining===0&&<button className="telegram-primary" disabled={busy} onClick={connect}>{busy?'Creating connection link…':'Generate new link'}</button>}
  {isConnected&&<div className="telegram-success" role="status"><strong>Telegram connected</strong><span> Next: add a delivery destination.</span></div>}
  {isConnected&&<button className="telegram-secondary" disabled={busy} onClick={disconnect}>{busy?'Disconnecting…':'Disconnect Telegram'}</button>}
  {notice&&<p className="telegram-notice" role="status">{notice}</p>}
  {error&&<p role="alert">{error}</p>}
 </section>;
}
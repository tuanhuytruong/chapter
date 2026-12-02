import React from 'react';
import TelegramSettings from '../components/telegram/TelegramSettings';
import {useAuth} from '../AuthContext';

export default function Account(){
 const {user}=useAuth();
 return <main className="mx-auto max-w-2xl min-w-0 space-y-6 px-4 py-2 sm:px-0"><section className="space-y-1"><p className="text-xs font-bold uppercase tracking-[0.18em] text-natural-sage">Settings</p><h1 className="text-3xl font-bold tracking-tight">Your reading delivery</h1></section>{user&&<TelegramSettings key={user.id} owner={user.id}/>}</main>;
}